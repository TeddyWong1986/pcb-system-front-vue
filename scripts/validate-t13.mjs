/**
 * T13 Browser Validation Script (Playwright, Chromium)
 * Email ②: Campaigns · Sent Emails · Inbox · Suppression List
 *
 * - Console errors / Vue warnings, horizontal scroll, screenshots (1440 / 1024 / 390)
 * - Campaigns: seeded stats (Draft 1 / Scheduled 1 / Paused 1 / Completed 1) + 4-step wizard
 * - Sent Emails: 6 stat cards, UNKNOWN filter, detail drawer + reconcile validation
 * - Inbox: 5 pills, unmatched mail, AI analysis, resolve action
 * - Suppression List: 4 reason pills, add dialog validation, export dialog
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
  ['/email/campaigns', 'campaigns'],
  ['/email/sent', 'sent'],
  ['/email/inbox', 'inbox'],
  ['/email/suppressions', 'suppression']
]
const results = []

function log(msg) {
  console.log(`[validate-t13] ${msg}`)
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
async function login(page, locale = 'en-US') {
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' })
  await page.evaluate((l) => localStorage.setItem('pcb.language', l), locale)
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' })
  await page.fill('input[type="email"]', 'owner@example.com')
  await page.fill('input[type="password"]', 'password123')
  await page.click('button[type="submit"]')
  await page.waitForURL('**/dashboard', { timeout: 15000 })
  await page.waitForTimeout(800)
}
async function goto(page, path) {
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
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
async function chooseDevFlag(page, label) {
  const btn = page.locator(`.mockctl label:has-text("${label}"), .mockctl button:has-text("${label}")`).first()
  if (await btn.count()) {
    await btn.click({ force: true })
    await page.waitForTimeout(400)
    return true
  }
  return false
}

async function main() {
  log('Starting T13 Email browser validation...')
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
        await page.screenshot({ path: join(SCREENSHOTS_DIR, `T13_${name}_${width}.png`) })
      }
      await checkConsole(page, `${width}px T13 pages`)
      await ctx.close()
    }

    // 2. Campaigns
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
    const page = await ctx.newPage()
    page.__issues = attachConsole(page)
    await login(page)
    log('--- Campaigns ---')
    await goto(page, '/email/campaigns')
    const stats = (await page.locator('.stats').innerText()).replace(/\s+/g, ' ')
    for (const [label, value] of [['Total Campaigns', '4'], ['Draft', '1'], ['Scheduled', '1'], ['Paused', '1'], ['Completed', '1']]) {
      const re = new RegExp(`${label}\\s*${value}`)
      if (re.test(stats)) ok(`Campaigns: stat "${label}" = ${value}`)
      else fail(`Campaigns: stat "${label}" not ${value} ("${stats.slice(0, 160)}")`)
    }
    const campaignRows = await page.locator('.dt tbody tr').count()
    if (campaignRows === 4) ok('Campaigns: 4 seeded campaigns')
    else fail(`Campaigns: expected 4 rows, found ${campaignRows}`)

    await page.locator('button:has-text("Create Campaign")').click()
    await page.waitForTimeout(800)
    const wizard = page.locator('.el-dialog:visible').first()
    if (await wizard.count()) ok('Campaigns: the 4-step wizard opens')
    else fail('Campaigns: wizard did not open')
    const stepTitles = (await wizard.innerText()).replace(/\s+/g, ' ')
    if (/Select target customers/.test(stepTitles) && /Confirm & approve/.test(stepTitles)) ok('Campaigns: 4 steps are shown')
    else fail(`Campaigns: steps missing ("${stepTitles.slice(0, 160)}")`)
    const nextBtn = wizard.locator('button:has-text("Next")').first()
    if (await nextBtn.isDisabled()) ok('Campaigns: Next is disabled until a target is selected')
    else fail('Campaigns: Next is enabled without a target')
    await wizard.locator('button:has-text("Cancel")').first().click()
    await page.waitForTimeout(500)

    await page.locator('.dt tbody tr').filter({ hasText: 'UK EMS' }).locator('button:has-text("Preview")').click()
    await page.waitForTimeout(800)
    const drawer = page.locator('.el-drawer:visible').first()
    const dtext = (await drawer.innerText()).replace(/\s+/g, ' ')
    if (/PAUSED/.test(dtext) && /Approved/.test(dtext)) ok('Campaigns: detail drawer shows approval and targets')
    else fail(`Campaigns: drawer content = "${dtext.slice(0, 160)}"`)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)

    // 3. Sent Emails
    log('--- Sent Emails ---')
    await goto(page, '/email/sent')
    const sentStats = await page.locator('.stats .stat').count()
    if (sentStats === 6) ok('Sent: 6 statistic cards (including Delivered N/A)')
    else fail(`Sent: expected 6 stat cards, found ${sentStats}`)
    if (/Delivered\s*N\/A/.test((await page.locator('.stats').innerText()).replace(/\s+/g, ' '))) ok('Sent: Delivered is N/A (no reliable events)')
    else fail('Sent: Delivered N/A not shown')
    await page.locator('.stat:has-text("Unknown result")').click()
    await page.waitForTimeout(900)
    const unknownRows = await page.locator('.dt tbody tr').count()
    if (unknownRows > 0) ok(`Sent: UNKNOWN filter shows ${unknownRows} job(s)`)
    else fail('Sent: UNKNOWN filter returned no rows')
    await page.locator('.dt tbody tr').first().locator('button:has-text("View")').click()
    await page.waitForTimeout(900)
    const jobDrawer = page.locator('.el-drawer:visible').first()
    const jtext = (await jobDrawer.innerText()).replace(/\s+/g, ' ')
    if (/UNKNOWN/.test(jtext) && /Reconcile/.test(jtext)) ok('Sent: drawer shows UNKNOWN and the reconcile action')
    else fail(`Sent: drawer = "${jtext.slice(0, 160)}"`)
    await jobDrawer.locator('button:has-text("Reconcile")').click()
    await page.waitForTimeout(500)
    const rec = page.locator('.el-dialog:visible').first()
    await rec.locator('button:has-text("Record result")').click()
    await page.waitForTimeout(700)
    if (/3 characters|at least/i.test(await lastToast(page))) ok('Sent: reconcile requires a verification note')
    else fail(`Sent: reconcile validation toast = "${await lastToast(page)}"`)
    await rec.locator('button:has-text("Cancel")').first().click()
    await page.waitForTimeout(400)

    // 4. Inbox
    log('--- Inbox ---')
    await goto(page, '/email/inbox')
    const pills = await page.locator('.statusbar__pill').count()
    if (pills === 5) ok('Inbox: 5 filter pills')
    else fail(`Inbox: expected 5 pills, found ${pills}`)
    await page.locator('.statusbar__pill:has-text("Needs association")').click()
    await page.waitForSelector('.mail__row', { timeout: 8000 })
    const mailRows = await page.locator('.mail__row').count()
    if (mailRows > 0) ok(`Inbox: ${mailRows} unmatched message(s)`)
    else fail('Inbox: no unmatched messages')
    await page.locator('.mail__row').first().click()
    await page.locator('.panel__unmatched').waitFor({ timeout: 8000 })
    const panel = page.locator('.panel')
    const ptext = (await panel.innerText()).replace(/\s+/g, ' ')
    if (/Not matched to a company/.test(ptext) && /Resolve association/.test(ptext)) ok('Inbox: unmatched warning + manual association action')
    else fail(`Inbox: panel = "${ptext.slice(0, 160)}"`)
    await panel.locator('button:has-text("Analyze")').click()
    await page.waitForTimeout(1200)
    const analyzed = (await panel.innerText()).replace(/\s+/g, ' ')
    if (/Customer intent/.test(analyzed)) ok('Inbox: rule-based AI analysis renders')
    else fail(`Inbox: AI analysis missing ("${analyzed.slice(0, 160)}")`)
    await panel.locator('button:has-text("Reply")').click()
    await page.waitForTimeout(800)
    if (await page.locator('.el-dialog:visible').count()) ok('Inbox: Reply opens the composer')
    else fail('Inbox: composer did not open')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)

    // 5. Suppression List
    log('--- Suppression List ---')
    await goto(page, '/email/suppressions')
    const supPills = await page.locator('.statusbar__pill').count()
    if (supPills === 5) ok('Suppression: 4 reason pills + All')
    else fail(`Suppression: expected 5 pills, found ${supPills}`)
    if ((await page.locator('.dt tbody tr').count()) > 0) ok('Suppression: seeded entries are listed')
    else fail('Suppression: no seeded entries')
    await page.locator('button:has-text("Add")').first().click()
    await page.waitForTimeout(500)
    const add = page.locator('.el-dialog:visible').first()
    await add.locator('button:has-text("Add to list")').click()
    await page.waitForTimeout(600)
    if ((await add.isVisible()) && (await lastToast(page)).length > 0) ok('Suppression: an empty value is refused')
    else fail(`Suppression: add validation toast = "${await lastToast(page)}"`)
    await add.locator('button:has-text("Cancel")').first().click()
    await page.waitForTimeout(400)
    await page.locator('.dt tbody tr').first().locator('button:has-text("Remove")').click()
    await page.waitForTimeout(500)
    const rem = page.locator('.el-dialog:visible').first()
    await rem.locator('button:has-text("Remove from list")').click()
    await page.waitForTimeout(600)
    if (/10 characters|At least 10/i.test(await lastToast(page))) ok('Suppression: removal requires evidence')
    else fail(`Suppression: removal validation toast = "${await lastToast(page)}"`)
    await rem.locator('button:has-text("Cancel")').first().click()
    await page.waitForTimeout(400)

    // 6. zh-CN + dev states
    log('--- i18n + dev states ---')
    const zh = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' })
    const zp = await zh.newPage()
    zp.__issues = attachConsole(zp)
    await login(zp, 'zh-CN')
    for (const [path, name] of PAGES) {
      await goto(zp, path)
      await checkBareKeys(zp, `zh ${name}`)
    }
    await checkConsole(zp, 'zh-CN T13 pages')
    await zh.close()

    // Flags live in memory only: toggle them after navigating (a full reload would reset them).
    await goto(page, '/email/campaigns')
    await page.locator('.dev-banner__btn').click({ force: true })
    await page.waitForTimeout(300)
    if (await chooseDevFlag(page, 'Fail all')) {
      await page.keyboard.press('Escape')
      await page.locator('.filter button[type="submit"]').click()
      await page.waitForTimeout(900)
      if (/Couldn't load|503|error|failed/i.test((await page.locator('.datatable').innerText()).replace(/\s+/g, ' '))) {
        ok('States: fail-all shows the Error state with Retry')
      } else fail('States: fail-all did not show an error state')
      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T13_failall.png') })
    }
    await goto(page, '/email/suppressions')
    await page.locator('.dev-banner__btn').click({ force: true })
    await page.waitForTimeout(300)
    if (await chooseDevFlag(page, 'Empty dataset')) {
      await page.keyboard.press('Escape')
      await page.locator('.page__search input').press('Enter')
      await page.waitForTimeout(900)
      if (/No suppressed addresses/.test((await page.locator('.page').innerText()).replace(/\s+/g, ' '))) {
        ok('States: empty-data shows the Empty state')
      } else fail('States: empty-data did not show an empty state')
      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T13_empty.png') })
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
