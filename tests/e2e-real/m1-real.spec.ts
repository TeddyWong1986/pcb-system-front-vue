import { expect, test } from '@playwright/test'

/**
 * J08：真实后端 M1 纵向切片的浏览器自检（真实 Chrome + 同源 HTTPS + 真实 PostgreSQL）。
 *
 * 覆盖：登录 → Dashboard 真实计数（带 X-Request-Id）→ UI 新增公司 → 接口新增联系人 →
 * 列表读回 → 刷新读回 → 已登录深链接 → Q-33 界面自检（生产构建无 Mock）。
 *
 * Owner 凭据只从环境变量读取（仓库不内置任何默认密码，D-M1-02）：
 *   E2E_EMAIL / E2E_PASSWORD
 * 真实后端由外部启动（REAL_BACKEND，默认 http://127.0.0.1:8080），
 * 前端入口由 playwright.real.config.ts 的 webServer 拉起（scripts/real-entry.mjs）。
 */

const email = process.env.E2E_EMAIL
const password = process.env.E2E_PASSWORD

test.skip(!email || !password, 'E2E_EMAIL / E2E_PASSWORD 未设置，跳过真实联调')

const COMPANY_NAME = `E2E Real ${Date.now()}`
const COMPANY_WEBSITE = `https://e2e-real-${Date.now()}.example`
const CONTACT_FULL_NAME = 'E2E Real Contact'
const CONTACT_EMAIL = `e2e.real.${Date.now()}@example.com`

async function signIn(page: import('@playwright/test').Page) {
  await page.goto('/login')
  await page.locator('input[type="email"]').fill(email as string)
  await page.locator('input[type="password"]').fill(password as string)
  await page.locator('button:has-text("Sign in"), button[type="submit"]').first().click()
  await page.waitForURL('**/dashboard')
}

test.describe('J08 real-backend M1 slice', () => {
  test('login, real dashboard counts with request id, company creation, contact, refresh and deep link', async ({ page, request }) => {
    // 1) 登录（真实认证链路：access token 只驻内存，refresh cookie 由浏览器持有）
    await signIn(page)

    // 2) Dashboard：真实计数 + X-Request-Id 回显
    const overview = page.waitForResponse((res) => res.url().includes('/api/v1/dashboard/overview') && res.request().method() === 'GET')
    await page.goto('/dashboard')
    const ovRes = await overview
    expect(ovRes.status()).toBe(200)
    expect(ovRes.headers()['x-request-id']).toBeTruthy()
    const ovBody = await ovRes.json()
    expect(ovBody.code).toBe(200)
    expect(typeof ovBody.data.totalCompanies).toBe('number')

    // 3) UI 新增公司（CompanyFormDialog -> POST /companies）
    await page.goto('/crm/companies')
    await page.locator('button:has-text("Add Company"), button:has-text("新增公司")').first().click()
    const dialog = page.locator('.el-dialog:visible')
    await dialog.locator('input').nth(0).fill(COMPANY_NAME)
    await dialog.locator('input').nth(2).fill(COMPANY_WEBSITE)
    await dialog.locator('.el-select').first().click()
    await page.locator('.el-select-dropdown__item:visible').first().click()
    await dialog.locator('.el-form-item', { hasText: 'Source / evidence' }).locator('input').fill('Created by J08 real-backend E2E')
    await dialog.locator('button:has-text("Create company"), button:has-text("创建公司")').first().click()
    // 列表按名称排序、分页 10 条：新公司可能落在第 2 页，用名称过滤定位
    await page.locator('input[placeholder="Name, domain or ID"]').fill(COMPANY_NAME)
    await page.locator('button:has-text("Search")').first().click()
    await expect(page.locator(`tr:has-text("${COMPANY_NAME}")`).first()).toBeVisible({ timeout: 15_000 })

    // 4) 取公司 ID（真实列表接口按 keyword 检索；token 由 refresh 轮换获得）
    //    APIRequestContext 不吃浏览器上下文的 ignoreHTTPSErrors，改打 HTTP 直连并显式携带会话 cookie
    const api = page.request
    await api.addCookies(await page.context().cookies())
    const csrfRes = await api.get('http://127.0.0.1:8080/api/v1/auth/csrf')
    const csrfToken = (await csrfRes.json()).data.csrfToken as string
    const refreshRes = await api.post('http://127.0.0.1:8080/api/v1/auth/refresh', {
      headers: { 'X-CSRF-TOKEN': csrfToken }
    })
    expect(refreshRes.status()).toBe(200)
    const accessToken = (await refreshRes.json()).data.accessToken as string
    const auth = { Authorization: `Bearer ${accessToken}` }
    const found = await api.get(`http://127.0.0.1:8080/api/v1/companies?keyword=${encodeURIComponent(COMPANY_NAME)}&page=1&size=10`, { headers: auth })
    expect(found.status()).toBe(200)
    const items: { id: string; companyName: string }[] = (await found.json()).data.records
    const company = items.find((c) => c.companyName === COMPANY_NAME)
    expect(company).toBeTruthy()

    // 5) 接口新增联系人（真实 POST /contacts；Bearer 由同浏览器会话登录获得）
    const contactRes = await api.post('http://127.0.0.1:8080/api/v1/contacts', {
      data: {
        companyId: company!.id,
        fullName: CONTACT_FULL_NAME,
        firstName: 'E2E',
        lastName: 'Real',
        email: CONTACT_EMAIL,
        source: 'WEBSITE',
        sourceUrl: 'https://e2e-real.example/contact'
      },
      headers: auth
    })
    expect([200, 201]).toContain(contactRes.status())
    const contactJson = await contactRes.json()
    expect(contactJson.code).toBe(200)
    expect(contactJson.data.contactability).toBe('UNVERIFIED')

    // 6) 联系人读回（列表含新联系人，contactability 由后端推导；同样按关键字过滤定位）
    await page.goto('/crm/contacts')
    await page.locator('input[placeholder="e.g. an email, a name or CT-00012"]').fill(CONTACT_FULL_NAME)
    await page.locator('button:has-text("Search")').first().click()
    await expect(page.locator(`tr:has-text("${CONTACT_FULL_NAME}")`).first()).toBeVisible({ timeout: 15_000 })

    // 7) 刷新读回（公司列表在 reload 后仍在；同样用名称过滤定位）
    await page.goto('/crm/companies')
    await page.locator('input[placeholder="Name, domain or ID"]').fill(COMPANY_NAME)
    await page.locator('button:has-text("Search")').first().click()
    await expect(page.locator(`tr:has-text("${COMPANY_NAME}")`).first()).toBeVisible()
    await page.reload()
    await page.locator('input[placeholder="Name, domain or ID"]').fill(COMPANY_NAME)
    await page.locator('button:has-text("Search")').first().click()
    await expect(page.locator(`tr:has-text("${COMPANY_NAME}")`).first()).toBeVisible()

    // 8) 已登录深链接：新页面（无内存 token）经 refresh cookie 恢复会话直达详情页
    const detailUrl = `/crm/companies/${company!.id}`
    const page2 = await page.context().newPage()
    await page2.goto(detailUrl)
    await page2.waitForLoadState('networkidle')
    expect(page2.url()).toContain(detailUrl)
    expect(page2.url()).not.toContain('/login')

    // 9) Q-33 界面自检：生产构建无 Mock 横幅，页面展示的是真实接口数据
    await page2.goto('/dashboard')
    await page2.waitForLoadState('networkidle')
    expect(await page2.locator('.el-dialog').count()).toBe(0)
    expect(await page2.locator('text=/demo dataset/i').count()).toBe(0)
  })
})
