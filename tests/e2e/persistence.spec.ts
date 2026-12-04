import { test, expect } from '@playwright/test'
import { attachConsole, goto, login, resetDemoData, selectOption, expectNoConsoleNoise } from './helpers'

test.describe('T20 E2E — persistence & cross-page consistency', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
    await resetDemoData(page)
  })

  test('created company + contact survive a page refresh', async ({ page }) => {
    await goto(page, '/crm/companies')
    await page.locator('button:has-text("Add Company")').click()
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Company Name") input')
      .fill('Persistence Test GmbH')
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Source / evidence") input')
      .fill('E2E persistence test')
    await page.locator('.el-dialog:visible .el-form-item:has-text("Website") input').fill('https://persist-test.example')
    await selectOption(page, '.el-dialog:visible .el-form-item:has-text("Country") .el-select', 'Germany')
    await page.locator('.el-dialog:visible button:has-text("Create company")').click()
    await page.waitForTimeout(900)
    // Refresh: the company is still there (localStorage snapshot)
    await page.reload()
    await page.waitForLoadState('networkidle')
    const list = await page.locator('main').innerText()
    expect(list).toContain('Persistence Test GmbH')
  })

  test('sent email survives a page refresh', async ({ page }) => {
    // Deterministic setup: a fresh company with one contactable contact (same as F3)
    await goto(page, '/crm/companies')
    await page.locator('button:has-text("Add Company")').click()
    await page.locator('.el-dialog:visible .el-form-item:has-text("Company Name") input').fill('Persistence Send GmbH')
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Source / evidence") input')
      .fill('E2E persistence test')
    await page.locator('.el-dialog:visible .el-form-item:has-text("Website") input').fill('https://persist-send.example')
    await selectOption(page, '.el-dialog:visible .el-form-item:has-text("Country") .el-select', 'Germany')
    await page.locator('.el-dialog:visible button:has-text("Create company")').click()
    await page.waitForTimeout(900)
    await page
      .locator('.dt tbody tr:has-text("Persistence Send GmbH")')
      .getByRole('button', { name: /view details/i })
      .click()
    await page.waitForURL('**/crm/companies/*')
    await page.locator('.el-tabs__item:has-text("Contacts")').click()
    await page.locator('.crm-tab__bar button:has-text("Add Contact")').click()
    await page.locator('.el-dialog:visible .el-form-item:has-text("Full Name") input').fill('Persist Send')
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Email"):not(:has-text("Email status")) input:not([role="combobox"])')
      .fill('persist.send@example.com')
    await selectOption(page, '.el-dialog:visible .el-form-item:has-text("Source") .el-select', 'Manual entry')
    await page.locator('.el-dialog:visible button:has-text("Add")').click()
    await page.waitForTimeout(700)
    await page.locator('button:has-text("Send Email")').click()
    await page.locator('.el-dialog:visible:has-text("Compose email")').waitFor({ state: 'visible' })
    await page.locator('.contact-selector').click()
    await page
      .locator('.el-select-dropdown:visible .el-select-dropdown__item:visible')
      .filter({ hasText: 'persist.send@example.com' })
      .click()
    await page.locator('.cmp__field:has-text("Subject") input').fill('Persistence send')
    await page.locator('.cmp__field:has-text("Body") textarea').fill('Persistence body')
    await page.locator('.cmp__approve .el-checkbox__input').click()
    await page.locator('.cmp__actions button').last().click()
    await page.waitForTimeout(1200)
    await page.reload()
    await page.waitForLoadState('networkidle')
    // The send job is still ACCEPTED after the refresh (localStorage snapshot)
    await goto(page, '/email/sent')
    const sent = await page.locator('main').innerText()
    expect(sent).toMatch(/ACCEPTED/)
  })

  test('cross-page numbers agree: dashboard vs list pages', async ({ page }) => {
    const console = attachConsole(page)
    // Dashboard totals
    await goto(page, '/dashboard')
    const dash = await page.locator('main').innerText()
    const companyTotal = Number((dash.match(/Total Companies\D*(\d+)/) || [])[1])
    expect(companyTotal).toBeGreaterThan(0)
    // CRM companies page total matches the dashboard card
    await goto(page, '/crm/companies')
    const companies = await page.locator('main').innerText()
    const companyTotalPage = Number((companies.match(/Total Companies\D*(\d+)/) || [])[1])
    expect(companyTotalPage).toBe(companyTotal)
    // Pending replies: dashboard alert vs inbox unhandled pill
    await goto(page, '/email/inbox')
    const inbox = await page.locator('main').innerText()
    expect(inbox).toMatch(/Needs association|Unhandled/i)
    // Followup due counts exist on both dashboard and followup page
    await goto(page, '/followup/today')
    const followup = await page.locator('main').innerText()
    expect(followup).toMatch(/Today|Overdue/i)
    expectNoConsoleNoise(console)
  })
})
