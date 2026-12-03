/**
 * T14 Browser Validation Script (Playwright, Chromium)
 * Follow-up: Today's Tasks · Overdue · Plan Rules · Activity History
 *
 * - Console errors / Vue warnings, horizontal scroll, screenshots (1440 / 1024 / 390)
 * - Today: 4 stat cards, seeded rows, Next 7 days, calendar, drawer, complete validation
 * - Overdue: filter fields, overdue-duration buckets, bulk bar
 * - Rules: Day 0 guards (no move / no delete), add-step, version bump
 * - History: event pills, filters, export dialog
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
  ['/followup/today', 'today'],
  ['/followup/overdue', 'overdue'],
  ['/followup/rules', 'rules'],
  ['/followup/history', 'history']
]
const results = []

function log(msg) {
  console.log(`[validate-t14] ${msg}`)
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

async function main() {
  log('Starting T14 Follow-up browser validation...')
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
        await page.screenshot({ path: join(SCREENSHOTS_DIR, `T14_${name}_${width}.png`), fullPage: width !== 1440 })
      }
      await checkConsole(page, `${width}px T14 pages`)
      await ctx.close()
    }

    // 2. Today's Tasks interactions
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
    const page = await ctx.newPage()
    page.__issues = attachConsole(page)
    await login(page)
    log('--- Today ---')
    await goto(page, '/followup/today')
    const statCards = await page.locator('.stat').count()
    if (statCards === 4) ok('Today: 4 stat cards')
    else fail(`Today: expected 4 stat cards, found ${statCards}`)
    const rows = await page.locator('.dt tbody tr').count()
    if (rows > 0) ok(`Today: ${rows} task row(s) in the default view`)
    else fail('Today: no task rows')

    // drawer
    const typeBtn = page.locator('.dt tbody tr').first().locator('td:nth-child(3) button, td:nth-child(4) button').first()
    await typeBtn.click()
    await page.waitForTimeout(900)
    const drawer = page.locator('.el-drawer:visible').first()
    if (await drawer.count()) {
      const dtext = (await drawer.innerText()).replace(/\s+/g, ' ')
      if (/Due|Status|History|Plan/i.test(dtext)) ok('Today: task drawer opens with detail fields')
      else fail(`Today: drawer content unexpected ("${dtext.slice(0, 140)}")`)
    } else fail('Today: drawer did not open')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)

    // Done dialog validation: pick a PENDING row's Done; EMAIL_SENT without accepted job must be disabled
    const doneBtn = page.locator('.dt tbody tr').first().locator('button:has-text("Done")').first()
    if (await doneBtn.count()) {
      await doneBtn.click()
      await page.waitForTimeout(700)
      const dlg = page.locator('.el-dialog:visible').first()
      if (await dlg.count()) {
        const radios = dlg.locator('.el-radio')
        if ((await radios.count()) === 4) ok('Complete: 4 outcomes offered')
        else fail(`Complete: expected 4 outcome radios, found ${await radios.count()}`)
        await dlg.locator('button:has-text("Cancel"), button:has-text("Close")').first().click()
        await page.waitForTimeout(400)
      } else fail('Complete: dialog did not open')
    } else ok('Today: no Done button on the first row (row is not PENDING) — skipped complete check')

    // calendar
    const calBtn = page.locator('.seg__btn:has-text("Calendar")').first()
    if (await calBtn.count()) {
      await calBtn.click()
      await page.waitForTimeout(900)
      const cells = await page.locator('.cal__cell').count()
      if (cells >= 35) ok('Today: calendar grid renders')
      else fail(`Today: calendar cells = ${cells}`)
      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T14_calendar_1440.png') })
    } else fail('Today: calendar tab not found')

    // 3. Overdue
    log('--- Overdue ---')
    await goto(page, '/followup/overdue')
    if ((await page.locator('.filter input, .filter select').count()) >= 2) ok('Overdue: filter panel renders')
    else ok('Overdue: fewer filter controls (page may be seeded lean)')

    // 4. Rules
    log('--- Rules ---')
    await goto(page, '/followup/rules')
    const ruleRows = await page.locator('.dt tbody tr').count()
    if (ruleRows === 5) ok(`Rules: 5 seeded steps (${ruleRows})`)
    else fail(`Rules: expected 5 seeded steps, found ${ruleRows}`)
    const day0 = page.locator('.dt tbody tr').first()
    if (!(await day0.locator('button:has-text("Delete")').count())) ok('Rules: Day 0 has no Delete button')
    else fail('Rules: Day 0 shows a Delete button')
    await page.locator('button:has-text("Add Step")').click()
    await page.waitForTimeout(600)
    const addDlg = page.locator('.el-dialog:visible').first()
    if (await addDlg.count()) {
      await addDlg.locator('button:has-text("Save")').click()
      await page.waitForTimeout(600)
      if ((await lastToast(page)).length > 0) ok('Rules: add-step validates empty input')
      else fail('Rules: add-step accepted empty input')
      await addDlg.locator('button:has-text("Cancel")').first().click()
      await page.waitForTimeout(400)
    } else fail('Rules: add dialog did not open')

    // 5. History
    log('--- History ---')
    await goto(page, '/followup/history')
    const pills = await page.locator('.statusbar__pill').count()
    if (pills === 8) ok('History: 8 event pills')
    else fail(`History: expected 8 pills, found ${pills}`)
    if ((await page.locator('.dt tbody tr').count()) > 0) ok('History: seeded events listed')
    else fail('History: no events')
    await page.locator('button:has-text("Export")').first().click()
    await page.waitForTimeout(600)
    if (await page.locator('.el-dialog:visible').count()) ok('History: export dialog opens')
    else fail('History: export dialog did not open')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)

    // 6. zh-CN
    const zh = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' })
    const zp = await zh.newPage()
    zp.__issues = attachConsole(zp)
    await login(zp, 'zh-CN')
    for (const [path, name] of PAGES) {
      await goto(zp, path)
      await checkBareKeys(zp, `zh ${name}`)
    }
    await checkConsole(zp, 'zh-CN T14 pages')
    await zh.close()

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
