/**
 * T19 Browser Validation Script (Playwright, Chromium)
 * i18n completeness + accessibility + responsive wrap-up
 *
 * Checks the task's completion criteria in a real browser:
 *  - every one of the 41 routes (login + 40 shell pages) has no page-level horizontal
 *    scroll at 1440 / 1024 / 768 / 390;
 *  - zh-CN mode renders Chinese copy and a full-page screenshot lands in docs/screenshots/zh/;
 *  - axe-core scans every page with 0 critical / serious violations.
 *
 * Usage: node scripts/validate-t19.mjs [BASE_URL]
 */
import { chromium } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const BASE_URL = process.argv[2] ?? 'http://127.0.0.1:5199'
const SCREENSHOTS_DIR = join(__dirname, '..', 'docs', 'screenshots', 'zh')
mkdirSync(SCREENSHOTS_DIR, { recursive: true })

const WIDTHS = [1440, 1024, 768, 390]
/** 41 routes: /login + the 40 shell pages (companyDetail carries a demo id). */
const PAGES = [
  ['/login', 'login'],
  ['/dashboard', 'dashboard'],
  ['/lead-generation/search', 'globalSearch'],
  ['/lead-generation/history', 'searchHistory'],
  ['/lead-generation/tasks', 'crawlTasks'],
  ['/lead-generation/sources', 'dataSources'],
  ['/data-center/raw', 'rawData'],
  ['/data-center/cleaning', 'dataCleaning'],
  ['/data-center/duplicates', 'duplicateReview'],
  ['/data-center/imports', 'importHistory'],
  ['/crm/companies', 'companies'],
  ['/crm/companies/1042', 'companyDetail'],
  ['/crm/contacts', 'contacts'],
  ['/crm/pipeline', 'leadPipeline'],
  ['/crm/trade-records', 'tradeRecords'],
  ['/crm/timeline', 'customerTimeline'],
  ['/email/accounts', 'emailAccounts'],
  ['/email/templates', 'emailTemplates'],
  ['/email/campaigns', 'campaigns'],
  ['/email/sent', 'sentEmails'],
  ['/email/inbox', 'inbox'],
  ['/email/suppressions', 'suppression'],
  ['/followup/today', 'todayTasks'],
  ['/followup/overdue', 'overdueTasks'],
  ['/followup/rules', 'followupRules'],
  ['/followup/history', 'activityHistory'],
  ['/ai/company-analysis', 'companyAnalysis'],
  ['/ai/lead-scoring', 'leadScoring'],
  ['/ai/email-generator', 'emailGenerator'],
  ['/ai/reply-analysis', 'replyAnalysis'],
  ['/sales/opportunities', 'opportunities'],
  ['/sales/rfq', 'rfq'],
  ['/sales/quotation', 'quotation'],
  ['/analytics/source', 'sourcePerf'],
  ['/analytics/email', 'emailPerf'],
  ['/analytics/conversion', 'conversion'],
  ['/settings/mail', 'smtpImap'],
  ['/settings/ai', 'aiConfig'],
  ['/settings/api-keys', 'apiKeys'],
  ['/settings/followup', 'followupSettings'],
  ['/settings/backup', 'backup']
]
const results = []

function log(msg) {
  console.log(`[validate-t19] ${msg}`)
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
  const issues = { errors: [] }
  page.on('console', (msg) => {
    const text = msg.text()
    if (msg.type() === 'error' && !text.includes('favicon') && !text.includes('net::ERR') && !text.includes('Failed to load resource')) {
      issues.errors.push(text.substring(0, 200))
    }
  })
  page.on('pageerror', (err) => issues.errors.push(String(err).substring(0, 200)))
  return issues
}
async function login(page, locale = 'zh-CN') {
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
}
async function checkAxe(page, label) {
  const res = await new AxeBuilder({ page }).analyze()
  const bad = res.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
  if (!bad.length) ok(`${label}: axe 0 critical/serious (${res.violations.length} minor/none)`)
  else fail(`${label}: ${bad.length} axe violation(s): ${bad.map((v) => `${v.id}(${v.impact})`).join(', ')}`)
}

async function main() {
  log(`Starting T19 validation against ${BASE_URL}...`)
  const browser = await chromium.launch({ headless: true })
  try {
    // 1. Responsive: no horizontal scroll at any width, page by page.
    for (const width of WIDTHS) {
      log(`--- width ${width}px ---`)
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'zh-CN' })
      const page = await ctx.newPage()
      page.__issues = attachConsole(page)
      await login(page)
      for (const [path, name] of PAGES) {
        await goto(page, path)
        await checkScroll(page, `${width}px ${name}`)
      }
      await checkConsole(page, `${width}px all pages`)
      await ctx.close()
    }

    // 2. zh-CN screenshots of all 41 pages + Chinese copy check + axe scan.
    log(`--- zh-CN screenshots + axe ---`)
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' })
    const page = await ctx.newPage()
    page.__issues = attachConsole(page)
    await login(page)
    for (const [path, name] of PAGES) {
      await goto(page, path)
      const shot = join(SCREENSHOTS_DIR, `${name}.png`)
      await page.screenshot({ path: shot, fullPage: true })
      const text = await page.evaluate(() => document.body.innerText)
      const han = /[\u4e00-\u9fa5]/.test(text)
      if (han) ok(`zh ${name}: screenshot saved + Chinese copy`)
      else fail(`zh ${name}: no Chinese copy`)
      await checkAxe(page, `axe ${name}`)
    }
    await checkConsole(page, 'zh-CN screenshot pass')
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
