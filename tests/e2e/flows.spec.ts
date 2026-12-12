import { test, expect } from '@playwright/test'
import {
  attachConsole,
  checkNoHorizontalScroll,
  confirmDialog,
  confirmElMessageBox,
  expectNoConsoleNoise,
  goto,
  lastToast,
  login,
  resetDemoData,
  selectOption,
  setLatency,
  waitSearchTerminal
} from './helpers'

test.describe('T20 E2E — 10 main flows', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
    await resetDemoData(page)
    await setLatency(page, 150)
  })

  test('F1 login -> dashboard KPI card -> click navigates with query filter', async ({ page }) => {
    await goto(page, '/dashboard')
    const body = await page.locator('main').innerText()
    expect(body).toMatch(/Total Companies/)
    expect(body).toMatch(/Contacts/)
    // Click the Total Companies card -> companies list page
    await page.locator('.stat:has-text("Total Companies")').click()
    await page.waitForURL('**/crm/companies')
    expect(page.url()).toContain('/crm/companies')
    // Click a country bar -> companies filtered by country
    await goto(page, '/dashboard')
    await page.locator('.bar-row:has-text("Germany")').click()
    await page.waitForURL('**/crm/companies?country=*')
    expect(page.url()).toMatch(/\/crm\/companies\?country=/)
    expectNoConsoleNoise(attachConsole(page))
    expect(await checkNoHorizontalScroll(page)).toBe(true)
  })

  test('F2 global search -> task completes -> import -> duplicate review -> merge', async ({ page }) => {
    await goto(page, '/lead-generation/search')
    await selectOption(page, '#crit-country', 'Germany')
    await page.locator('#crit-keyword').fill('automotive')
    await page.locator('#crit-limit').fill('20')
    await page.locator('.crit-sources .chip input[value="GOOGLE"]').check()
    await page.locator('button[type="submit"]').click()
    const status = await waitSearchTerminal(page)
    expect(status).toMatch(/completed|partial success/i)
    const rows = await page.locator('.dt tbody tr').count()
    expect(rows).toBeGreaterThan(0)
    // Import to CRM: select rows -> bulk bar -> Import -> confirm -> summary
    await page.locator('.dt tbody input[type="checkbox"]').first().check()
    await page.locator('button:has-text("Import to CRM")').click()
    await confirmDialog(page)
    await page.locator('.summary').waitFor({ state: 'visible' })
    const summary = await page.locator('.summary').innerText()
    expect(summary).toMatch(/created/i)
    // Duplicate review: open the first open case, merge, confirm
    await goto(page, '/data-center/duplicates')
    await page.locator('.dt tbody tr').first().click()
    await page.locator('button:has-text("Merge")').click()
    await page.locator('.detail__actions button:has-text("Review merge")').click()
    await page.locator('.el-dialog:visible button:has-text("Confirm merge")').click()
    await page.waitForTimeout(900)
    const detail = await page.locator('main').innerText()
    expect(detail).toMatch(/resolved/i)
  })

  test('F3 new company -> contact -> compose -> approve -> sent ACCEPTED -> company CONTACTED', async ({ page }) => {
    await goto(page, '/crm/companies')
    await page.locator('button:has-text("Add Company")').click()
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Company Name") input')
      .fill('E2E Test Electronics GmbH')
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Website") input')
      .fill('https://e2etest.example')
    await selectOption(page, '.el-dialog:visible .el-form-item:has-text("Country") .el-select', 'Germany')
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Source / evidence") input')
      .fill('E2E test — created via the Companies page')
    await page.locator('.el-dialog:visible button:has-text("Create company")').click()
    await page.waitForTimeout(900)
    await page.locator('.dt tbody tr:has-text("E2E Test Electronics GmbH")').getByRole('button', { name: /view details/i }).click()
    await page.waitForURL('**/crm/companies/*')
    // Add a contact (the Contacts tab is lazy-loaded)
    await page.locator('.el-tabs__item:has-text("Contacts")').click()
    await page.locator('.crm-tab__bar button:has-text("Add Contact")').click()
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Full Name") input')
      .fill('E2E Contact Person')
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Email") input:not([role="combobox"])')
      .first()
      .fill('e2e.contact@example.com')
    await selectOption(page, '.el-dialog:visible .el-form-item:has-text("Source") .el-select', 'Manual entry')
    await page.locator('.el-dialog:visible button:has-text("Add")').click()
    await page.waitForTimeout(900)
    // Send email from the company page
    await page.locator('button:has-text("Send Email")').click()
    await page.locator('.el-dialog:visible:has-text("Compose email")').waitFor({ state: 'visible' })
    await page.locator('.contact-selector').click()
    await page
      .locator('.el-select-dropdown:visible .el-select-dropdown__item:visible')
      .filter({ hasText: 'e2e.contact@example.com' })
      .click()
    await page.locator('.cmp__field:has-text("Subject") input').fill('PCB prototype inquiry')
    await page.locator('.cmp__field:has-text("Body") textarea').fill('Dear team, we would like to request a prototype quote.')
    await page.locator('.cmp__approve .el-checkbox__input').click()
    await page.locator('.cmp__actions button').last().click()
    // The composer closes only after the send POST resolved — navigating earlier aborts the
    // in-flight request, so the job would never be created.
    await expect(page.locator('.el-dialog:visible:has-text("Compose email")')).toBeHidden({ timeout: 30_000 })
    // Sent list shows the email ACCEPTED (worker: QUEUED → SENDING → ACCEPTED, table polls while queued)
    // J18 起状态列按 SMTP 语义展示（ACCEPTED → "Accepted (SMTP)"），断言跟随界面文案。
    await goto(page, '/email/sent')
    await expect(page.getByRole('row').filter({ hasText: 'PCB prototype inquiry' })).toContainText(/Accepted \(SMTP\)/, { timeout: 30_000 })
    // Company lead status becomes CONTACTED
    await goto(page, '/crm/companies')
    await page
      .locator('.dt tbody tr:has-text("E2E Test Electronics GmbH")')
      .getByRole('button', { name: /view details/i })
      .click()
    await page.waitForURL('**/crm/companies/*')
    // Wait for the detail view to finish loading (the route swaps in before content renders)
    await page.locator('.el-tabs__item').first().waitFor({ state: 'visible', timeout: 15_000 })
    const detailText = await page.locator('main').innerText()
    // StatusTag renders the translated label ("Contacted"), not the raw enum
    expect(detailText).toMatch(/contacted/i)
  })

  test('F4 inbox sync -> reply matched -> followup paused -> mark handled -> resume', async ({ page }) => {
    await goto(page, '/email/inbox')
    await page.locator('button:has-text("Sync Inbox")').click()
    // Wait until the sync finishes (button re-enabled)
    await page.locator('button:has-text("Sync Inbox")').waitFor({ state: 'attached' })
    await page
      .locator('button:has-text("Sync Inbox"):not([disabled])')
      .waitFor({ state: 'visible', timeout: 30_000 })
    // Open a matched REPLY row (skip unmatched rows — they cannot be marked handled)
    let matchedRow = -1
    for (let i = 0; i < 10 && matchedRow < 0; i++) {
      const row = page.locator('.mail__row').nth(i)
      if (!(await row.count())) break
      await row.click()
      await page.waitForTimeout(2200)
      if ((await page.locator('.panel__links').count()) > 0) matchedRow = i
    }
    expect(matchedRow).toBeGreaterThanOrEqual(0)
    expect(await page.locator('.panel').innerText()).toMatch(/Sample|Company/i)
    // Followup: pause several tasks (some companies carry blockers — resume the first resumable one)
    await goto(page, '/followup/today')
    const todayRows = await page.locator('.dt tbody tr').count()
    for (let i = 0; i < Math.min(8, todayRows); i++) {
      const row = page.locator('.dt tbody tr').nth(i)
      await row.locator('button:has-text("Pause")').click()
      await page.locator('.el-dialog:visible textarea').fill('E2E pause — waiting for the customer reply')
      await page.locator('.el-dialog:visible button:has-text("Confirm")').click()
      await page.waitForTimeout(500)
    }
    expect(await page.locator('main').innerText()).toMatch(/PAUSED/i)
    // Paused tasks live behind the "Paused" stat card
    await page.locator('.stat:has-text("Paused")').first().click()
    await page.waitForTimeout(800)
    let resumed = false
    for (let i = 0; i < 15 && !resumed; i++) {
      const row = page.locator('.dt tbody tr:has-text("PAUSED")').nth(i)
      if (!(await row.count())) break
      await row.locator('button:has-text("Resume")').click()
      await page.waitForTimeout(700)
      const toast = await lastToast(page).catch(() => '')
      if (/resumed/i.test(toast)) resumed = true
    }
    expect(resumed).toBe(true)
    // Back in inbox: mark the matched reply handled
    await goto(page, '/email/inbox')
    await page.locator('.mail__row').nth(matchedRow).click()
    await page.waitForTimeout(2200)
    await page.locator('.panel button:has-text("Mark handled")').first().click()
    await page.locator('.el-dialog:visible textarea').fill('Replied by phone, follow-up done')
    await page.locator('.el-dialog:visible button:has-text("Mark handled")').click()
    await page.waitForTimeout(800)
    expect(await page.locator('main').innerText()).toMatch(/Handled/i)
  })

  test('F5 unsubscribe confirmed -> suppression list -> new email to that contact is blocked', async ({ page }) => {
    await goto(page, '/email/inbox')
    // Find a matched REPLY row (its sender is a real contact of a company)
    let matchedRow = -1
    let contactEmail = ''
    let companyName = ''
    for (let i = 0; i < 12 && matchedRow < 0; i++) {
      const row = page.locator('.mail__row').nth(i)
      if (!(await row.count())) break
      await row.click()
      await page.waitForTimeout(2200)
      if ((await page.locator('.panel__links').count()) > 0) {
        const panelText = await page.locator('.panel__links').innerText()
        if (/REPLY/i.test(await page.locator('.panel__head').innerText())) {
          const email = panelText.match(/[\w.+-]+@[\w.-]+/)?.[0] ?? ''
          if (email) {
            matchedRow = i
            contactEmail = email
            companyName = await page.locator('.panel__links .link').innerText()
          }
        }
      }
    }
    expect(matchedRow).toBeGreaterThanOrEqual(0)
    expect(contactEmail).toMatch(/@/)
    expect(companyName.trim()).not.toBe('')
    // Capture the company detail URL from the panel's company link
    await page.locator('.panel__links .link').first().click()
    await page.waitForTimeout(1200)
    const companyUrl = page.url()
    expect(companyUrl).toMatch(/\/crm\/companies\/\d+/)
    await goto(page, '/email/inbox')
    await page.locator('.mail__row').nth(matchedRow).click()
    await page.waitForTimeout(2200)
    await page.locator('.panel button:has-text("Unsubscribe…")').click()
    await page.locator('.el-dialog:visible button:has-text("Confirm unsubscribe")').click()
    await page.waitForTimeout(1000)
    const toast = await lastToast(page)
    expect(toast).toMatch(/unsubscri/i)
    // The address is on the suppression list
    await goto(page, '/email/suppressions')
    expect(await page.locator('main').innerText()).toContain(contactEmail)
    // Composing from that company: the contact is blocked
    await goto(page, companyUrl)
    await page.locator('button:has-text("Send Email")').click()
    await page.locator('.el-dialog:visible:has-text("Compose email")').waitFor({ state: 'visible' })
    await page.locator('.contact-selector').click()
    await page.waitForTimeout(800)
    const item = page
      .locator('.el-select-dropdown:visible .el-select-dropdown__item:visible')
      .filter({ hasText: contactEmail })
      .first()
    await item.waitFor({ state: 'visible', timeout: 10_000 })
    const disabled = await item.getAttribute('class').then((c) => /is-disabled/.test(c ?? ''))
    const title = await item.getAttribute('title').catch(() => '')
    expect(disabled || /blocked|not contactable/i.test(title)).toBe(true)
  })

  test('F6 campaign wizard -> create -> pause -> resume -> completes', async ({ page }) => {
    await goto(page, '/email/campaigns')
    const stats = await page.locator('.stats').innerText()
    expect(stats).toMatch(/Total Campaigns\s*4/i)
    await page.locator('button:has-text("Create Campaign")').click()
    await page.locator('.wizard__steps').waitFor({ state: 'visible' })
    // Step 1: pick the first target company
    await page.locator('.wizard__body .el-table__body .el-checkbox').first().click()
    await page.locator('.el-dialog:visible .el-dialog__footer button:has-text("Next")').click()
    // Step 2: sending account (the select sits inside .wizard__account)
    await selectOption(page, '.wizard__select', /sales@/i)
    await page.locator('.el-dialog:visible .el-dialog__footer button:has-text("Next")').click()
    // Step 3: template select then Next
    await selectOption(page, '.step__select', 'Quotation cover email')
    await page.locator('.el-dialog:visible .el-dialog__footer button:has-text("Next")').click()
    // Step 4: name the campaign, tick the approval checkbox, then approve & start
    await page.locator('#wizard-name').fill('E2E Campaign')
    const start = new Date(Date.now() + 60 * 60 * 1000)
    const localStart = await page.evaluate((timestamp) => {
      const date = new Date(timestamp)
      return `${date.toLocaleDateString('sv-SE')} ${date.toLocaleTimeString('en-GB')}`
    }, start.getTime())
    await page.locator('.el-dialog:visible .el-radio:has(input[value="at"])').click()
    const schedule = page.locator('.el-dialog:visible .el-date-editor input')
    await schedule.fill(localStart)
    await schedule.press('Enter')
    await page
      .locator('.el-dialog:visible .el-checkbox:has-text("I reviewed the template")')
      .click()
    await page.locator('.el-dialog .el-dialog__footer button:has-text("Approve & start")').click()
    const campaignRow = page.locator('.dt tbody tr', { hasText: /e2e campaign/i })
    await expect(campaignRow).toContainText(/scheduled/i)
    await campaignRow.getByRole('button', { name: /pause/i }).click()
    await confirmElMessageBox(page)
    await expect(campaignRow).toContainText(/paused/i)
    await campaignRow.getByRole('button', { name: /resume/i }).click()
    await confirmElMessageBox(page)
    await expect(campaignRow).toContainText(/running/i)
    // Jump past the scheduled start: the worker then drains the single target. The list has no
    // polling, so reload to read the campaign status the worker persisted.
    await page.clock.setFixedTime(new Date(start.getTime() + 60_000))
    await page.waitForTimeout(3000)
    await page.reload()
    await expect(page.locator('.dt tbody tr', { hasText: /e2e campaign/i })).toContainText(/completed/i, { timeout: 20_000 })
  })

  test('F7 followup email -> SMTP acceptance -> automatic completion and next task', async ({ page }) => {
    const companyName = '[DEMO] Follow-up E2E'
    const subject = 'Follow-up E2E subject'
    const companyId = await page.evaluate(async (companyName) => {
      const companiesPath = '/src/api/modules/companies.ts'
      const contactsPath = '/src/api/modules/contacts.ts'
      const { companiesApi }: typeof import('../../src/api/modules/companies') = await import(companiesPath)
      const { contactsApi }: typeof import('../../src/api/modules/contacts') = await import(contactsPath)
      const company = await companiesApi.create({
        companyName,
        website: 'https://followup-e2e.example',
        countryCode: 'DE',
        sourceNote: 'T20 demo fixture'
      })
      await contactsApi.create({
        companyId: company.id,
        fullName: '[DEMO] Follow-up Contact',
        email: 'contact@followup-e2e.example',
        source: 'MANUAL',
        emailStatus: 'VALID'
      })
      return company.id
    }, companyName)

    await goto(page, '/followup/today')
    await page.getByRole('button', { name: /new follow-up task/i }).click()
    const taskDialog = page.getByRole('dialog', { name: /new follow-up task/i })
    await taskDialog.locator('.company-selector input').fill(companyName)
    await page.getByRole('option', { name: /Follow-up E2E/ }).click()
    await taskDialog.locator('.el-form-item').filter({ hasText: /^Plan step/ }).locator('.el-select').click()
    await page.getByRole('option', { name: /Day 0/ }).click()
    await taskDialog.locator('.contact-selector').click()
    await page.getByRole('option', { name: /follow-up contact/i }).click()
    const today = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'))
    const due = taskDialog.locator('.el-date-editor input')
    await due.fill(today)
    await due.press('Enter')
    await taskDialog.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(taskDialog).toBeHidden()

    const row = page.locator('.dt tbody tr').filter({ hasText: companyName })
    await row.getByRole('button', { name: /send/i }).click()
    const composer = page.getByRole('dialog', { name: /compose email/i })
    await composer.locator('.cmp__field:has-text("Subject") input').fill(subject)
    await composer.locator('.cmp__field:has-text("Body") textarea').fill('Follow-up after our PCB discussion.')
    await composer.locator('.cmp__approve .el-checkbox__input').click()
    await composer.locator('.cmp__actions button').last().click()
    await expect(composer).toBeHidden()

    await goto(page, '/email/sent')
    const sentRow = page.getByRole('row').filter({ hasText: subject })
    // J18 起界面按 SMTP 语义展示接受态（ACCEPTED → "Accepted (SMTP)"）
    await expect(sentRow).toContainText(/Accepted \(SMTP\)/, { timeout: 20_000 })

    await goto(page, `/crm/companies/${companyId}?tab=follow-up`)
    await expect(page.getByRole('row').filter({ hasText: 'Day 0 · first outreach' })).toContainText(/completed/i)
    await expect(page.getByRole('row').filter({ hasText: 'Day 3 · short follow-up' })).toContainText('[DEMO] Follow-up Contact')
  })

  test('F8 AI scoring -> apply grade confirmed -> company history records it', async ({ page }) => {
    await goto(page, '/ai/lead-scoring')
    // canApply requires the suggested grade to differ from the current grade —
    // try the first companies until one offers an applicable grade
    let companyId = 0
    let applied = false
    let companyName = ''
    for (let i = 0; i < 15 && !applied; i++) {
      await page.locator('.company-selector').click()
      await page.locator('.company-selector input').fill('Sample')
      const option = page
        .locator('.el-select-dropdown:visible .el-select-dropdown__item:visible')
        .nth(i)
      await option.waitFor({ state: 'visible', timeout: 10_000 })
      companyName = (await option.innerText()).trim()
      await option.click()
      await page.waitForTimeout(1800)
      const applyBtn = page.locator('button:has-text("Apply grade")')
      if ((await applyBtn.count()) > 0) {
        applied = true
        await applyBtn.click()
        await confirmDialog(page)
        await page.waitForTimeout(1200)
        const toast = await lastToast(page)
        expect(toast).toMatch(/grade/i)
      }
    }
    expect(applied).toBe(true)
    expect(companyName).not.toBe('')
    // Company history records the CRM edit — find the company on the list via its filter
    const baseName = companyName
      .split(' · ')[0]
      .split('\n')[0]
      .split(' (')[0]
      .trim()
    await goto(page, '/crm/companies')
    await page.locator('.filter input').first().fill(baseName)
    await page.locator('.filter button[type="submit"]').click()
    await page.waitForTimeout(900)
    await page
      .locator('.dt tbody tr', { hasText: baseName })
      .getByRole('button', { name: /view details/i })
      .click()
    await page.waitForURL('**/crm/companies/*')
    await page.locator('.el-tabs__item:has-text("Activity Timeline")').click()
    await page.waitForTimeout(600)
    expect(await page.locator('main').innerText()).toMatch(/CRM_EDIT|Grade/i)
  })

  test('F9 RFQ email -> RFQ prefill -> quotation -> send -> accept -> opportunity WON', async ({ page }) => {
    await goto(page, '/email/inbox')
    // Open a matched RFQ-type row (Create RFQ needs a company match)
    let matchedRow = -1
    for (let i = 0; i < 6 && matchedRow < 0; i++) {
      const row = page.locator('.mail__row').nth(i)
      if (!(await row.count())) break
      await row.click()
      await page.waitForTimeout(2200)
      if ((await page.locator('.panel__links').count()) > 0) matchedRow = i
    }
    expect(matchedRow).toBeGreaterThanOrEqual(0)
    await page.locator('.mail__row').nth(matchedRow).click()
    await page.waitForTimeout(2200)
    await page.locator('.panel button:has-text("Create RFQ")').click()
    await page.waitForURL('**/sales/rfq**')
    // RFQ form is prefilled from the email (async); create it — the detail drawer opens on the new RFQ
    await page.locator('.el-dialog:visible').waitFor({ state: 'visible' })
    await page.locator('.el-dialog:visible .el-alert').waitFor({ state: 'visible', timeout: 15_000 })
    await page.locator('.el-dialog:visible label.fld:has-text("Quantity") input').fill('1000')
    // Mock mode intercepts at the axios adapter — no real network response events; success
    // is proven by the dialog closing. The new RFQ sorts to the top of the list.
    await page
      .locator('.el-dialog:visible button:has-text("Create RFQ"), .el-dialog:visible button:has-text("Save")')
      .click()
    await page.locator('.el-dialog:visible').waitFor({ state: 'hidden', timeout: 15_000 })
    await page.locator('.rfqv__mono').first().click()
    await page.locator('.el-drawer:visible').waitFor({ state: 'visible', timeout: 15_000 })
    // Quotation from the RFQ detail drawer footer
    await page.locator('.el-drawer:visible button:has-text("Create quotation")').click()
    await page.locator('.el-dialog:visible').waitFor({ state: 'visible' })
    await page.locator('.el-dialog:visible label.fld:has-text("Product") input').fill('PCB prototype')
    await page.locator('.el-dialog:visible label.fld:has-text("Quantity") input').fill('1000')
    await page.locator('.el-dialog:visible label.fld:has-text("Unit price") input').fill('1.5')
    await selectOption(page, '.el-dialog:visible label.fld:has-text("Currency") .el-select', 'EUR')
    // validUntil is prefilled (30-day default) — no need to touch the date picker
    await page.locator('.el-dialog:visible button:has-text("Create draft")').click()
    await page.locator('.el-dialog:visible').waitFor({ state: 'hidden', timeout: 15_000 })
    // onQuoteSaved emits open-quotation -> the app navigates to /sales/quotation and opens
    // the quotation drawer (QuotationView strips the ?id= query after opening the drawer)
    await page
      .locator('.el-drawer:visible button:has-text("Send by email")')
      .waitFor({ state: 'visible', timeout: 15_000 })
    // Ensure the customer company has a contact to send to (seed data: some companies have none).
    // Read the customer from the drawer's company link (the drawer is open and stable now).
    const customerHref = await page
      .locator('.el-drawer:visible a[href*="/crm/companies/"]')
      .first()
      .getAttribute('href')
    expect(customerHref).toMatch(/\/crm\/companies\/\d+$/)
    const companyId = /\/crm\/companies\/(\d+)$/.exec(customerHref!)![1]
    await goto(page, `/crm/companies/${companyId}`)
    await page.locator('.el-tabs__item:has-text("Contacts")').click()
    await page.waitForTimeout(600)
    await page.locator('.crm-tab__bar button:has-text("Add Contact")').click()
    await page.locator('.el-dialog:visible').waitFor({ state: 'visible' })
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Full Name") input')
      .fill('E2E RFQ Contact')
    await page
      .locator('.el-dialog:visible .el-form-item:has-text("Email") input:not([role="combobox"])')
      .first()
      .fill('e2e.rfq@example.com')
    await selectOption(page, '.el-dialog:visible .el-form-item:has-text("Source") .el-select', 'Manual entry')
    await page.locator('.el-dialog:visible button:has-text("Add")').click()
    await page.locator('.el-dialog:visible').waitFor({ state: 'hidden', timeout: 15_000 })
    // Back on the quotation page: reopen the new quotation's drawer (it sorts to the top)
    await goto(page, '/sales/quotation')
    await page.locator('.qt__mono').first().click()
    await page
      .locator('.el-drawer:visible button:has-text("Send by email")')
      .waitFor({ state: 'visible', timeout: 15_000 })
    await page.locator('.el-drawer:visible button:has-text("Send by email")').click()
    await page.locator('.el-dialog:visible:has-text("Compose email")').waitFor({ state: 'visible' })
    // Pick the recipient contact and fill the body (the pre-send checks require both)
    await page.locator('.el-dialog:visible .contact-selector').click()
    await page
      .locator('.el-select-dropdown:visible .el-select-dropdown__item:visible')
      .filter({ hasText: 'e2e.rfq@example.com' })
      .click()
    await page.locator('.cmp__field:has-text("Subject") input').fill('PCB prototype quotation')
    await page.locator('.cmp__field:has-text("Body") textarea').fill('Please find our quotation attached.')
    await page.locator('.cmp__approve .el-checkbox__input').click()
    await page.locator('.cmp__actions button').last().click()
    await page.waitForTimeout(1500)
    // The quotation moved to SENT; mark accepted
    await page
      .locator('.el-drawer:visible button:has-text("Mark accepted")')
      .waitFor({ state: 'visible', timeout: 15_000 })
    await page.locator('.el-drawer:visible button:has-text("Mark accepted")').click()
    await page.locator('.el-dialog:visible button:has-text("Confirm")').click()
    await page.waitForTimeout(900)
    expect(await page.locator('main').innerText()).toMatch(/WON|Accepted/i)
  })

  test('F10 settings switch AI off -> AI page shows notice -> restore', async ({ page }) => {
    await goto(page, '/settings/ai')
    await selectOption(page, '.el-form .el-select', 'Off — AI features disabled')
    await page.locator('.el-form button:has-text("Save")').click()
    await confirmDialog(page)
    await page.waitForTimeout(600)
    await goto(page, '/ai/company-analysis')
    const aiText = await page.locator('main').innerText()
    expect(aiText).toMatch(/not configured|not enabled/i)
    expect(await page.locator('a[href*="/settings/ai"]').count()).toBeGreaterThan(0)
    // Restore AI
    await goto(page, '/settings/ai')
    await selectOption(page, '.el-form .el-select', 'Demo fixture')
    await page.locator('.el-form button:has-text("Save")').click()
    await page.waitForTimeout(800)
    await goto(page, '/ai/company-analysis')
    expect(await page.locator('main').innerText()).toMatch(/DEMO_FIXTURE/i)
  })
})
