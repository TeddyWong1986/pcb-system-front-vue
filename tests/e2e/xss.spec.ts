import { test, expect, type Page, type Dialog } from '@playwright/test'
import { attachConsole, goto, login, selectOption, expectNoConsoleNoise } from './helpers'

/**
 * XSS probes (task: <img onerror>, <script>, <svg onload>, javascript:, entity-encoded,
 * mutation-context payloads). Payloads go through user inputs that render as text:
 * company search, global search keyword, company name, contact name, quotation note.
 * Success = payload shows up escaped as text, nothing executes, no console noise.
 */
const PAYLOADS: Array<{ name: string; value: string }> = [
  { name: 'img-onerror', value: '<img src=x onerror=alert(1)>' },
  { name: 'script-tag', value: '<script>alert(1)</script>' },
  { name: 'svg-onload', value: '<svg onload=alert(1)>' },
  { name: 'javascript-uri', value: 'javascript:alert(1)' },
  { name: 'entity-encoded', value: '&lt;script&gt;alert(1)&lt;/script&gt;' },
  { name: 'mutation-context', value: '<noscript><p title="</noscript><img src=x onerror=alert(1)>">' }
]

async function assertNoExecution(page: Page, executed: string[]): Promise<void> {
  expect(executed, `XSS executed: ${executed.join(' | ')}`).toEqual([])
  expect(await page.locator('img[src="x"], img[src="x "], script:has-text("alert(1)")').count()).toBe(0)
}

test.describe('T20 E2E — XSS probes', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
    // Any dialog that appears means a payload executed (alert/confirm/prompt).
    await page.evaluate(() => {
      ;(window as unknown as { __xssDialogs: string[] }).__xssDialogs = []
    })
    page.on('dialog', (d: Dialog) => {
      void d.dismiss().then(
        () =>
          page.evaluate((text) => {
            ;(window as unknown as { __xssDialogs: string[] }).__xssDialogs?.push(text)
          }, `${d.type()}: ${d.message()}`)
      )
    })
  })

  for (const payload of PAYLOADS) {
    test(`payload "${payload.name}" is inert in company search`, async ({ page }) => {
      const console = attachConsole(page)
      await goto(page, '/crm/companies')
      const search = page.locator('.filter input').first()
      await search.fill(payload.value)
      await page.locator('.filter button[type="submit"]').click()
      await page.waitForTimeout(1200)
      const executed = await page.evaluate(() => (window as unknown as { __xssDialogs?: string[] }).__xssDialogs ?? [])
      await assertNoExecution(page, executed)
      // No injected IMG/onerror element anywhere in the rendered page
      const injected = await page.evaluate(() => {
        const bad: string[] = []
        document.querySelectorAll('img').forEach((img) => {
          const src = img.getAttribute('src') || ''
          if (src.includes('<') || img.hasAttribute('onerror')) bad.push(src)
        })
        return bad
      })
      expect(injected).toEqual([])
      expectNoConsoleNoise(console)
    })

    test(`payload "${payload.name}" is inert in global search results`, async ({ page }) => {
      const console = attachConsole(page)
      await goto(page, '/lead-generation/search')
      await page.locator('#crit-country').click()
      await page
        .locator('.el-select-dropdown:visible .el-select-dropdown__item:visible')
        .first()
        .click()
      await page.locator('#crit-keyword').fill(payload.value)
      await page.locator('#crit-limit').fill('5')
      await page.locator('.crit-sources .chip input[value="GOOGLE"]').check()
      await page.locator('button[type="submit"]').click()
      await page.waitForTimeout(2500)
      const executed = await page.evaluate(() => (window as unknown as { __xssDialogs?: string[] }).__xssDialogs ?? [])
      await assertNoExecution(page, executed)
      expect(await page.locator('img[src="x"]').count()).toBe(0)
      expectNoConsoleNoise(console)
    })
  }

  test('payload in company + contact names stays inert text', async ({ page }) => {
    const console = attachConsole(page)
    await goto(page, '/crm/companies')
    await page.locator('button:has-text("Add Company")').click()
    const name = PAYLOADS[0].value
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Company Name") input')
      .fill(name)
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Source / evidence") input')
      .fill('XSS probe')
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Website") input')
      .fill('https://xss-probe.example')
    await selectOption(page, '.el-dialog:visible .el-form-item:has-text("Country") .el-select', 'Germany')
    await page.locator('.el-dialog:visible button:has-text("Create company")').click()
    await page.waitForTimeout(1000)
    const executed = await page.evaluate(() => (window as unknown as { __xssDialogs?: string[] }).__xssDialogs ?? [])
    await assertNoExecution(page, executed)
    // The company is on page 2 of the default list — search for it to bring it to page 1
    await page.locator('.filter input').first().fill(name)
    await page.locator('.filter button[type="submit"]').click()
    await page.waitForTimeout(1200)
    // The escaped payload is visible as inert text in the filtered list
    const list = await page.locator('main').innerText()
    expect(list).toContain('<img src=x onerror=alert(1)>')
    // Open the company detail, then add a contact whose name carries a payload
    await page
      .locator('.dt tbody tr')
      .getByRole('button', { name: /view details/i })
      .first()
      .click()
    await page.waitForURL('**/crm/companies/*')
    await page.locator('.el-tabs__item:has-text("Contacts")').click()
    await page.locator('.crm-tab__bar button:has-text("Add Contact")').click()
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Full Name") input')
      .fill('<svg onload=alert(2)>')
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Email"):not(:has-text("Email status")) input:not([role="combobox"])')
      .fill('xss.contact@example.com')
    await selectOption(page, '.el-dialog:visible .el-form-item:has-text("Source") .el-select', 'Manual entry')
    await page.locator('.el-dialog:visible button:has-text("Add")').click()
    await page.waitForTimeout(700)
    const executedAfterContact = await page.evaluate(() => (window as unknown as { __xssDialogs?: string[] }).__xssDialogs ?? [])
    await assertNoExecution(page, executedAfterContact)
    // The contacts tab re-renders after the async add; poll until the payload shows as text
    await expect
      .poll(async () => page.locator('main').innerText(), { timeout: 10_000 })
      .toContain('<svg onload=alert(2)>')
    expectNoConsoleNoise(console)
  })

  test('payload in quotation note stays inert text', async ({ page }) => {
    const console = attachConsole(page)
    await goto(page, '/sales/rfq')
    // Create an RFQ whose note carries the payload
    await page.locator('button:has-text("New RFQ"), button:has-text("Create RFQ")').first().click()
    // Required fields first (company via the custom selector), then the payload in the note
    await page.locator('.company-selector').click()
    await page.locator('.company-selector input').fill('Sample')
    await page.waitForTimeout(1200)
    await page.locator('.el-select-dropdown:visible .el-select-dropdown__item:visible').first().click()
    // Product defaults to "PCB" (PRODUCTS = PCB / PCBA / PCB + PCBA) — nothing to pick
    await page.locator('.el-dialog:visible .fld:has-text("Quantity") input').fill('100')
    const noteInput = page.locator('.el-dialog:visible .fld:has-text("Note") input').first()
    await noteInput.fill(PAYLOADS[2].value)
    await page.locator('.el-dialog:visible button:has-text("Save"), .el-dialog:visible button:has-text("Create RFQ")').click()
    await page.waitForTimeout(900)
    const executed = await page.evaluate(() => (window as unknown as { __xssDialogs?: string[] }).__xssDialogs ?? [])
    await assertNoExecution(page, executed)
    // Open the RFQ detail drawer: the note renders as escaped inert text
    // (the drawer is teleported to <body>, so read body text, not main)
    await page
      .locator('.rfqv__mono')
      .first()
      .click()
    await page
      .locator('.el-drawer:visible')
      .getByText('<svg onload=alert(1)>')
      .waitFor({ timeout: 10_000 })
    const drawer = await page.locator('body').innerText()
    expect(drawer).toContain('<svg onload=alert(1)>')
    expectNoConsoleNoise(console)
  })
})
