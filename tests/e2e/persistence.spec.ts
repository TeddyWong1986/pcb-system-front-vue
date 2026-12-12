import { test, expect, type Page } from '@playwright/test'
import { attachConsole, goto, login, resetDemoData, selectOption, expectNoConsoleNoise } from './helpers'

/** StatCard by label. The label element also holds the sr-only hint, so the match is anchored, not exact. */
function metric(page: Page, name: string) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const label = page.locator('.stat__label').filter({ hasText: new RegExp(`^${escaped}(\\s|$)`) })
  return page.locator('.stat').filter({ has: label })
}

test.describe('T20 E2E — persistence & cross-page consistency', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
    await resetDemoData(page)
  })

  test('created company survives a page refresh', async ({ page }) => {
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
    await expect(page.locator('.dt tbody')).toContainText('Persistence Test GmbH', { timeout: 20_000 })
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
    // Wait for the send POST to resolve before leaving: an early navigation aborts it.
    await expect(page.locator('.el-dialog:visible:has-text("Compose email")')).toBeHidden({ timeout: 30_000 })
    await goto(page, '/email/sent')
    const sent = page.getByRole('row').filter({ hasText: 'Persistence send' })
    // J18 起状态列按 SMTP 语义展示：ACCEPTED 显示为 "Accepted (SMTP)"
    await expect(sent).toContainText(/Accepted \(SMTP\)/, { timeout: 30_000 })
    await page.reload()
    await expect(sent).toContainText(/Accepted \(SMTP\)/, { timeout: 30_000 })
  })

  test('cross-page numbers agree: dashboard vs list pages', async ({ page }) => {
    const console = attachConsole(page)
    await goto(page, '/dashboard?range=30')
    await expect(metric(page, 'Total Companies')).toBeVisible()
    const companyTotal = await metric(page, 'Total Companies').locator('.stat__value').innerText()
    expect(Number(companyTotal)).toBeGreaterThan(0)
    const pending = await page.locator('.dash-alert strong').innerText()
    const today = await page.getByRole('tab', { name: /^Today/ }).locator('.tab-cnt').innerText()
    const overdue = await page.getByRole('tab', { name: /^Overdue/ }).locator('.tab-cnt').innerText()
    const sent = await metric(page, 'Emails Sent').locator('.stat__value').innerText()
    const accepted = (await metric(page, 'Emails Sent').locator('.stat__sub').innerText()).match(/^([\d,]+) accepted/)?.[1]
    expect(accepted).toBeDefined()
    const replies = await metric(page, 'Emails Replied').locator('.stat__value').innerText()
    const activeOpps = await metric(page, 'Active Opportunities').locator('.stat__value').innerText()

    await goto(page, '/crm/companies')
    await expect(metric(page, 'Total Companies').locator('.stat__value')).toHaveText(companyTotal)
    await goto(page, '/email/inbox')
    await expect(page.getByRole('button', { name: /^Unhandled/ }).locator('b')).toHaveText(pending)
    await goto(page, '/followup/today')
    await expect(metric(page, 'Due Today').locator('.stat__value')).toHaveText(today)
    await expect(metric(page, 'Overdue').locator('.stat__value')).toHaveText(overdue)
    await goto(page, '/analytics/email?days=30')
    await expect(metric(page, 'Sent').locator('.stat__value')).toHaveText(sent)
    await expect(metric(page, 'Sent').locator('.stat__sub')).toContainText(`${accepted} accepted`)
    await expect(metric(page, 'Replies').locator('.stat__value')).toHaveText(replies)
    await goto(page, '/sales/opportunities')
    const stageCounts = await page.locator('.opp__col:not([data-stage="WON"], [data-stage="LOST"]) .opp__count').allInnerTexts()
    expect(stageCounts).toHaveLength(9)
    expect(stageCounts.reduce((total, count) => total + Number(count), 0)).toBe(Number(activeOpps))
    expectNoConsoleNoise(console)
  })
})
