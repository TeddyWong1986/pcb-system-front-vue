import { execSync } from 'node:child_process'
import { expect, test } from '@playwright/test'

/**
 * API-08.04：两套导入入口的真实回归（真实 Chrome + 同源 HTTPS 入口 + 真实 Java API + 真实 PostgreSQL）。
 *
 * 两套入口都要落到同一张 CRM 公司表，且结果必须能从导入历史页查回：
 *  1. 搜索/采集结果入口：`POST /imports`(type=RAW) → `POST /raw-data/{id}/import?batchId=`。
 *     批次号走 query（旧前端放 body 的 `importId` 会让批次计数丢失）；批次类型只接受 RAW/CSV/EXCEL，
 *     旧值 `SEARCH_RESULTS` 现在得到受控 422 而不是数据库 CHECK 抛出的 500。
 *  2. 数据中心 CSV 入口：导入历史页 → 选文件 → 服务端预检 → 确认 →
 *     `POST /companies/batch-import`（幂等）→ 批次抽屉逐行结果。
 *
 * 两套入口共用 import_batches / import_batch_rows 账本，因此 created/linked/review/failed 口径一致。
 *
 * 环境变量（与 J24 回归同一套）：E2E_EMAIL / E2E_PASSWORD / E2E_API_BASE /
 * E2E_DB_HOST / E2E_DB_PORT / E2E_DB_NAME / E2E_DB_USER / E2E_DB_PASSWORD / E2E_PSQL。
 */

const email = process.env.E2E_EMAIL
const password = process.env.E2E_PASSWORD

test.skip(!email || !password, 'E2E_EMAIL / E2E_PASSWORD 未设置，跳过真实联调')

const API = process.env.E2E_API_BASE || 'http://127.0.0.1:8080'
const PSQL = process.env.E2E_PSQL || 'E:\\AICache\\postgres\\pgsql\\bin\\psql.exe'
const DB = {
  host: process.env.E2E_DB_HOST || '127.0.0.1',
  port: process.env.E2E_DB_PORT || '55432',
  user: process.env.E2E_DB_USER || 'postgres',
  password: process.env.E2E_DB_PASSWORD || 'postgres',
  name: process.env.E2E_DB_NAME || 'pcb_j24_e2e'
}

const stamp = Date.now()

function psql(sql: string): string {
  return execSync(
    `"${PSQL}" -h ${DB.host} -p ${DB.port} -U ${DB.user} -d ${DB.name} -t -A -c "${sql.replace(/"/g, '\\"')}"`,
    { shell: 'cmd.exe', encoding: 'utf8', env: { ...process.env, PGPASSWORD: DB.password } }
  ).trim()
}

function psqlCount(sql: string): number {
  return Number(psql(sql))
}

function cleanupCompany(companyName: string): void {
  psql(
    `DELETE FROM audit_events WHERE entity_id IN (SELECT id FROM companies WHERE company_name = '${companyName}'); ` +
      `DELETE FROM company_sources WHERE company_id IN (SELECT id FROM companies WHERE company_name = '${companyName}'); ` +
      `DELETE FROM duplicate_review_cases WHERE b::text LIKE '%${companyName}%' OR a::text LIKE '%${companyName}%'; ` +
      `DELETE FROM companies WHERE company_name = '${companyName}';`
  )
}

function cleanupBatch(batchId: string): void {
  psql(
    `DELETE FROM import_batch_rows WHERE batch_id = ${batchId}; ` +
      `DELETE FROM import_batches WHERE id = ${batchId};`
  )
}

async function signIn(page: import('@playwright/test').Page, target: string): Promise<void> {
  await page.goto(`/login?redirect=${encodeURIComponent(target)}`)
  await page.locator('input[type="email"]').fill(email as string)
  await page.locator('input[type="password"]').fill(password as string)
  await page.locator('button:has-text("Sign in"), button[type="submit"]').first().click()
  await page.waitForURL(`**${target}`)
}

function collectConsole(page: import('@playwright/test').Page): string[] {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`${msg.text()} @ ${msg.location()?.url ?? ''}`)
  })
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
  return errors
}

/** 直接用 Bearer 调用真实 API（与浏览器共用同一套后端，不依赖前端内部实现）。 */
async function apiLogin(): Promise<string> {
  const csrf = crypto.randomUUID()
  const response = await fetch(`${API}/api/v1/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `pcb_csrf=${csrf}`,
      'X-CSRF-Token': csrf
    },
    body: JSON.stringify({ email, password })
  })
  expect(response.status, `login failed: ${response.status}`).toBe(200)
  const body = (await response.json()) as { data: { accessToken: string } }
  return body.data.accessToken
}

async function apiJson(token: string, path: string, method = 'GET', body?: unknown): Promise<Record<string, unknown>> {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const text = await response.text()
  expect(response.status, `${method} ${path} → ${response.status} ${text}`).toBeLessThan(300)
  return JSON.parse(text) as Record<string, unknown>
}

test.describe('API-08.04 two CRM import entries', () => {
  test('entry A: a collected record imports into CRM and the batch reads back with per-row results', async ({
    page
  }) => {
    test.setTimeout(180_000)
    const companyName = `API0804 Search Co ${stamp}`
    const domain = `api0804-search-${stamp}.example.com`
    const searchId = 880400000 + Math.floor(stamp % 100000)
    const taskId = searchId + 1
    const rawId = searchId + 2
    const batchId: string[] = []
    const errors = collectConsole(page)

    psql(
      `INSERT INTO searches (id, owner_id, keyword, status) ` +
        `VALUES (${searchId}, (SELECT owner_id FROM users WHERE email = '${email}'), 'api0804', 'COMPLETED'); ` +
        `INSERT INTO crawl_tasks (id, owner_id, task_name, source_type, keyword, status) ` +
        `VALUES (${taskId}, (SELECT owner_id FROM users WHERE email = '${email}'), 'api0804 task', 'WEBSITE', 'api0804', 'COMPLETED'); ` +
        `INSERT INTO raw_data (id, owner_id, task_id, search_id, provider, source_type, provider_record_id, keyword, ` +
        `country_code, collected_at, license_basis, processing_status, payload) ` +
        `VALUES (${rawId}, (SELECT owner_id FROM users WHERE email = '${email}'), ${taskId}, ${searchId}, 'mock', 'WEBSITE', ` +
        `'api0804-${stamp}', 'api0804', 'DE', now(), 'SIMULATED_PROVIDER', 'RAW', ` +
        `jsonb_build_object('companyName', '${companyName}', 'website', 'https://${domain}', ` +
        `'email', 'e2e@${domain}', 'countryCode', 'DE'))`
    )

    try {
      const token = await apiLogin()

      // 旧前端发 SEARCH_RESULTS：必须是受控 422（不是 500）。
      const rejected = await fetch(`${API}/api/v1/imports`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'SEARCH_RESULTS', label: 'legacy', total: 1 })
      })
      expect(rejected.status, 'SEARCH_RESULTS 必须被受控拒绝').toBe(422)

      const created = await apiJson(token, '/api/v1/imports', 'POST', {
        type: 'RAW',
        label: `API-08.04 search entry ${stamp}`,
        total: 1
      })
      const batch = created.data as { id: number }
      batchId.push(String(batch.id))

      const imported = await apiJson(
        token,
        `/api/v1/raw-data/${rawId}/import?batchId=${batch.id}`,
        'POST'
      )
      expect((imported.data as { outcome: string }).outcome).toBe('CREATED')

      // 真实库对账：公司落 CRM 且带来源记录。
      expect(psqlCount(`SELECT count(*) FROM companies WHERE company_name = '${companyName}'`)).toBe(1)
      expect(psqlCount(`SELECT count(*) FROM raw_data WHERE id = ${rawId} AND processing_status = 'IMPORTED'`)).toBe(1)
      expect(psqlCount(`SELECT count(*) FROM import_batch_rows WHERE batch_id = ${batch.id}`)).toBe(1)
      expect(
        psqlCount(`SELECT created FROM import_batches WHERE id = ${batch.id} AND imported = 1 AND status = 'COMPLETED'`)
      ).toBe(1)

      // 前端回归：导入历史页能查回这批，抽屉里能看到逐行结果。
      await signIn(page, '/data-center/imports')
      await page.goto(`/data-center/imports?batch=${batch.id}`)
      const drawer = page.locator('.ib__table')
      await expect(drawer).toBeVisible()
      await expect(drawer.locator('tbody tr')).toHaveCount(1)
      await expect(drawer).toContainText(/Created/i)
      await expect(page.locator('.ib__stats')).toContainText('Total')
      await expect(page.locator('.ib__type')).toContainText(/Collected records/i)

      expect(errors, `未预期控制台错误：${errors.join(' | ')}`).toEqual([])
    } finally {
      cleanupCompany(companyName)
      psql(
        `DELETE FROM raw_data WHERE id = ${rawId}; ` +
          `DELETE FROM crawl_tasks WHERE id = ${taskId}; ` +
          `DELETE FROM searches WHERE id = ${searchId};`
      )
      batchId.forEach(cleanupBatch)
    }
  })

  test('entry B: the CSV import dialog previews and imports into CRM from the Import History page', async ({
    page
  }) => {
    test.setTimeout(180_000)
    const companyName = `API0804 Csv Co ${stamp}`
    const domain = `api0804-csv-${stamp}.example.com`
    const errors = collectConsole(page)
    const batchId: string[] = []

    try {
      await signIn(page, '/data-center/imports')
      await page.getByRole('button', { name: /New Import/i }).click()

      const dialog = page.locator('.el-dialog').filter({ hasText: /Import Companies|Import/i }).last()
      await dialog.locator('input[id$="-src"]').fill(`API-08.04 vendor ${stamp}`)
      // el-select 的内层 input 被占位层遮挡：点 wrapper 打开下拉，再按文本选项。
      await dialog.locator('.el-select__wrapper').click()
      await page.locator('.el-select-dropdown__item').filter({ hasText: /Own records/i }).first().click()

      const csv =
        'company_name,website,country_code,email\n' +
        `"${companyName}","https://${domain}","DE","e2e@${domain}"\n` +
        `"API0804 Bad Country ${stamp}","https://api0804-bad-${stamp}.example.com","Germnay",""\n`
      await dialog
        .locator('input[id$="-file"]')
        .setInputFiles({ name: 'api0804-e2e.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') })

      await dialog.getByRole('button', { name: /Pre-check/i }).click()
      await expect(dialog.locator('.imp__result')).toContainText(/Create/i)
      await expect(dialog.locator('.imp__result')).toContainText(/Invalid/i)

      await dialog.getByRole('button', { name: /Confirm import/i }).click()
      await page.waitForURL(/\/data-center\/imports\?batch=/)
      const opened = new URL(page.url()).searchParams.get('batch')
      expect(opened).toBeTruthy()
      batchId.push(opened as string)

      const drawer = page.locator('.ib__table')
      await expect(drawer).toBeVisible()
      await expect(drawer.locator('tbody tr')).toHaveCount(2)
      await expect(drawer).toContainText(/Created/i)
      await expect(drawer).toContainText(/Failed/i)
      await expect(page.locator('.ib__type')).toContainText(/CSV file/i)

      // 真实库对账：只有 create 行落公司，非法行进 failed 而不是被静默丢弃。
      expect(psqlCount(`SELECT count(*) FROM companies WHERE company_name = '${companyName}'`)).toBe(1)
      expect(
        psqlCount(
          `SELECT created FROM import_batches WHERE id = ${opened} AND failed = 1 AND status = 'PARTIAL_SUCCESS'`
        )
      ).toBe(1)
      expect(psqlCount(`SELECT count(*) FROM import_batch_rows WHERE batch_id = ${opened}`)).toBe(2)

      expect(errors, `未预期控制台错误：${errors.join(' | ')}`).toEqual([])
    } finally {
      cleanupCompany(companyName)
      batchId.forEach(cleanupBatch)
    }
  })
})
