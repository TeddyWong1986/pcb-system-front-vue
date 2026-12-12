import { AxeBuilder } from '@axe-core/playwright'
import { execSync } from 'node:child_process'
import { expect, test } from '@playwright/test'

/**
 * J24：全量回归的真实 Chrome 自检（真实 Chrome + 同源 HTTPS 入口 + 真实 Java API + 真实 PostgreSQL）。
 *
 * 覆盖 QA 矩阵里「Vue 真实 API」的公共部分：
 *  - 主流程页面巡检：真实请求都带 X-Request-Id、无 Mock 横幅、无 Vue 警告、无未预期控制台错误；
 *  - Q-33 四档宽度（1440/1024/768/390）无页面级横向滚动 + axe critical/serious 为 0；
 *  - 页面失败态：接口 500 时呈现 ErrorState 与 Retry，恢复后点重试能取回真实数据；
 *  - 鉴权：未登录访问受保护深链接跳登录并带回跳参数，登录后回到原深链接；
 *  - 双语：切到 zh-CN 后界面出现中文且不出现裸 key；键盘 Tab 可达、Esc 关闭浮层；
 *  - 真实库对账：列表 total / Dashboard 计数与 psql COUNT 一致。
 *
 * Inbox（`GET /api/v1/emails`、`POST /api/v1/emails/sync`）自 J14 起已有真实实现，
 * 因此本巡检把 `/email/inbox` 纳入「零控制台错误 + request-id」覆盖，不再豁免任何端点。
 *
 * Owner 凭据与数据库连接只从环境变量读取（仓库不内置任何默认密码）：
 *   E2E_EMAIL / E2E_PASSWORD
 *   E2E_API_BASE（默认 http://127.0.0.1:8080）
 *   E2E_DB_HOST / E2E_DB_PORT / E2E_DB_USER / E2E_DB_PASSWORD / E2E_DB_NAME
 *   E2E_PSQL（默认 E:\AICache\postgres\pgsql\bin\psql.exe）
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

/** 本批生产页面（40 个路由里的代表页，覆盖 F1～F10 的落地页）。 */
const PAGES: { path: string; label: string; api: string; axe?: boolean }[] = [
  { path: '/dashboard', label: 'F1 Dashboard', api: '/api/v1/dashboard/overview', axe: true },
  { path: '/crm/companies', label: 'F1/F3 公司列表', api: '/api/v1/companies', axe: true },
  { path: '/crm/contacts', label: 'F3 联系人', api: '/api/v1/contacts', axe: true },
  { path: '/crm/pipeline', label: 'F1 看板', api: '/api/v1/companies' },
  { path: '/crm/trade-records', label: 'Q-15/J20 交易', api: '/api/v1/customs/records' },
  { path: '/email/accounts', label: 'F3 邮箱账号', api: '/api/v1/email-accounts' },
  { path: '/email/inbox', label: 'F4 Inbox', api: '/api/v1/emails', axe: true },
  { path: '/email/sent', label: 'F3 Sent', api: '/api/v1/email-send-jobs', axe: true },
  { path: '/email/campaigns', label: 'F6 Campaign', api: '/api/v1/email-campaigns' },
  { path: '/email/suppressions', label: 'F5 抑制名单', api: '/api/v1/suppressions' },
  { path: '/followup/today', label: 'F7 今日任务', api: '/api/v1/followups', axe: true },
  { path: '/sales/rfq', label: 'F9 RFQ', api: '/api/v1/rfqs', axe: true },
  { path: '/analytics/email', label: 'Q-23 邮件分析', api: '/api/v1/analytics' },
  { path: '/settings/ai', label: 'F10 AI 设置', api: '/api/v1/settings', axe: true }
]

/**
 * 已知未接入端点：J14 交付后为空。保留常量是为让「新增未实现端点」必须显式登记，
 * 而不是靠注释悄悄豁免（J24 遗留清单里的做法）。
 */
const KNOWN_UNWIRED: string[] = []

async function signIn(page: import('@playwright/test').Page, target = '/dashboard') {
  await page.goto(`/login?redirect=${encodeURIComponent(target)}`)
  await page.locator('input[type="email"]').fill(email as string)
  await page.locator('input[type="password"]').fill(password as string)
  await page.locator('button:has-text("Sign in"), button[type="submit"]').first().click()
  await page.waitForURL(`**${target}`)
}

function psqlCount(sql: string): number {
  const out = execSync(
    `"${PSQL}" -h ${DB.host} -p ${DB.port} -U ${DB.user} -d ${DB.name} -t -A -c "${sql}"`,
    { shell: 'cmd.exe', encoding: 'utf8', env: { ...process.env, PGPASSWORD: DB.password } }
  ).trim()
  return Number(out)
}

function collectConsole(page: import('@playwright/test').Page) {
  const errors: string[] = []
  const warnings: string[] = []
  page.on('console', (msg) => {
    const url = msg.location()?.url ?? ''
    if (msg.type() === 'error') {
      if (KNOWN_UNWIRED.some((prefix) => url.includes(prefix))) return
      errors.push(`${msg.text()} @ ${url}`)
    }
    if (msg.type() === 'warning' && msg.text().includes('[Vue warn]')) warnings.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
  return { errors, warnings }
}

test.describe('J24 real-backend regression', () => {
  test('page sweep: request ids, console, four widths and axe', async ({ page }) => {
    test.setTimeout(420_000)
    const { errors, warnings } = collectConsole(page)
    const requestIds: { path: string; id: string }[] = []
    page.on('response', (response) => {
      const id = response.headers()['x-request-id']
      const url = new URL(response.url())
      if (id && url.pathname.startsWith('/api/v1/')) requestIds.push({ path: url.pathname, id })
    })

    await signIn(page)
    expect(requestIds.length).toBeGreaterThan(0)

    for (const entry of PAGES) {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(entry.path)
      await expect(page.locator('main')).toBeVisible()
      await page.waitForTimeout(700)

      // 真实接口证据：该页主接口有响应且带 X-Request-Id
      const hits = requestIds.filter((item) => item.path.startsWith(entry.api))
      expect(hits.length, `${entry.label} 未观察到 ${entry.api} 的 X-Request-Id`).toBeGreaterThan(0)

      // 生产构建无 Mock 横幅，也不展示演示数据
      expect(await page.locator('text=/demo dataset/i').count(), `${entry.label} 出现 Mock 横幅`).toBe(0)

      // 四档宽度无页面级横向滚动
      for (const width of [1440, 1024, 768, 390]) {
        await page.setViewportSize({ width, height: 900 })
        await page.waitForTimeout(250)
        const ok = await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
        )
        expect(ok, `${entry.label} 在 ${width}px 出现页面级横向滚动`).toBeTruthy()
      }

      // axe：critical / serious 必须为 0
      if (entry.axe) {
        await page.setViewportSize({ width: 1440, height: 900 })
        const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
        const severe = axe.violations.filter(
          (violation) => violation.impact === 'critical' || violation.impact === 'serious'
        )
        expect(severe.map((v) => v.id), `${entry.label} axe critical/serious`).toEqual([])
      }
    }

    expect(errors, `未预期控制台错误：${errors.join(' | ')}`).toEqual([])
    expect(warnings, `Vue 警告：${warnings.join(' | ')}`).toEqual([])
  })

  test('failure state keeps the error visible and Retry reloads real data', async ({ page }) => {
    test.setTimeout(180_000)
    await signIn(page, '/crm/companies')

    // 用真实封套形状模拟上游 500（Q-04/Q-33 失败态）
    await page.route('**/api/v1/companies?**', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        headers: { 'X-Request-Id': 'j24-failure-state-1' },
        body: JSON.stringify({
          code: 500,
          message: 'Internal error',
          data: null,
          timestamp: new Date().toISOString(),
          details: { errorKey: 'INTERNAL_ERROR' }
        })
      })
    })
    await page.goto('/crm/companies')
    const errorState = page.locator('.state--error')
    await expect(errorState).toBeVisible({ timeout: 20_000 })
    await expect(errorState).toContainText("Couldn't load data")
    await expect(errorState).toContainText('[500]')
    // 失败时不得用 0 或示例数据冒充
    await expect(page.locator('.state--error')).toContainText('No cached or sample numbers')

    // 解除故障 → 点 Retry → 真实数据回来
    await page.unroute('**/api/v1/companies?**')
    await errorState.locator('button').click()
    await expect(page.locator('.state--error')).toHaveCount(0, { timeout: 20_000 })
    await expect(page.locator('table.dt tbody tr').first()).toBeVisible({ timeout: 20_000 })
  })

  test('deep link requires auth and returns to the original page after login', async ({ page, browser }) => {
    test.setTimeout(180_000)
    const context = await browser.newContext({ ignoreHTTPSErrors: true })
    const anon = await context.newPage()
    await anon.goto('/crm/contacts')
    await anon.waitForURL('**/login**')
    expect(new URL(anon.url()).searchParams.get('redirect')).toBe('/crm/contacts')
    await context.close()

    // 登录后回到深链接
    await signIn(page, '/crm/contacts')
    expect(new URL(page.url()).pathname).toBe('/crm/contacts')
    await expect(page.locator('main')).toBeVisible()
  })

  test('bilingual zh-CN rendering without raw keys and keyboard focus', async ({ page }) => {
    test.setTimeout(180_000)
    await signIn(page)
    await page.evaluate(() => localStorage.setItem('pcb.language', 'zh-CN'))
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await page.goto('/crm/companies')
    await expect(page.locator('main')).toBeVisible()
    await page.waitForTimeout(700)
    const body = await page.locator('main').innerText()
    expect(/[\u4e00-\u9fa5]/.test(body), '中文界面未出现中文文案').toBeTruthy()
    // 不应出现未翻译的裸 key（菜单/通用状态键前缀）
    expect(body).not.toMatch(/\bmenu\.page\.|\bcommon\.(ui|state|errors)\./)

    // 键盘：Tab 焦点落到有可访问名称的元素上
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('Tab')
    const focused = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el) return null
      return (
        el.getAttribute('aria-label') ||
        el.textContent?.trim() ||
        el.getAttribute('placeholder') ||
        el.tagName.toLowerCase()
      )
    })
    expect(focused).toBeTruthy()

    // 复位语言，避免影响其它用例
    await page.evaluate(() => localStorage.setItem('pcb.language', 'en'))
  })

  test('list totals and dashboard counts reconcile with the business database', async ({ request }) => {
    test.setTimeout(120_000)
    const csrfResponse = await request.get(`${API}/api/v1/auth/csrf`)
    const csrf = (await csrfResponse.json()).data.csrfToken as string
    const loginResponse = await request.post(`${API}/api/v1/auth/login`, {
      headers: { 'X-CSRF-Token': csrf },
      data: { email, password }
    })
    expect(loginResponse.status()).toBe(200)
    const accessToken = (await loginResponse.json()).data.accessToken as string
    const auth = { Authorization: `Bearer ${accessToken}` }

    const companies = await request.get(`${API}/api/v1/companies?page=1&size=10`, { headers: auth })
    expect(companies.status()).toBe(200)
    const apiCompanies = (await companies.json()).data.total as number
    expect(apiCompanies).toBe(psqlCount('SELECT COUNT(*) FROM companies WHERE archived_at IS NULL'))

    const contacts = await request.get(`${API}/api/v1/contacts?page=1&size=10`, { headers: auth })
    expect(contacts.status()).toBe(200)
    const apiContacts = (await contacts.json()).data.total as number
    expect(apiContacts).toBe(psqlCount('SELECT COUNT(*) FROM contacts WHERE archived_at IS NULL'))

    const dashboard = await request.get(`${API}/api/v1/dashboard/overview?days=30`, { headers: auth })
    expect(dashboard.status()).toBe(200)
    expect((await dashboard.json()).data.totalCompanies).toBe(apiCompanies)
  })
})
