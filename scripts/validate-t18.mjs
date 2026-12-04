/**
 * T18 Browser Validation Script (Playwright, Chromium)
 * Settings: SMTP / IMAP - AI Configuration - API Keys - Follow-up Settings - Backup
 *
 * Checks the task's completion criteria in a real browser:
 *  - no plaintext key typed into any settings form appears in a response body or in the page;
 *  - the human-approval switch cannot be switched off in the UI (disabled + explanation);
 *  - "auto-create next task" can be turned off and the value round-trips;
 *  - the five pages render, share the settings nav, guard unsaved changes and block tests while dirty;
 *  - console errors, Vue warnings, horizontal scroll at 1440/1024/390, a11y names, bare i18n keys;
 *  - dev banner: fail-all -> Error state with Retry; empty dataset -> Empty state.
 *
 * Usage: node scripts/validate-t18.mjs [BASE_URL]
 */
import { chromium } from '@playwright/test'
import { mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const BASE_URL = process.argv[2] ?? 'http://127.0.0.1:5199'
const SCREENSHOTS_DIR = join(__dirname, '..', 'docs', 'screenshots')
mkdirSync(SCREENSHOTS_DIR, { recursive: true })

const WIDTHS = [1440, 1024, 390]
const PAGES = [
  ['/settings/mail', 'smtp'],
  ['/settings/ai', 'ai'],
  ['/settings/api-keys', 'apikeys'],
  ['/settings/followup', 'followup'],
  ['/settings/backup', 'backup']
]
const TEST_KEY = 'sk-t18-plaintext-9f3a7c1e5b2d'
const DASH = '\u2014'
const DOTS = '\u2022\u2022\u2022\u2022'
const results = []

function log(msg) {
  console.log(`[validate-t18] ${msg}`)
}
function ok(msg) {
  log(`OK   ${msg}`)
  results.push({ ok: true, msg })
}
function fail(msg) {
  log(`FAIL ${msg}`)
  results.push({ ok: false, msg })
}
function attachConsole(page) {
  const issues = { errors: [], warnings: [], bodies: [] }
  page.on('console', (msg) => {
    const type = msg.type()
    const text = msg.text()
    if (type === 'error' && !text.includes('favicon') && !text.includes('net::ERR') && !text.includes('Failed to load resource')) {
      issues.errors.push(text.substring(0, 200))
    }
    if (type === 'warning' && text.includes('[Vue warn]')) issues.warnings.push(text.substring(0, 200))
  })
  page.on('pageerror', (err) => issues.errors.push(String(err).substring(0, 200)))
  page.on('response', async (res) => {
    const url = res.url()
    if (!url.includes('/api/')) return
    try {
      issues.bodies.push({ url, body: await res.text() })
    } catch {
      /* body unavailable */
    }
  })
  return issues
}
async function login(page, locale = 'en-US') {
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' })
  await page.evaluate((l) => localStorage.setItem('pcb.language', l), locale)
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' })
  await page.fill('input[type="email"]', 'owner@demo.example')
  await page.fill('input[type="password"]', '12345678')
  await page.click('button[type="submit"]')
  await page.waitForURL('**/dashboard', { timeout: 15000 })
  await page.waitForTimeout(800)
}
async function goto(page, path) {
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1000)
}
async function checkScroll(page, label) {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
  if (sw <= cw) ok(`${label}: no horizontal scroll (${sw}<=${cw})`)
  else fail(`${label}: horizontal scroll (${sw}>${cw})`)
}
async function checkConsole(page, label) {
  const issues = page.__issues
  if (!issues.errors.length) ok(`${label}: 0 console errors`)
  else fail(`${label}: ${issues.errors.length} console error(s): ${issues.errors[0]}`)
  if (!issues.warnings.length) ok(`${label}: 0 Vue warnings`)
  else fail(`${label}: ${issues.warnings.length} Vue warning(s): ${issues.warnings[0]}`)
}
async function checkBareKeys(page, label) {
  const text = await page.evaluate(() => document.body.innerText)
  const bare = [...new Set(text.match(/\b(settings|common|email|leadgen|followup|ai|sales|analytics|datacenter|crm|menu|el|undefined)\.[a-z][a-zA-Z.]+/g) || [])]
  if (!bare.length) ok(`${label}: no bare i18n keys`)
  else fail(`${label}: bare keys ${bare.join(', ')}`)
}
async function checkA11y(page, label) {
  const bad = await page.evaluate(() => {
    const named = (el) => {
      const direct = [el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('placeholder')].filter(Boolean)
      const labelled = el.labels ? Array.from(el.labels).map((l) => l.textContent || '') : []
      const owner = el.closest('.el-select, .el-input, [aria-label]')
      const inherited = owner && owner !== el ? owner.getAttribute('aria-label') : null
      const text = el.textContent?.trim()
      return [...direct, ...labelled, inherited, text].some((v) => v && v.trim())
    }
    return Array.from(document.querySelectorAll('button, a[href], [role="link"], [role="tab"], [role="checkbox"], input, select'))
      .filter((el) => {
        if (el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"]')) return false
        if (el.closest('.el-pagination')) return false
        const style = getComputedStyle(el)
        if (style.display === 'none' || style.visibility === 'hidden') return false
        return !named(el)
      })
      .map((el) => `${el.tagName}.${(el.className || '').toString().substring(0, 30)}`)
  })
  if (!bad.length) ok(`${label}: every interactive element has an accessible name`)
  else fail(`${label}: ${bad.length} unnamed element(s): ${bad.slice(0, 3).join(' | ')}`)
}

async function main() {
  log(`Starting T18 settings browser validation against ${BASE_URL}...`)
  const browser = await chromium.launch({ headless: true })
  try {
    // 1. widths / console / horizontal scroll / a11y
    for (const width of WIDTHS) {
      log(`--- width ${width}px ---`)
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'en-US' })
      const page = await ctx.newPage()
      page.__issues = attachConsole(page)
      await login(page)
      for (const [path, name] of PAGES) {
        await goto(page, path)
        await checkScroll(page, `${width}px ${name}`)
        if (width === 1440) await checkA11y(page, name)
        await page.screenshot({ path: join(SCREENSHOTS_DIR, `T18_${name}_${width}.png`), fullPage: true })
      }
      await checkConsole(page, `${width}px T18 pages`)
      await ctx.close()
    }

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', acceptDownloads: true })
    const page = await ctx.newPage()
    page.__issues = attachConsole(page)
    await login(page)

    // 2. Shared settings nav on every page
    log('--- settings nav ---')
    for (const [path, name] of PAGES) {
      await goto(page, path)
      const links = await page.locator('.settings-nav a').count()
      const current = await page.locator('.settings-nav a[aria-current="page"]').count()
      if (links === 5 && current === 1) ok(`nav ${name}: 5 sections, current marked`)
      else fail(`nav ${name}: ${links} link(s), ${current} current`)
    }

    // 3. SMTP / IMAP
    log('--- SMTP / IMAP ---')
    await goto(page, '/settings/mail')
    let text = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    if (/Mail server settings per sending account/.test(text)) ok('SMTP: header + subtitle')
    else fail(`SMTP: header = "${text.slice(0, 120)}"`)
    if (/never shown again|last 4 characters/i.test(text)) ok('SMTP: password write-only notice')
    else fail('SMTP: write-only notice missing')
    if (/Not assumed to equal the SMTP user/.test(text)) ok('SMTP: IMAP user hint (TBD-20)')
    else fail('SMTP: IMAP user hint missing')
    const statusTags = await page.locator('.pcb-tag').count()
    if (statusTags >= 2) ok(`SMTP: SMTP + IMAP status tags (${statusTags})`)
    else fail(`SMTP: only ${statusTags} status tag(s)`)

    // Test is blocked while the form is dirty.
    const hostInput = page.locator('.el-form-item:has-text("SMTP Host") input').first()
    await hostInput.fill('smtp.changed.example')
    await page.waitForTimeout(300)
    const dirtyShown = await page.locator('.dirty').count()
    if (dirtyShown) ok('SMTP: "Unsaved changes" shown while dirty')
    else fail('SMTP: no unsaved indicator')
    await page.locator('button:has-text("Test SMTP")').first().click()
    await page.waitForTimeout(700)
    const toast = await page.locator('.el-message').innerText().catch(() => '')
    if (/Save the changes first/.test(toast)) ok('SMTP: test blocked while dirty')
    else fail(`SMTP: test toast = "${toast.slice(0, 120)}"`)
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T18_smtp_dirty.png'), fullPage: true })

    // Reload to discard, then run the SMTP test on the saved configuration.
    await goto(page, '/settings/mail')
    await page.locator('button:has-text("Test SMTP")').first().click()
    await page.waitForTimeout(1600)
    text = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    const smtpTag = await page.locator('.pcb-tag').first().innerText()
    if (/Connected|TLS error|Auth failed/i.test(smtpTag) && /SMTP: /i.test(text)) {
      ok(`SMTP: SMTP test result shown (${smtpTag.trim()})`)
    } else fail(`SMTP: no SMTP test result (tag="${smtpTag}", "${text.slice(0, 200)}")`)

    // 4. AI Configuration - write-only key + SSRF
    log('--- AI Configuration ---')
    await goto(page, '/settings/ai')
    text = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    if (/Provider used by the AI Assistant/.test(text)) ok('AI: header + subtitle')
    else fail(`AI: header = "${text.slice(0, 120)}"`)
    if (/Data shared with the provider/.test(text) && /Human approval before queueing cannot be switched off/.test(text)) {
      ok('AI: data-sharing + always-on cards')
    } else fail('AI: side cards missing')

    // Switch to an external provider, then try an https-but-private host.
    await page.locator('.el-form-item:has-text("Provider") .el-select').first().click()
    await page.waitForTimeout(300)
    await page.locator('.el-select-dropdown__item:visible:has-text("OpenAI-compatible API")').first().click()
    await page.waitForTimeout(400)
    await page.locator('.el-form-item:has-text("API Base URL") input').first().fill('https://127.0.0.1/v1')
    await page.locator('.el-form-item:has-text("Model") input').first().fill('gpt-demo')
    await page.locator('.el-form-item:has-text("API Key") input').first().fill(TEST_KEY)
    await page.locator('button:has-text("Save")').first().click()
    await page.waitForTimeout(900)
    text = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    if (/not accepted \(SSRF protection\)/i.test(text)) ok('AI: SSRF guard rejects a private host')
    else fail(`AI: SSRF error missing ("${text.slice(0, 200)}")`)
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T18_ai_ssrf.png'), fullPage: true })

    // Now a public https base URL: the key must never come back.
    await page.locator('.el-form-item:has-text("API Base URL") input').first().fill('https://api.example.com/v1')
    await page.locator('button:has-text("Save")').first().click()
    await page.waitForTimeout(1400)
    const hint = await page.locator('.el-form-item:has-text("API Key") input').first().getAttribute('placeholder')
    if (hint && hint.includes(DOTS)) ok(`AI: key stored write-only, hint shown ("${hint.trim()}")`)
    else fail(`AI: key hint placeholder = "${hint}"`)
    const bodies = page.__issues.bodies.map((b) => b.body).join('\n')
    if (!bodies.includes(TEST_KEY)) ok('AI: typed key absent from every API response body')
    else fail('AI: typed key leaked in an API response body')
    const html = await page.content()
    if (!html.includes(TEST_KEY)) ok('AI: typed key absent from the rendered page')
    else fail('AI: typed key visible in the DOM')

    // Switching AI off asks for confirmation first.
    await page.locator('.el-form-item:has-text("Provider") .el-select').first().click()
    await page.waitForTimeout(300)
    await page.locator('.el-select-dropdown__item:visible').filter({ hasText: /^Off/ }).first().click()
    await page.locator('button:has-text("Save")').first().click()
    await page.waitForTimeout(900)
    const confirmText = (await page.locator('.confirm-dialog').innerText().catch(() => '')).replace(/\s+/g, ' ')
    if (/Switch AI off/.test(confirmText)) ok('AI: switching off asks for confirmation')
    else fail(`AI: switch-off confirm = "${confirmText.slice(0, 120)}"`)
    await page.locator('.confirm-dialog button:has-text("Switch off")').first().click()
    await page.waitForTimeout(1400)
    text = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    if (/AI is switched off|Off . AI features disabled/.test(text)) ok('AI: provider switched off')
    else fail('AI: provider did not switch off')
    // Restore the demo fixture so the rest of the app keeps working.
    await page.locator('.el-form-item:has-text("Provider") .el-select').first().click()
    await page.waitForTimeout(300)
    await page.locator('.el-select-dropdown__item:visible:has-text("Demo fixture")').first().click()
    await page.locator('button:has-text("Save")').first().click()
    await page.waitForTimeout(1400)

    // 5. API Keys
    log('--- API Keys ---')
    await goto(page, '/settings/api-keys')
    text = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    let groupsOk = true
    for (const group of ['Google Search Provider', 'Customs Data Provider', 'LinkedIn Authorized Integration', 'Other B2B Providers']) {
      if (!text.includes(group)) {
        groupsOk = false
        fail(`API Keys: group "${group}" missing`)
      }
    }
    if (groupsOk) ok('API Keys: 4 provider groups')
    if (/never use keys meant to bypass logins/.test(text)) ok('API Keys: compliance warning shown')
    else fail('API Keys: compliance warning missing')
    if (/Not set/.test(text)) ok('API Keys: unconfigured key shown as "Not set"')
    else fail('API Keys: "Not set" missing')
    const disabledTest = await page.locator('button:has-text("Test"):disabled').count()
    if (disabledTest >= 1) ok(`API Keys: Test disabled for NOT_CONFIGURED (${disabledTest})`)
    else fail('API Keys: no disabled Test button')
    const licenseBasis = await page.locator('dl.kv dt:has-text("License basis")').count()
    if (licenseBasis >= 4) ok(`API Keys: license basis shown per provider (${licenseBasis})`)
    else fail(`API Keys: ${licenseBasis} license rows`)

    // Configure an unconfigured provider; the key must never come back.
    await page.locator('.row:has-text("Customs Data") button:has-text("Configure")').first().click()
    await page.waitForTimeout(700)
    await page.locator('.el-dialog .el-form-item:has-text("Provider / vendor") input').first().fill('CustomsAPI GmbH')
    await page.locator('.el-dialog .el-form-item:has-text("License basis") input').first().fill('Commercial licence 2026-04')
    await page.locator('.el-dialog .el-form-item:has-text("API key") input').first().fill(TEST_KEY)
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T18_apikeys_dialog.png') })
    await page.locator('.el-dialog button:has-text("Save")').first().click()
    await page.waitForTimeout(1800)
    text = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    if (text.includes(DOTS)) ok('API Keys: saved key shown as a hint only')
    else fail(`API Keys: hint missing ("${text.slice(0, 200)}")`)
    const bodies2 = page.__issues.bodies.map((b) => b.body).join('\n')
    if (!bodies2.includes(TEST_KEY)) ok('API Keys: typed key absent from every API response body')
    else fail('API Keys: typed key leaked in an API response body')
    const html2 = await page.content()
    if (!html2.includes(TEST_KEY)) ok('API Keys: typed key absent from the rendered page')
    else fail('API Keys: typed key visible in the DOM')

    // 6. Follow-up Settings - approval locked, auto-create switchable
    log('--- Follow-up Settings ---')
    await goto(page, '/settings/followup')
    text = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    if (/Defaults for follow-up scheduling and sending/.test(text)) ok('Follow-up: header + subtitle')
    else fail(`Follow-up: header = "${text.slice(0, 120)}"`)
    const lockedBoxes = page.locator('.locked .el-checkbox.is-disabled')
    const lockedCount = await lockedBoxes.count()
    if (lockedCount === 2) ok('Follow-up: both approval switches disabled')
    else fail(`Follow-up: ${lockedCount} disabled approval checkbox(es)`)
    const lockedTitles = await page.locator('.locked .el-checkbox[title]').evaluateAll((els) => els.map((e) => e.getAttribute('title') || ''))
    if (lockedTitles.length === 2 && lockedTitles.every((v) => /cannot be switched off/.test(v))) {
      ok('Follow-up: locked switches carry the PRD 11 explanation')
    } else fail(`Follow-up: titles = ${JSON.stringify(lockedTitles)}`)
    // A disabled checkbox cannot be toggled by a click.
    const checkedBefore = await lockedBoxes.first().evaluate((el) => el.classList.contains('is-checked'))
    await lockedBoxes.first().click({ force: true })
    await page.waitForTimeout(300)
    const checkedAfter = await lockedBoxes.first().evaluate((el) => el.classList.contains('is-checked'))
    if (checkedBefore && checkedAfter) ok('Follow-up: clicking a locked switch does not change it')
    else fail('Follow-up: locked switch toggled on click')
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T18_followup_locked.png'), fullPage: true })

    // Turn "auto-create next task" off and back on; the value must round-trip.
    const autoCreate = page.locator('.el-checkbox:has-text("Auto-create the next follow-up task")').first()
    await autoCreate.click()
    await page.locator('button:has-text("Save")').first().click()
    await page.waitForTimeout(1600)
    await goto(page, '/settings/followup')
    const offState = await page
      .locator('.el-checkbox:has-text("Auto-create the next follow-up task")')
      .first()
      .evaluate((el) => el.classList.contains('is-checked'))
    if (!offState) ok('Follow-up: auto-create off persisted')
    else fail('Follow-up: auto-create did not persist as off')
    await page.locator('.el-checkbox:has-text("Auto-create the next follow-up task")').first().click()
    await page.locator('button:has-text("Save")').first().click()
    await page.waitForTimeout(1600)
    await goto(page, '/settings/followup')
    const onState = await page
      .locator('.el-checkbox:has-text("Auto-create the next follow-up task")')
      .first()
      .evaluate((el) => el.classList.contains('is-checked'))
    if (onState) ok('Follow-up: auto-create restored')
    else fail('Follow-up: auto-create did not restore')

    // Recent changes lists the saved audit entries.
    text = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    if (/Follow-up:/.test(text) || /General:/.test(text)) ok('Follow-up: recent changes timeline shows audit entries')
    else fail('Follow-up: no audit entries in the timeline')

    // 7. Backup
    log('--- Backup ---')
    await goto(page, '/settings/backup')
    text = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    if (/Database backups, data export and restore instructions/.test(text)) ok('Backup: header + subtitle')
    else fail(`Backup: header = "${text.slice(0, 120)}"`)
    if (/Simulated/.test(text) && /Encrypted object storage/.test(text)) ok('Backup: simulated tag + target')
    else fail('Backup: simulated tag / target missing')
    if (/Operations procedure . not a button/.test(text)) ok('Backup: restore section is instructions, not a button')
    else fail('Backup: restore tag missing')
    const stepCount = await page.locator('.steps li').count()
    if (stepCount === 6) ok('Backup: 6 restore steps')
    else fail(`Backup: ${stepCount} restore step(s)`)
    const rows = await page.locator('.tbl tbody tr').count()
    if (rows >= 9) ok(`Backup: history table with ${rows} rows`)
    else fail(`Backup: ${rows} history row(s)`)
    const failedRow = page.locator('.tbl tbody tr:has-text("Failed")').first()
    if (await failedRow.count()) {
      const failedText = (await failedRow.innerText()).replace(/\s+/g, ' ')
      if (/Disk quota exceeded/.test(failedText)) ok('Backup: failed record shows its error')
      else fail(`Backup: failed row = "${failedText}"`)
    } else fail('Backup: no failed record')

    // Start a simulated backup: the button disables while running and the record completes.
    await page.locator('button:has-text("Back up now")').first().click()
    const runningRowLocator = page.locator('.tbl tbody tr:has-text("Running")')
    await runningRowLocator.first().waitFor({ state: 'visible', timeout: 8000 }).catch(() => undefined)
    const runningBtn = await page.locator('button:has-text("Backup running")').count()
    if (runningBtn) ok('Backup: button disabled while a backup runs')
    else fail('Backup: no running state on the button')
    const runningRow = await runningRowLocator.count()
    if (runningRow >= 1) ok('Backup: new record shown as Running')
    else fail('Backup: no Running record')
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T18_backup_running.png'), fullPage: true })
    await page.waitForTimeout(4000)
    const runningAfter = await page.locator('.tbl tbody tr:has-text("Running")').count()
    const total = await page.locator('.tbl tbody tr').count()
    const completed = await page.locator('.tbl tbody tr:has-text("Completed")').count()
    if (!runningAfter && total >= 10 && completed >= 9) ok('Backup: polling flips the record to Completed')
    else fail(`Backup: ${runningAfter} still running, ${completed} completed of ${total}`)

    // Export selected datasets downloads a CSV.
    const download = page.waitForEvent('download', { timeout: 15000 })
    await page.locator('button:has-text("Export selected")').first().click()
    const file = await download
    const name = file.suggestedFilename()
    if (/^pcb-companies-\d{4}-\d{2}-\d{2}\.csv$/.test(name)) ok(`Backup: CSV export downloaded (${name})`)
    else fail(`Backup: download name = "${name}"`)

    // 8. zh-CN
    log('--- i18n ---')
    const zh = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' })
    const zp = await zh.newPage()
    zp.__issues = attachConsole(zp)
    await login(zp, 'zh-CN')
    for (const [path, name] of PAGES) {
      await goto(zp, path)
      await checkBareKeys(zp, `zh ${name}`)
      const zhText = (await zp.locator('.page').innerText()).replace(/\s+/g, ' ')
      if (/[\u4e00-\u9fa5]/.test(zhText)) ok(`zh ${name}: Chinese copy rendered`)
      else fail(`zh ${name}: no Chinese copy ("${zhText.slice(0, 80)}")`)
    }
    await checkConsole(zp, 'zh-CN T18 pages')
    await zh.close()

    // 9. Dev-banner states
    log('--- dev states ---')
    await goto(page, '/settings/backup')
    await page.locator('.dev-banner__btn').click({ force: true })
    await page.waitForTimeout(300)
    const failBtn = page.locator('.mockctl button:has-text("Fail all requests")').first()
    if (await failBtn.count()) {
      await failBtn.click({ force: true })
      await page.keyboard.press('Escape')
      await page.locator('.settings-nav a[href="/settings/ai"]').first().click()
      await page.waitForTimeout(600)
      await page.locator('.settings-nav a[href="/settings/backup"]').first().click()
      await page.waitForTimeout(1600)
      const errState = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
      if (/Retry|Couldn't load|error/i.test(errState)) ok('States: fail-all shows the Error state with Retry')
      else fail('States: fail-all did not show an error state')
      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T18_failall.png'), fullPage: true })

      await page.locator('.dev-banner__btn').click({ force: true })
      await page.waitForTimeout(300)
      const offBtn = page.locator('.mockctl button:has-text("Fail all requests")').first()
      if (await offBtn.count()) await offBtn.click({ force: true })
      const emptyBox = page.locator('.mockctl .el-checkbox:has-text("Empty dataset")').first()
      if (await emptyBox.count()) {
        await emptyBox.click({ force: true })
        await page.keyboard.press('Escape')
        await page.locator('.settings-nav a[href="/settings/ai"]').first().click()
        await page.waitForTimeout(600)
        await page.locator('.settings-nav a[href="/settings/backup"]').first().click()
        await page.waitForTimeout(1600)
        const emptyState = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
        if (/No data|Nothing to show|empty/i.test(emptyState)) ok('States: empty dataset shows the Empty state')
        else fail(`States: empty dataset text = "${emptyState.slice(0, 160)}"`)
        await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T18_empty.png'), fullPage: true })
        await page.locator('.dev-banner__btn').click({ force: true })
        await page.waitForTimeout(300)
        const offEmpty = page.locator('.mockctl .el-checkbox:has-text("Empty dataset")').first()
        if (await offEmpty.count()) await offEmpty.click({ force: true })
        await page.keyboard.press('Escape')
      }
    }
    await checkConsole(page, 'interaction run')
    await ctx.close()
  } finally {
    await browser.close()
  }
  const failed = results.filter((r) => !r.ok)
  log(`Done: ${results.length - failed.length} passed, ${failed.length} failed`)
  if (failed.length) process.exitCode = 1
}
main().catch((e) => {
  console.error(e)
  process.exit(1)
})
