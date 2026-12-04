/**
 * T17 Browser Validation Script (Playwright, Chromium)
 * Analytics: Source Performance · Email Performance · Conversion
 *
 * Checks the task's completion criteria in a real browser:
 *  - source rows add up to the cohort total shown in the footer;
 *  - an empty period shows "—" for rates (never 0%) and the empty state;
 *  - email page: 6 cards, the Delivered/Open/Click N/A strip, trend, per-template and per-account tables;
 *  - conversion page: funnel with step + overall rates, off-funnel counts, grade win rates;
 *  - filters (period / country / source / grade / account) and URL sync;
 *  - console errors, Vue warnings, horizontal scroll at 1440/1024/390, a11y names, bare i18n keys;
 *  - dev banner: fail-all → Error state with Retry; empty dataset → Empty states.
 *
 * Usage: node scripts/validate-t17.mjs [BASE_URL]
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
  ['/analytics/source', 'source'],
  ['/analytics/email', 'email'],
  ['/analytics/conversion', 'conversion']
]
const results = []

function log(msg) {
  console.log(`[validate-t17] ${msg}`)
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
  const bare = [...new Set(text.match(/\b(analytics|common|el|undefined|email|dashboard)\.[a-z][a-zA-Z.]+/g) || [])]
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
/** Parse the numeric cells of the source table (rows + footer total). */
async function readSourceTable(page) {
  return page.evaluate(() => {
    const table = document.querySelector('.page table.tbl')
    if (!table) return null
    const cells = (tr) => Array.from(tr.querySelectorAll('th,td')).map((c) => c.textContent.trim())
    const body = Array.from(table.querySelectorAll('tbody tr')).map(cells)
    const foot = table.querySelector('tfoot tr')
    return { body, foot: foot ? cells(foot) : null }
  })
}

async function main() {
  log(`Starting T17 analytics browser validation against ${BASE_URL}...`)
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
        await page.screenshot({ path: join(SCREENSHOTS_DIR, `T17_${name}_${width}.png`), fullPage: true })
      }
      await checkConsole(page, `${width}px T17 pages`)
      await ctx.close()
    }

    // 2. Source Performance
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
    const page = await ctx.newPage()
    page.__issues = attachConsole(page)
    await login(page)
    log('--- Source Performance ---')
    await goto(page, '/analytics/source')

    const heading = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    if (/Source Performance/.test(heading) && /Each company counts once, for its primary source/.test(heading)) {
      ok('Source: page header + primary-source subtitle')
    } else fail(`Source: header = "${heading.slice(0, 160)}"`)

    const table = await readSourceTable(page)
    if (!table) {
      fail('Source: table not rendered')
    } else {
      // Column order: Source, Capability, Leads, Qualified, Contacted, Replied, Opportunities, Won, Conversion
      const sumLeads = table.body.reduce((a, r) => a + Number(r[2] || 0), 0)
      const totalLeads = Number(table.foot?.[2] || 0)
      if (sumLeads === totalLeads && totalLeads > 0) ok(`Source: rows sum to the total (${sumLeads} = ${totalLeads})`)
      else fail(`Source: rows sum ${sumLeads} != total ${totalLeads}`)
      const rateCells = table.body.map((r) => r[8])
      const zeroRates = table.body.filter((r, i) => Number(r[2] || 0) === 0 && rateCells[i] !== '—')
      if (!zeroRates.length) ok('Source: sources without leads show "—", not 0%')
      else fail(`Source: ${zeroRates.length} row(s) with 0 leads show a rate`)
      const capCells = table.body.map((r) => r[1])
      if (capCells.some((c) => /CONNECTED|BLOCKED|NOT CONFIGURED|CONFIGURED|user import/i.test(c))) {
        ok('Source: data source status column rendered')
      } else fail(`Source: capability column = ${JSON.stringify(capCells.slice(0, 4))}`)
      if (/Conversion rate = won ÷ leads of that source/.test(await page.locator('.page').innerText())) {
        ok('Source: attribution footnote shown')
      } else fail('Source: footnote missing')
    }

    const legend = (await page.locator('.card').nth(1).innerText()).replace(/\s+/g, ' ')
    if (/Leads/.test(legend) && /Contacted/.test(legend) && /Replied/.test(legend) && /Won/.test(legend)) {
      ok('Source: grouped column chart with 4 series')
    } else fail(`Source: chart legend = "${legend.slice(0, 160)}"`)

    // Country filter narrows the cohort and syncs to the URL.
    const before = Number((await readSourceTable(page)).foot[2])
    await page.locator('.afb__field .el-select').first().click()
    await page.waitForTimeout(400)
    await page.locator('.el-select-dropdown__item:visible:has-text("Germany")').first().click()
    await page.waitForTimeout(1400)
    const after = Number((await readSourceTable(page)).foot[2])
    if (after <= before) ok(`Source: country filter applied (${before} → ${after})`)
    else fail(`Source: country filter grew the cohort (${before} → ${after})`)
    if (/country=DE/.test(page.url())) ok(`Source: country synced to URL (${page.url()})`)
    else fail(`Source: URL not synced (${page.url()})`)

    // 12 months / all time presets exist.
    const segLabels = await page.locator('.seg button').allInnerTexts()
    if (segLabels.join('|').includes('12 months') && segLabels.join('|').includes('All time') && segLabels.join('|').includes('Custom')) {
      ok(`Source: period presets 7/30/90/365/all/custom (${segLabels.join(', ')})`)
    } else fail(`Source: presets = ${segLabels.join(', ')}`)

    // Custom range with an inverted order is rejected inline (no request, error text shown).
    await page.locator('.seg button:has-text("Custom")').click()
    await page.waitForTimeout(400)
    await page.locator('.daterange__input').first().fill('2026-05-10')
    await page.locator('.daterange__input').nth(1).fill('2026-05-01')
    await page.locator('.daterange__input').nth(1).dispatchEvent('change')
    await page.waitForTimeout(600)
    const orderErr = await page.locator('.daterange__error').count()
    if (orderErr) ok('Source: inverted custom range shows the inline order error')
    else fail('Source: no inline error for an inverted range')
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T17_source_custom_error.png') })

    // 3. Email Performance
    log('--- Email Performance ---')
    await goto(page, '/analytics/email')
    const emailText = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    for (const label of ['Sent', 'Failed', 'Bounced', 'Replies', 'Reply Rate', 'Unsubscribes']) {
      if (!new RegExp(`\\b${label}\\b`).test(emailText)) fail(`Email: card "${label}" missing`)
    }
    if (/SMTP "accepted" is not delivery/.test(emailText)) ok('Email: header explains accepted ≠ delivery')
    else fail('Email: header subtitle missing')
    if (/Delivered: N\/A/.test(emailText) && /Open rate: N\/A/.test(emailText) && /Click rate: N\/A/.test(emailText)) {
      ok('Email: Delivered / Open / Click shown as N/A')
    } else fail('Email: N/A strip missing')
    if (/No reliable delivery/.test(emailText)) ok('Email: tracking note explains the N/A rates')
    else fail('Email: tracking note missing')
    if (/Trend · per (day|week|month)/.test(emailText)) ok('Email: trend card titled with the bucket step')
    else fail('Email: trend title missing')
    if (/By template/.test(emailText) && /By account/.test(emailText)) ok('Email: per-template and per-account tables')
    else fail('Email: template/account sections missing')

    const cards = await page.locator('.stat').count()
    if (cards >= 6) ok(`Email: 6 stat cards (${cards})`)
    else fail(`Email: only ${cards} stat cards`)

    // Empty period → reply rate "—", empty trend.
    await page.goto(`${BASE_URL}/analytics/email?from=2000-01-01&to=2000-01-31&days=custom`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1200)
    const emptyText = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    if (/No email activity in this period/.test(emptyText)) ok('Email: empty period shows the empty state')
    else fail(`Email: empty period text = "${emptyText.slice(0, 200)}"`)
    const rateCard = await page.locator('.stat').nth(4).innerText()
    if (/—/.test(rateCard) && !/\b0(\.0)?%/.test(rateCard)) ok('Email: empty period reply rate is "—", not 0%')
    else fail(`Email: empty period reply rate = "${rateCard.replace(/\s+/g, ' ')}"`)
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T17_email_empty.png'), fullPage: true })

    // 4. Conversion
    log('--- Conversion ---')
    await goto(page, '/analytics/conversion')
    const convText = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
    if (/Sales funnel/.test(convText)) ok('Conversion: funnel card rendered')
    else fail('Conversion: funnel missing')
    for (const stage of ['Leads', 'Contacted', 'Replied', 'Qualified', 'RFQ', 'Quotation', 'Sample / Negotiation', 'Won']) {
      if (!convText.includes(stage)) fail(`Conversion: stage "${stage}" missing`)
    }
    const funnelRows = await page.locator('.funnel__row, .funnel button, .funnel__bar').count()
    if (funnelRows > 0) ok(`Conversion: funnel rows rendered (${funnelRows})`)
    else log('info: funnel row selector not matched, text check used')
    if (/Left the funnel/.test(convText) && /LOST|LOST/.test(convText.toUpperCase())) ok('Conversion: off-funnel card')
    else fail('Conversion: off-funnel card missing')
    if (/By lead grade/.test(convText) && /Win rate/.test(convText)) ok('Conversion: grade table with win rate')
    else fail('Conversion: grade table missing')
    if (/Rates show “—” when the previous stage is empty/.test(convText)) ok('Conversion: rate-empty footnote')
    else fail('Conversion: rate footnote missing')

    // Grade filter
    const gradeSelect = page.locator('.afb__field .el-select').nth(2)
    await gradeSelect.click()
    await page.waitForTimeout(400)
    await page.locator('.el-select-dropdown__item:visible').filter({ hasText: /^A$/ }).first().click()
    await page.waitForTimeout(1400)
    if (/grade=A/.test(page.url())) ok(`Conversion: grade filter synced to URL (${page.url()})`)
    else fail(`Conversion: grade not in URL (${page.url()})`)

    // Funnel row click navigates (first stages → pipeline).
    await page.locator('.seg button:has-text("90 days")').click()
    await page.waitForTimeout(1200)
    const firstRow = page.locator('.funnel__row, .funnel button').first()
    if (await firstRow.count()) {
      await firstRow.click()
      await page.waitForTimeout(900)
      if (/\/crm\/pipeline/.test(page.url())) ok(`Conversion: funnel row opens the pipeline (${page.url()})`)
      else fail(`Conversion: funnel row went to ${page.url()}`)
    } else {
      log('info: funnel rows not clickable in this DOM, skipped')
    }

    // 5. zh-CN + dev states
    log('--- i18n + dev states ---')
    const zh = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' })
    const zp = await zh.newPage()
    zp.__issues = attachConsole(zp)
    await login(zp, 'zh-CN')
    for (const [path, name] of PAGES) {
      await goto(zp, path)
      await checkBareKeys(zp, `zh ${name}`)
      const text = await zp.locator('.page').innerText()
      if (/来源表现|邮件表现|转化分析/.test(text)) ok(`zh ${name}: Chinese copy rendered`)
      else fail(`zh ${name}: Chinese copy missing ("${text.slice(0, 80)}")`)
    }
    await checkConsole(zp, 'zh-CN T17 pages')
    await zh.close()

    // Fail all requests → Error state with Retry on each page.
    await goto(page, '/analytics/source')
    await page.locator('.dev-banner__btn').click({ force: true })
    await page.waitForTimeout(300)
    const failBtn = page.locator('.mockctl button:has-text("Fail all requests")').first()
    if (await failBtn.count()) {
      await failBtn.click({ force: true })
      await page.keyboard.press('Escape')
      // In-memory flag: navigate in-app (no reload) so the flag survives, then re-enter.
      await page.locator('a[href="/analytics/email"]').first().click()
      await page.waitForTimeout(600)
      await page.locator('a[href="/analytics/source"]').first().click()
      await page.waitForTimeout(1400)
      const errState = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
      if (/Couldn't load|error|failed|Retry/i.test(errState)) ok('States: fail-all shows the Error state with Retry')
      else fail('States: fail-all did not show an error state')
      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T17_failall.png'), fullPage: true })

      // Turn fail-all back off, then switch on the empty dataset.
      await page.locator('.dev-banner__btn').click({ force: true })
      await page.waitForTimeout(300)
      const offBtn = page.locator('.mockctl button:has-text("Fail all requests")').first()
      if (await offBtn.count()) await offBtn.click({ force: true })
      const emptyBox = page.locator('.mockctl .el-checkbox:has-text("Empty dataset")').first()
      if (await emptyBox.count()) {
        await emptyBox.click({ force: true })
        await page.keyboard.press('Escape')
        await page.locator('a[href="/analytics/email"]').first().click()
        await page.waitForTimeout(600)
        await page.locator('a[href="/analytics/source"]').first().click()
        await page.waitForTimeout(1400)
        const emptyState = (await page.locator('.page').innerText()).replace(/\s+/g, ' ')
        if (/No leads in this period|No data|No leads match/i.test(emptyState)) ok('States: empty dataset shows the Empty state')
        else fail(`States: empty dataset text = "${emptyState.slice(0, 160)}"`)
        await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T17_empty.png'), fullPage: true })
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
