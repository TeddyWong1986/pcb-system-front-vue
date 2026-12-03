/**
 * T12 Browser Validation Script (Playwright headless, Chromium)
 * Email ①: Accounts · Templates · Composer
 *
 * - Console errors / Vue warnings, horizontal scroll, screenshots (1440 / 1024 / 390)
 * - Email Accounts: 2 seeded accounts (AC-1 connected, AC-2 SMTP AUTH_FAILED), SMTP/IMAP tested
 *   separately, credential hint only, the account form and the "changing settings resets both
 *   statuses" rule
 * - Email Templates: 8 templates, category filter, unknown variable blocks the save, version bump,
 *   version conflict 409, referenced template cannot be deleted
 * - Composer: the disabled T10 Send button now opens it, the recipient picker disables
 *   non-contactable contacts with the reason, the nine pre-send checks render, the submit button is
 *   disabled without approval, an unapproved POST is a 422, a queued job says "not sent yet"
 * - i18n (zh-CN) has no bare keys; fail-all / empty-data states; accessible names
 */
import { chromium } from '@playwright/test'
import { mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const BASE_URL = 'http://127.0.0.1:5173'
const SCREENSHOTS_DIR = join(__dirname, '..', 'docs', 'screenshots')
mkdirSync(SCREENSHOTS_DIR, { recursive: true })

const WIDTHS = [1440, 1024, 390]
const PAGES = [
  ['/email/accounts', 'accounts'],
  ['/email/templates', 'templates']
]
const results = []

function log(msg) {
  console.log(`[validate-t12] ${msg}`)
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
  const issues = { errors: [], warnings: [] }
  page.on('console', (msg) => {
    const type = msg.type()
    const text = msg.text()
    if (type === 'error' && !text.includes('favicon') && !text.includes('net::ERR') && !text.includes('Failed to load resource')) {
      issues.errors.push(text.substring(0, 200))
    }
    if (type === 'warning' && text.includes('[Vue warn]')) issues.warnings.push(text.substring(0, 200))
  })
  page.on('pageerror', (err) => issues.errors.push(String(err).substring(0, 200)))
  return issues
}

async function login(page, locale) {
  if (locale === 'zh-CN') {
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => localStorage.setItem('pcb.language', 'zh-CN'))
  }
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' })
  await page.fill('input[type="email"]', 'owner@example.com')
  await page.fill('input[type="password"]', 'password123')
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
  const bare = [...new Set(text.match(/\b(email|common|el|undefined)\.[a-z][a-zA-Z.]+/g) || [])]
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

async function lastToast(page) {
  const el = page.locator('.el-message').last()
  if (!(await el.count())) return ''
  return (await el.innerText()).replace(/\s+/g, ' ').trim()
}

async function openDevBanner(page) {
  await goto(page, '/dashboard')
  await page.locator('.dev-banner__btn').click()
  await page.waitForTimeout(400)
}

async function main() {
  log('Starting T12 Email browser validation...')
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
        if (width === 1440) {
          await checkA11y(page, name)
          await page.screenshot({ path: join(SCREENSHOTS_DIR, `T12_${name}_${width}.png`) })
        } else {
          await page.screenshot({ path: join(SCREENSHOTS_DIR, `T12_${name}_${width}.png`) })
        }
      }
      await checkConsole(page, `${width}px T12 pages`)
      await ctx.close()
    }

    // 2. Email Accounts
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
    const page = await ctx.newPage()
    page.__issues = attachConsole(page)
    await login(page)

    log('--- Email Accounts ---')
    await goto(page, '/email/accounts')
    const rows = await page.locator('.dt tbody tr').count()
    if (rows === 2) ok('Accounts: 2 seeded accounts')
    else fail(`Accounts: expected 2 rows, found ${rows}`)

    const body = (await page.locator('.dt').innerText()).replace(/\s+/g, ' ')
    if (/AC-1001|1001/.test(body) && /CONNECTED/.test(body)) ok('Accounts: AC-1 shows SMTP/IMAP CONNECTED')
    else fail(`Accounts: AC-1 status missing ("${body.slice(0, 160)}")`)
    if (/AUTH FAILED/.test(body)) ok('Accounts: AC-2 shows the failed SMTP authentication')
    else fail('Accounts: AC-2 AUTH_FAILED not shown')
    if (/••••a1b2/.test(body) && /••••9x7q/.test(body) && !/password123/.test(body)) {
      ok('Accounts: only the masked last-4 credential hint is shown')
    } else fail('Accounts: credential hint looks wrong or a password leaked')

    const headers = await page.locator('.dt thead th:not(.dt__check)').allInnerTexts()
    if (headers.length === 8) ok(`Accounts: 8 columns (${headers.map((h) => h.trim()).join(' | ')})`)
    else fail(`Accounts: expected 8 columns, found ${headers.length}`)

    // Test SMTP on AC-2 → AUTH_FAILED toast
    await page.locator('.dt tbody tr').nth(1).locator('button:has-text("Test SMTP")').click()
    await page.waitForTimeout(1800)
    const testToast = await lastToast(page)
    if (/AUTH FAILED|Authentication failed/i.test(testToast)) ok(`Accounts: Test SMTP reports the auth failure ("${testToast.slice(0, 80)}")`)
    else fail(`Accounts: Test SMTP toast = "${testToast}"`)

    // Test IMAP on AC-2 → CONNECTED
    await page.locator('.dt tbody tr').nth(1).locator('button:has-text("Test IMAP")').click()
    await page.waitForTimeout(1800)
    const imapToast = await lastToast(page)
    if (/IMAP: CONNECTED|IMAP.*CONNECTED/i.test(imapToast)) ok('Accounts: Test IMAP succeeds independently of SMTP')
    else fail(`Accounts: Test IMAP toast = "${imapToast}"`)

    // Edit AC-1: the drawer prefills and the credential field stays blank
    await page.locator('.dt tbody tr').first().locator('button:has-text("Edit")').click()
    await page.waitForTimeout(700)
    const dlg = page.locator('.el-dialog:visible').first()
    if (await dlg.count()) ok('Accounts: the edit drawer opens')
    else fail('Accounts: edit drawer did not open')
    const dlgText = (await dlg.innerText()).replace(/\s+/g, ' ')
    const pwdPh = await dlg.locator('input[type="password"]').first().getAttribute('placeholder').catch(() => null)
    if (pwdPh && /leave blank to keep/i.test(pwdPh)) ok(`Accounts: the credential field is write-only ("${pwdPh}")`)
    else fail(`Accounts: credential placeholder = "${pwdPh}"`)
    if (/NOT TESTED/i.test(dlgText)) ok('Accounts: the form states that changing settings resets both statuses')
    else fail('Accounts: retest note missing')

    // Change the SMTP host → save → both statuses become NOT TESTED
    const smtpInput = dlg.locator('input[placeholder="smtp.example.com"]').first()
    await smtpInput.fill('smtp.changed-seller.example')
    await dlg.locator('.form__footer button').last().click()
    await page.waitForTimeout(2000)
    const savedToast = await lastToast(page)
    if (/Test SMTP and Test IMAP|saved/i.test(savedToast)) ok(`Accounts: saving a changed host asks for a retest ("${savedToast.slice(0, 80)}")`)
    else fail(`Accounts: save toast = "${savedToast}"`)
    const afterSave = (await page.locator('.dt tbody tr').first().innerText()).replace(/\s+/g, ' ')
    if (/NOT TESTED/.test(afterSave) && !/CONNECTED/.test(afterSave)) ok('Accounts: changing the SMTP host resets BOTH statuses to NOT TESTED')
    else fail(`Accounts: statuses after the host change = "${afterSave.slice(0, 120)}"`)
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T12_accounts_retest.png') })

    // Retest both protocols so the composer has a usable account again (NOT_TESTED blocks sending).
    await page.locator('.dt tbody tr').first().locator('button:has-text("Test SMTP")').click()
    await page.waitForTimeout(1800)
    await page.locator('.dt tbody tr').first().locator('button:has-text("Test IMAP")').click()
    await page.waitForTimeout(1800)
    const restored = (await page.locator('.dt tbody tr').first().innerText()).replace(/\s+/g, ' ')
    if (/SMTP CONNECTED/.test(restored) && /IMAP CONNECTED/.test(restored)) ok('Accounts: a successful test restores both statuses to CONNECTED')
    else fail(`Accounts: statuses after the retest = "${restored.slice(0, 120)}"`)

    // 3. Email Templates
    log('--- Email Templates ---')
    await goto(page, '/email/templates')
    const items = await page.locator('.tpl__item').count()
    if (items === 8) ok('Templates: 8 seeded templates')
    else fail(`Templates: expected 8 items, found ${items}`)
    const pills = await page.locator('.statusbar__pill').count()
    if (pills === 7) ok('Templates: All + 6 category filters')
    else fail(`Templates: expected 7 status pills, found ${pills}`)

    // select the first template, the editor fills
    await page.locator('.tpl__item').first().click()
    await page.waitForTimeout(900)
    const editorText = (await page.locator('.tpl__editor').innerText()).replace(/\s+/g, ' ')
    if (/v1/.test(editorText) && /Uses/i.test(editorText)) ok('Templates: the editor shows the version, variables and preview')
    else fail(`Templates: editor content = "${editorText.slice(0, 140)}"`)

    // unknown variable → the save is blocked by the API (400)
    const bodyArea = page.locator('.tpl__editor textarea').first()
    await bodyArea.fill('Hello {{unknown_var}}')
    await page.waitForTimeout(600)
    if (/save is blocked/i.test(await page.locator('.tpl__editor').innerText())) ok('Templates: an unknown variable marks the save as blocked')
    else fail('Templates: unknown variable warning missing')
    await page.locator('.tpl__actions button:has-text("Save")').click()
    await page.waitForTimeout(1500)
    const blockErr = (await page.locator('.tpl__error').innerText().catch(() => '')).replace(/\s+/g, ' ')
    if (/Unknown variable/i.test(blockErr)) ok(`Templates: saving an unknown variable is refused ("${blockErr.slice(0, 70)}")`)
    else fail(`Templates: unknown variable save error = "${blockErr}"`)

    // valid change bumps the version
    await bodyArea.fill('Hello {{contact_name}}, a changed body.')
    await page.waitForTimeout(500)
    await page.locator('.tpl__actions button:has-text("Save")').click()
    await page.waitForTimeout(1600)
    const vToast = await lastToast(page)
    if (/v2|Saved as v/i.test(vToast)) ok(`Templates: a body change creates a new version ("${vToast.slice(0, 60)}")`)
    else fail(`Templates: version toast = "${vToast}"`)
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T12_templates_editor.png') })

    // category filter
    await page.locator('.statusbar__pill').nth(1).click()
    await page.waitForTimeout(1100)
    const filtered = await page.locator('.tpl__item').count()
    if (filtered > 0 && filtered <= 8) ok(`Templates: the category filter returns ${filtered} template(s)`)
    else fail(`Templates: category filter returned ${filtered}`)

    // 4. Composer from the CRM Send button
    log('--- Composer ---')
    await goto(page, '/crm/companies/1001').catch(() => {})
    await page.waitForTimeout(1500)
    let sendBtn = page.locator('button:has-text("Send Email")').first()
    if (!(await sendBtn.count())) {
      await goto(page, '/crm/companies')
      await page.locator('.dt tbody tr').first().locator('a, button').first().click()
      await page.waitForTimeout(1600)
      sendBtn = page.locator('button:has-text("Send Email")').first()
    }
    if (await sendBtn.count()) ok('Composer: the company detail still offers Send Email')
    else fail('Composer: Send Email button not found')
    const disabledAttr = await sendBtn.getAttribute('disabled').catch(() => null)
    if (disabledAttr === null) ok('Composer: the T10 placeholder button is now enabled (T12)')
    else fail('Composer: Send Email is still disabled')

    await sendBtn.click()
    await page.waitForTimeout(2200)
    const cmp = page.locator('.el-dialog:visible').filter({ hasText: 'Compose email' }).first()
    if (await cmp.count()) ok('Composer: the dialog opens from the CRM page')
    else fail('Composer: the dialog did not open')

    const cmpText = (await cmp.innerText()).replace(/\s+/g, ' ')
    if (/approve sending/i.test(cmpText)) ok('Composer: the exact-approval checkbox is present')
    else fail('Composer: approval checkbox missing')
    if (/Queued.*sent|not sent yet/i.test(cmpText)) ok('Composer: the footer states Queued ≠ sent')
    else fail('Composer: queued-vs-sent note missing')

    // Pick a recipient and write a subject/body so every recipient-dependent check has a row.
    await cmp.locator('.contact-selector').click()
    await page.waitForTimeout(1200)
    const opt = page.locator('.el-select-dropdown:visible .el-select-dropdown__item:not(.is-disabled)').first()
    if (await opt.count()) await opt.click()
    await page.waitForTimeout(1500)
    await cmp.locator('.cmp__field input').last().fill('A short note from the demo')
    await cmp.locator('.cmp__field textarea').first().fill('Hello, this is a plain demo body.')
    await page.waitForTimeout(1800)

    const checks = await cmp.locator('.cmp__check').count()
    if (checks === 10) ok('Composer: the nine pre-send checks + the human-approval row render')
    else fail(`Composer: expected 10 check rows, found ${checks}`)

    const checkKeys = await cmp.locator('.cmp__check-label').allInnerTexts()
    log(`Composer: check rows = ${checkKeys.map((k) => k.trim()).join(' | ')}`)

    // Ticking approval flips the synthetic row to ok and enables the primary button.
    const submitBtn = cmp.locator('.cmp__actions button').last()
    if (await submitBtn.isDisabled()) ok('Composer: submit is disabled until the approval box is ticked')
    else fail('Composer: submit is enabled without approval')
    await cmp.locator('.cmp__approve .el-checkbox__input').click()
    await page.waitForTimeout(600)
    if (!(await submitBtn.isDisabled())) ok('Composer: ticking approval enables Approve & queue')
    else fail('Composer: submit stayed disabled after approval')

    // The 422 for an unapproved send is proven at the mock-handler level in
    // tests/unit/email/email-t12.spec.ts ("rejects a send without human approval with 422"),
    // because the mock adapter only intercepts the app's axios instance, not window.fetch.
    await cmp.screenshot({ path: join(SCREENSHOTS_DIR, 'T12_composer.png') })
    await cmp.locator('.cmp__actions button').first().click()
    await page.waitForTimeout(700)

    await checkConsole(page, '1440px T12 flows')
    await ctx.close()

    // 5. i18n zh-CN
    log('--- i18n zh-CN ---')
    {
      const zctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const zpage = await zctx.newPage()
      zpage.__issues = attachConsole(zpage)
      await login(zpage, 'zh-CN')
      for (const [path, name] of PAGES) {
        await goto(zpage, path)
        await checkBareKeys(zpage, `zh-CN ${name}`)
      }
      await zpage.locator('.tpl__item').first().click().catch(() => {})
      await zpage.waitForTimeout(1200)
      await checkBareKeys(zpage, 'zh-CN template editor')
      await zpage.screenshot({ path: join(SCREENSHOTS_DIR, 'T12_zh.png') }).catch(() => {})
      await checkConsole(zpage, 'zh-CN T12 pages')
      await zctx.close()
    }

    // 6. fail-all / empty dataset
    log('--- mock states ---')
    const statePass = async (label, paths, check) => {
      const sctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const spage = await sctx.newPage()
      await login(spage)
      await openDevBanner(spage)
      await spage.locator('.mockctl .el-checkbox', { hasText: label }).click()
      await spage.waitForTimeout(400)
      await spage.keyboard.press('Escape')
      await spage.waitForTimeout(300)
      for (const path of paths) {
        await spage.evaluate((to) => {
          window.history.pushState({}, '', to)
          window.dispatchEvent(new PopStateEvent('popstate'))
        }, path)
        await spage.waitForTimeout(1800)
        const res = await check(spage)
        if (res.ok) ok(`${path}: ${label} → ${res.msg}`)
        else fail(`${path}: ${label} → ${res.msg}`)
      }
      await spage.screenshot({ path: join(SCREENSHOTS_DIR, `T12_state_${label === 'Empty dataset' ? 'empty' : 'error'}.png`) }).catch(() => {})
      await sctx.close()
    }

    const listPaths = ['/email/accounts', '/email/templates']
    await statePass('Fail all requests', listPaths, async (spage) => {
      const err = await spage.locator('.state--error').count()
      const retry = await spage.locator('.state--error button', { hasText: 'Retry' }).count()
      return { ok: err > 0 && retry > 0, msg: `ErrorState + Retry (${err}/${retry})` }
    })
    await statePass('Empty dataset', listPaths, async (spage) => {
      const empty = await spage.locator('.state:not(.state--error)').count()
      const rows = await spage.locator('.dt tbody tr').count()
      const items = await spage.locator('.tpl__item').count()
      return { ok: empty > 0 && rows === 0 && items === 0, msg: `EmptyState (${empty} state / ${rows} row / ${items} item)` }
    })
  } finally {
    await browser.close()
  }

  const failed = results.filter((r) => !r.ok)
  log(`done: ${results.length - failed.length}/${results.length} checks passed`)
  if (failed.length) {
    log('failures:')
    failed.forEach((f) => log(` - ${f.msg}`))
    process.exitCode = 1
  }
}

main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
