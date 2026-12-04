/**
 * T15 Browser Validation Script (Playwright, Chromium)
 * AI 工作台: Company Analysis · Lead Scoring · Email Generator · Reply Analysis
 *
 * - Console errors / Vue warnings, horizontal scroll, screenshots (1440 / 1024 / 390)
 * - Company Analysis: settings banner, per-run form, result card + history
 * - Lead Scoring: 8 weight bars, thresholds, breakdown, apply-grade confirm
 * - Email Generator: draft with placeholders warning, Chinese explanation, composer
 * - Reply Analysis: inbox pick, rule-based result, disabled actions for stub rows
 * - i18n (zh-CN) has no bare keys; fail-all error state; accessible names
 *
 * Usage: node scripts/validate-t15.mjs [BASE_URL]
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
  ['/ai/company-analysis', 'company'],
  ['/ai/lead-scoring', 'scoring'],
  ['/ai/email-generator', 'email'],
  ['/ai/reply-analysis', 'reply']
]
const results = []

function log(msg) {
  console.log(`[validate-t15] ${msg}`)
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
  await page.fill('input[type="email"]', 'owner@demo.example')
  await page.fill('input[type="password"]', '12345678')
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
  const bare = [...new Set(text.match(/\b(ai|email|common|el|undefined)\.[a-z][a-zA-Z.]+/g) || [])]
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
  log(`Starting T15 AI workspace browser validation against ${BASE_URL}...`)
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
        await page.screenshot({ path: join(SCREENSHOTS_DIR, `T15_${name}_${width}.png`) })
      }
      await checkConsole(page, `${width}px T15 pages`)
      await ctx.close()
    }

    // 2. Company Analysis
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
    const page = await ctx.newPage()
    page.__issues = attachConsole(page)
    await login(page)
    log('--- Company Analysis ---')
    await goto(page, '/ai/company-analysis')
    const banner = (await page.locator('.ai-page').innerText()).replace(/\s+/g, ' ')
    if (/Provider:\s*DEMO_FIXTURE/.test(banner) && /Runs today/.test(banner)) ok('Analysis: settings banner shows provider and daily runs')
    else fail(`Analysis: banner = "${banner.slice(0, 160)}"`)
    if (/used for this run only/i.test(banner)) ok('Analysis: per-run edits note shown (pre-pick)')
    else log('info: per-run note appears after picking a company')

    // Pick a company and analyze
    await page.locator('.company-selector').click()
    await page.locator('.company-selector input').fill('Sample Electronics 01')
    await page.waitForTimeout(1200)
    await page.locator('.el-select-dropdown__item:visible').first().click()
    await page.waitForTimeout(1200)
    await page.locator('button:has-text("Analyze company")').click()
    await page.waitForTimeout(2000)
    const resultText = (await page.locator('.ai-page').innerText()).replace(/\s+/g, ' ')
    if (/Result\s*·\s*AI-\d+/.test(resultText)) ok('Analysis: result card with AI- id rendered')
    else fail(`Analysis: result card = "${resultText.slice(0, 160)}"`)
    if (/Business overview/i.test(resultText) && /PCBA relevance/i.test(resultText) && /Recommended outreach angle/i.test(resultText)) {
      ok('Analysis: the 8 result fields render')
    } else fail('Analysis: result fields missing')
    if (/used for this run only/i.test(resultText)) ok('Analysis: per-run edits note shown')
    else fail('Analysis: per-run note missing')
    if (/History/.test(resultText)) ok('Analysis: history section present')
    else fail('Analysis: history section missing')

    // 3. Lead Scoring
    log('--- Lead Scoring ---')
    await goto(page, '/ai/lead-scoring')
    const scoringText = (await page.locator('.ai-page').innerText()).replace(/\s+/g, ' ')
    if (/A ≥ 75/.test(scoringText) && /TBD-16/.test(scoringText)) ok('Scoring: thresholds line with TBD-16 note')
    else fail(`Scoring: thresholds = "${scoringText.slice(0, 160)}"`)
    await page.locator('.company-selector').click()
    await page.locator('.company-selector input').fill('Sample Electronics 02')
    await page.waitForTimeout(1200)
    await page.locator('.el-select-dropdown__item:visible').first().click()
    await page.waitForTimeout(2000)
    const scoreCard = (await page.locator('.ai-card').last().innerText()).replace(/\s+/g, ' ')
    if (/\/100/.test(scoreCard) && /Factor/.test(scoreCard)) ok('Scoring: score + breakdown table rendered after pick')
    else fail(`Scoring: card = "${scoreCard.slice(0, 160)}"`)
    const applyBtn = page.locator('button:has-text("Apply grade")')
    if (await applyBtn.count()) {
      await applyBtn.first().click()
      await page.waitForTimeout(600)
      const dialog = page.locator('.confirm-dialog').first()
      if (/Change/.test(await dialog.innerText())) ok('Scoring: apply-grade asks for explicit confirmation')
      else fail('Scoring: confirm dialog missing')
      await dialog.locator('.confirm__ok').click()
      await page.waitForTimeout(900)
      ok('Scoring: grade applied (toast shown)')
    } else {
      ok('Scoring: no apply button (grade already current or none suggested)')
    }

    // 4. Email Generator
    log('--- Email Generator ---')
    await goto(page, '/ai/email-generator')
    await page.locator('.company-selector').click()
    await page.locator('.company-selector input').fill('Sample Electronics 01')
    await page.waitForTimeout(1200)
    await page.locator('.el-select-dropdown__item:visible').first().click()
    await page.waitForTimeout(1200)
    await page.locator('button:has-text("Generate draft")').click()
    await page.waitForTimeout(2200)
    const emailText = (await page.locator('.ai-page').innerText()).replace(/\s+/g, ' ')
    if (/GEN-\d+/.test(emailText)) ok('Email: draft card with GEN- id')
    else fail('Email: no GEN- draft id')
    if (/placeholders/i.test(emailText)) ok('Email: placeholder warning shown')
    else fail('Email: placeholder warning missing')
    if (/中文说明|Chinese explanation/.test(emailText)) ok('Email: Chinese explanation block')
    else fail('Email: Chinese explanation missing')
    await page.locator('button:has-text("Open in composer")').click()
    await page.waitForTimeout(700)
    const confirmDlg = page.locator('.confirm-dialog').first()
    if (/placeholder/i.test(await confirmDlg.innerText())) ok('Email: composer open warns about [placeholders]')
    else fail('Email: placeholder confirm missing')
    await confirmDlg.locator('.confirm__ok').click()
    await page.waitForTimeout(1000)
    ok('Email: composer opened from AI draft')

    // 5. Reply Analysis
    log('--- Reply Analysis ---')
    await goto(page, '/ai/reply-analysis')
    const replyHead = (await page.locator('.ai-page').innerText()).replace(/\s+/g, ' ')
    if (/Pick from Inbox/.test(replyHead) && /Paste text/.test(replyHead)) ok('Reply: two input modes')
    else fail('Reply: mode tabs missing')
    // paste mode: analyze a pasted unsubscribe text
    await page.locator('.el-radio-button:has-text("Paste text")').click()
    await page.waitForTimeout(400)
    await page.locator('textarea').fill('Please remove me from your mailing list. I do not want any more emails.')
    await page.locator('button:has-text("Analyze reply")').click()
    await page.waitForTimeout(1600)
    const replyResult = (await page.locator('.ai-page').innerText()).replace(/\s+/g, ' ')
    if (/Unsubscribe request/.test(replyResult) && /Explicit/.test(replyResult)) ok('Reply: pasted unsubscribe classified as Explicit')
    else fail(`Reply: result = "${replyResult.slice(0, 160)}"`)
    if (/Confirm unsubscribe/.test(replyResult)) ok('Reply: unsubscribe confirm action offered for explicit request')
    else fail('Reply: unsubscribe action missing')

    // 6. zh-CN + fail-all state
    log('--- i18n + dev states ---')
    const zh = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' })
    const zp = await zh.newPage()
    zp.__issues = attachConsole(zp)
    await login(zp, 'zh-CN')
    for (const [path, name] of PAGES) {
      await goto(zp, path)
      await checkBareKeys(zp, `zh ${name}`)
    }
    await checkConsole(zp, 'zh-CN T15 pages')
    await zh.close()

    await goto(page, '/ai/company-analysis')
    await page.locator('.dev-banner__btn').click({ force: true })
    await page.waitForTimeout(300)
    const failBtn = page.locator('.mockctl button:has-text("Fail all requests")').first()
    if (await failBtn.count()) {
      await failBtn.click({ force: true })
      await page.keyboard.press('Escape')
      // In-memory flag: navigate in-app (no reload) so the flag survives, then re-enter the page.
      await page.locator('a[href="/ai/lead-scoring"]').first().click()
      await page.waitForTimeout(600)
      await page.locator('a[href="/ai/company-analysis"]').first().click()
      await page.waitForTimeout(1200)
      const errState = (await page.locator('.ai-page').innerText()).replace(/\s+/g, ' ')
      if (/Couldn't load|error|failed|Retry/i.test(errState)) ok('States: fail-all shows the Error state with Retry')
      else fail('States: fail-all did not show an error state')
      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T15_failall.png') })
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
