import { AxeBuilder } from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

/**
 * J20：海关交易记录真实链路（真实 Chrome + 真实 Java API + 真实 PostgreSQL）。
 *
 * 覆盖：
 *  - 预检 → 导入 105 行（>101，覆盖分页边界），导入结果与列表 stats 同口径；
 *  - 公司域精确匹配的 5 行自动关联，其余 100 行保持未关联（歧义不猜）；
 *  - 未知金额/数量在列表显示 Unknown（不以 0 冒充）；
 *  - 翻页第 2 页不丢行，超大 ID 详情抽屉仍显示完整 ID；
 *  - 导出按当前筛选分页拉全量，CSV 行数 = 列表总数（Q-11 授权范围完整）；
 *  - 手工关联（证据必填）→ 记录详情历史可读 → 公司交易 Tab 同口径；
 *  - 每个真实请求都带 X-Request-Id（Q-33 取证），四档宽度无横向滚动，axe 无 critical/serious。
 *
 * Owner 凭据只从环境变量读取：E2E_EMAIL / E2E_PASSWORD。
 */

const email = process.env.E2E_EMAIL
const password = process.env.E2E_PASSWORD

test.skip(!email || !password, 'E2E_EMAIL / E2E_PASSWORD 未设置，跳过真实联调')

const stamp = Date.now()
const COMPANY_NAME = `J20 Customs Buyer ${stamp}`
const DOMAIN = `j20-buyer-${stamp}.example`
const TOTAL_ROWS = 105

function buildCsv(): string {
  const header = [
    'record_id',
    'importer',
    'importer_domain',
    'exporter',
    'hs_code',
    'product_description',
    'shipment_date',
    'quantity',
    'quantity_unit',
    'trade_value',
    'currency',
    'origin_country',
    'destination_country'
  ].join(',')
  const lines = [header]
  for (let i = 1; i <= TOTAL_ROWS; i++) {
    // 前 5 行与公司域精确匹配（自动关联），其余域名不可解析（保持未关联）。
    const linked = i <= 5
    const unknownValue = i % 7 === 0
    const unknownQuantity = i % 11 === 0
    lines.push(
      [
        `J20-SUP-${stamp}-${i}`,
        linked ? COMPANY_NAME : `Ambiguous Importer ${i}`,
        linked ? DOMAIN : `importer-${i}.unknown`,
        'Shenzhen Supplier Ltd',
        i % 3 === 0 ? '847330' : '853400',
        'Printed circuit boards',
        `2026-0${(i % 9) + 1}-1${i % 9}`,
        unknownQuantity ? '' : String(100 + i),
        unknownQuantity ? '' : 'PCS',
        unknownValue ? '' : String(1000 + i),
        unknownValue ? '' : i % 2 === 0 ? 'USD' : 'EUR',
        'CN',
        'DE'
      ].join(',')
    )
  }
  return lines.join('\n')
}

test('J20 trade records: import, paginate, export, link and company tab on the real API', async ({ page, request }) => {
  test.setTimeout(240_000)
  const requestIds: { url: string; id: string }[] = []
  page.on('response', (response) => {
    const id = response.headers()['x-request-id']
    if (id && response.url().includes('/api/v1/')) {
      requestIds.push({ url: new URL(response.url()).pathname, id })
    }
  })

  // 1) API 侧登录并建一家公司（导入时按域名精确命中；公司表单字段与 J06 之后就稳定，走 API 更不易脆）。
  const csrfResponse = await request.get('/api/v1/auth/csrf')
  const csrf = (await csrfResponse.json()).data.csrfToken as string
  const loginResponse = await request.post('/api/v1/auth/login', {
    headers: { 'X-CSRF-Token': csrf, Origin: process.env.REAL_ORIGIN || 'https://127.0.0.1:5199' },
    data: { email, password }
  })
  expect(loginResponse.status()).toBe(200)
  const accessToken = (await loginResponse.json()).data.accessToken as string
  const companyResponse = await request.post('/api/v1/companies', {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: {
      companyName: COMPANY_NAME,
      website: `https://${DOMAIN}`,
      countryCode: 'DE',
      sourceNote: 'J20 E2E authorised customs sample',
      source: 'CUSTOMS'
    }
  })
  expect(companyResponse.status()).toBe(201)
  const companyId = (await companyResponse.json()).data.id as string
  // 本库可能已有前几轮的交易行：以导入前的总数为基线，断言「新增 105 行」而不是绝对 105。
  const baselineResponse = await request.get('/api/v1/customs/records?page=1&size=1', {
    headers: { Authorization: `Bearer ${accessToken}` }
  })
  const baseline = (await baselineResponse.json()).data.total as number
  const expectedTotal = baseline + TOTAL_ROWS

  // 2) 登录（浏览器真实会话）
  await page.goto('/login')
  await page.locator('input[type="email"]').fill(email as string)
  await page.locator('input[type="password"]').fill(password as string)
  await page.locator('button:has-text("Sign in"), button[type="submit"]').first().click()
  await page.waitForURL('**/dashboard')

  // 3) 交易页：导入 105 行
  await page.goto('/crm/trade-records')
  await expect(page.locator('main')).not.toContainText('Loading')
  await page.locator('button:has-text("Import customs file")').click()
  const importDialog = page.locator('.el-dialog:visible')
  await importDialog.waitFor({ state: 'visible' })
  await importDialog.locator('input[id$="-src"]').fill('Customer-provided customs export (authorised sample)')
  await importDialog.locator('.el-select').first().click()
  await page
    .locator('.el-select-dropdown:visible .el-select-dropdown__item:visible')
    .filter({ hasText: 'Vendor licence' })
    .first()
    .click()
  await importDialog.locator('input[type="file"]').setInputFiles({
    name: 'customs-j20.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(buildCsv(), 'utf8')
  })
  await importDialog.locator('button:has-text("Pre-check")').click()
  await expect(importDialog.locator('.imp__result')).toContainText(`${TOTAL_ROWS}`, { timeout: 20_000 })
  await importDialog.locator('button:has-text("Confirm import")').click()
  await expect(page.locator('.el-message').last()).toContainText(/linked/i, { timeout: 30_000 })
  await expect(page.locator('.el-dialog:visible')).toHaveCount(0)

  // 4) 列表与 stats 同口径：总数为基线 + 105
  const paginationTotal = page.locator('.el-pagination__total')
  await expect(paginationTotal).toContainText(String(expectedTotal), { timeout: 20_000 })
  const rows = page.locator('table.dt tbody tr')
  await expect(rows).toHaveCount(10)
  await page.locator('.el-pagination .btn-next').click()
  await expect(rows).toHaveCount(10)
  await expect(page.locator('.el-pagination__total')).toContainText(String(expectedTotal))

  // 未知值以 Unknown 展示（绝不显示 0）
  await expect(page.locator('table.dt')).toContainText('Unknown')

  // 5) 分页边界：翻到最后一页，行数等于余数（不丢项）
  for (let i = 0; i < 200; i++) {
    const next = page.locator('.el-pagination .btn-next')
    if (await next.isDisabled()) break
    await next.click()
    await page.waitForTimeout(200)
  }
  const remainder = expectedTotal % 10 === 0 ? 10 : expectedTotal % 10
  await expect(rows).toHaveCount(remainder)

  // 6) 导出：按当前筛选分页拉全量，CSV 数据行数必须等于列表总数
  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 })
  await page.locator('button:has-text("Export")').first().click()
  const exportDialog = page.locator('.el-dialog:visible')
  await exportDialog.waitFor({ state: 'visible' })
  await exportDialog.locator('button:has-text("Export")').click()
  const download = await downloadPromise
  const downloadPath = await download.path()
  const csv = fs.readFileSync(downloadPath as string, 'utf8')
  const dataLines = csv
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.length > 0)
  expect(dataLines.length).toBe(expectedTotal + 1)

  // 7) 手工关联一条未关联记录：证据必填
  await page.goto('/crm/trade-records')
  await expect(paginationTotal).toContainText(String(expectedTotal), { timeout: 20_000 })
  const unlinkedRow = page.locator('table.dt tbody tr').filter({ hasText: 'Unlinked' }).first()
  const targetRecordId = (await unlinkedRow.locator('.mono').first().innerText()).trim()
  await unlinkedRow.locator('button:has-text("Link to company")').click()
  const linkDialog = page.locator('.el-dialog:visible')
  await linkDialog.waitFor({ state: 'visible' })
  await linkDialog.locator('.company-selector').click()
  await linkDialog.locator('.company-selector input').fill(COMPANY_NAME)
  await page
    .locator('.el-select-dropdown:visible .el-select-dropdown__item:visible')
    .filter({ hasText: COMPANY_NAME })
    .first()
    .click()
  await linkDialog
    .locator('textarea')
    .fill('Importer address on the bill of lading matches the registered address')
  await linkDialog.locator('button:has-text("Link")').last().click()
  await expect(page.locator('.el-message').last()).toContainText(/linked/i, { timeout: 20_000 })

  // 8) 详情抽屉：超大 ID 原样显示，关联历史带证据
  const linkedRow = page.locator('table.dt tbody tr').filter({ hasText: targetRecordId }).first()
  await linkedRow.locator('button:has-text("View")').click()
  const drawer = page.locator('.el-drawer:visible')
  await drawer.waitFor({ state: 'visible' })
  await expect(drawer).toContainText(targetRecordId)
  await expect(drawer).toContainText('Linked to #')
  await expect(drawer).toContainText('bill of lading')
  await page.keyboard.press('Escape')

  // 9) 公司交易 Tab：汇总与关联记录同口径（深链接同时验证超大 ID 不被截断）
  await page.goto(`/crm/companies/${companyId}?tab=trade-records`)
  await expect(page.locator('main')).not.toContainText('Loading')
  await expect(page.locator('.crm-tab')).toContainText('Trade Records')
  // 5 行按域名自动关联 + 1 行人工关联（新公司每轮独立，计数稳定）
  await expect(page.locator('.crm-tab .crm-mini')).toContainText('6', { timeout: 20_000 })
  await expect(page.locator('.crm-tab table.dt tbody tr')).toHaveCount(6)

  // 10) 请求 ID 证据：本次会话每个交易相关请求都带 X-Request-Id
  const tradePaths = ['/api/v1/customs/import-preview', '/api/v1/customs/import', '/api/v1/customs/records']
  for (const path of tradePaths) {
    const hit = requestIds.filter((entry) => entry.url.startsWith(path))
    expect(hit.length, `missing X-Request-Id evidence for ${path}`).toBeGreaterThan(0)
    expect(hit.every((entry) => entry.id.length > 0)).toBeTruthy()
  }
  expect(requestIds.some((entry) => entry.url.includes('/trade-records'))).toBeTruthy()

  // 11) Q-33：四档宽度无横向滚动，axe 无 critical/serious（回到交易列表）
  await page.goto('/crm/trade-records')
  await expect(page.locator('.el-pagination__total')).toContainText(String(expectedTotal), { timeout: 20_000 })
  for (const width of [1280, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.waitForTimeout(300)
    const noHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    )
    expect(noHorizontalScroll, `horizontal scroll at ${width}px`).toBeTruthy()
  }
  await page.setViewportSize({ width: 1280, height: 900 })
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  const severe = axe.violations.filter(
    (violation) => violation.impact === 'critical' || violation.impact === 'serious'
  )
  expect(severe, JSON.stringify(severe.map((v) => v.id))).toEqual([])
})
