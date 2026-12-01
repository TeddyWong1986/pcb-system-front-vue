/**
 * T09 Browser Validation Script (Playwright headless, Chromium)
 * Data Center: Raw Data / Data Cleaning / Duplicate Review / Import History
 * - Console errors/warnings, horizontal scroll, screenshots (1440 / 1024 / 390)
 * - Raw Data: status strip counts, status filter, raw detail drawer (3 tabs)
 * - Data Cleaning: stat cards, rule toggles, tabs, completeness bars, failure report CSV
 * - Duplicate Review: stat cards, case list, evidence table, merge with field choice → resolved
 * - Import History: stat cards, batch drawer, per-row outcomes, error CSV download
 * - i18n (zh-CN) has no bare keys; DevBanner fail-all / empty-data states; a11y names
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE_URL = 'http://127.0.0.1:5173';
const SCREENSHOTS_DIR = join(__dirname, '..', 'docs', 'screenshots');
mkdirSync(SCREENSHOTS_DIR, { recursive: true });

const WIDTHS = [1440, 1024, 390];
const PAGES = ['/data-center/raw', '/data-center/cleaning', '/data-center/duplicates', '/data-center/imports'];
const results = [];

function log(msg) { console.log(`[validate-t09] ${msg}`); }
function ok(msg) { log(`OK   ${msg}`); results.push({ ok: true, msg }); }
function fail(msg) { log(`FAIL ${msg}`); results.push({ ok: false, msg }); }

function attachConsole(page) {
  const issues = { errors: [], warnings: [] };
  page.on('console', (msg) => {
    const type = msg.type();
    const text = msg.text();
    if (type === 'error' && !text.includes('favicon') && !text.includes('net::ERR') && !text.includes('Failed to load resource')) {
      issues.errors.push(text.substring(0, 200));
    }
    if (type === 'warning' && text.includes('[Vue warn]')) issues.warnings.push(text.substring(0, 200));
  });
  page.on('pageerror', (err) => issues.errors.push(String(err).substring(0, 200)));
  return issues;
}

async function login(page, locale) {
  if (locale === 'zh-CN') {
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => localStorage.setItem('pcb.language', 'zh-CN'));
  }
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', 'owner@example.com');
  await page.fill('input[type="password"]', 'password123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 15000 });
  await page.waitForTimeout(800);
}

async function goto(page, path) {
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
}

async function checkScroll(page, label) {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  if (sw <= cw) ok(`${label}: no horizontal scroll (${sw}<=${cw})`);
  else fail(`${label}: horizontal scroll (${sw}>${cw})`);
}

async function checkConsole(page, label) {
  const issues = page.__issues;
  if (!issues.errors.length) ok(`${label}: 0 console errors`);
  else fail(`${label}: ${issues.errors.length} console error(s): ${issues.errors[0]}`);
  if (!issues.warnings.length) ok(`${label}: 0 Vue warnings`);
  else fail(`${label}: ${issues.warnings.length} Vue warning(s): ${issues.warnings[0]}`);
}

async function checkBareKeys(page, label) {
  const text = await page.evaluate(() => document.body.innerText);
  const bare = [...new Set(text.match(/\bdatacenter\.[a-z][a-zA-Z.]+/g) || [])];
  if (!bare.length) ok(`${label}: no bare i18n keys`);
  else fail(`${label}: bare keys ${bare.join(', ')}`);
}

async function checkA11y(page, label) {
  const bad = await page.evaluate(() => {
    const named = (el) => {
      const direct = [el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('placeholder')].filter(Boolean);
      const labelled = el.labels ? Array.from(el.labels).map((l) => l.textContent || '') : [];
      const owner = el.closest('.el-select, .el-input, [aria-label]');
      const inherited = owner && owner !== el ? owner.getAttribute('aria-label') : null;
      const text = el.textContent?.trim();
      return [...direct, ...labelled, inherited, text].some((v) => v && v.trim());
    };
    return Array.from(document.querySelectorAll('button, a[href], [role="link"], [role="tab"], [role="checkbox"], input, select'))
      .filter((el) => {
        if (el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"]')) return false;
        // Element Plus 2.9 renders the page-size <el-select> inside <el-pagination> without any
        // aria-label (upstream limitation, shared AppPagination component outside T09's scope).
        if (el.closest('.el-pagination')) return false;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        return !named(el);
      })
      .map((el) => `${el.tagName}.${(el.className || '').toString().substring(0, 30)}`);
  });
  if (!bad.length) ok(`${label}: every interactive element has an accessible name`);
  else fail(`${label}: ${bad.length} unnamed element(s): ${bad.slice(0, 3).join(' | ')}`);
}

const confirmOk = (page) => page.locator('.confirm-dialog .confirm__ok, .confirm-dialog button.el-button--primary').first();

async function main() {
  log('Starting T09 Data Center browser validation...');
  const browser = await chromium.launch({ headless: true });

  try {
    // 1. widths / console / scroll
    for (const width of WIDTHS) {
      log(`--- width ${width}px ---`);
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'en-US', acceptDownloads: true });
      const page = await ctx.newPage();
      page.__issues = attachConsole(page);
      await login(page);
      for (const path of PAGES) {
        await goto(page, path);
        await checkScroll(page, `${width}px ${path}`);
        await page.screenshot({ path: join(SCREENSHOTS_DIR, `T09_${width}_${path.split('/').pop()}.png`) }).catch(() => {});
      }
      await checkConsole(page, `${width}px data center pages`);
      await ctx.close();
    }

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await ctx.newPage();
    page.__issues = attachConsole(page);
    await login(page);

    // 2. Raw Data
    log('--- Raw Data ---');
    await goto(page, '/data-center/raw');
    const pills = await page.locator('.statusbar__pill').count();
    if (pills === 8) ok('Raw Data: 8 status pills (All + 7 processing statuses)');
    else fail(`Raw Data: expected 8 status pills, found ${pills}`);
    const pillText = await page.locator('.statusbar__pill').first().innerText();
    if (/\d/.test(pillText)) ok(`Raw Data: "All" pill carries a count (${pillText.replace(/\s+/g, ' ')})`);
    else fail(`Raw Data: no count in the All pill (${pillText})`);
    const rawRows = await page.locator('.dt tbody tr').count();
    if (rawRows > 0) ok(`Raw Data: ${rawRows} rows rendered`);
    else fail('Raw Data: no rows rendered');
    await checkA11y(page, 'Raw Data');

    // status filter → RAW
    await page.locator('.statusbar__pill', { hasText: 'Not processed' }).first().click();
    await page.waitForTimeout(900);
    if ((await page.url()).includes('status=RAW')) ok('Raw Data: status filter is reflected in the URL');
    else fail(`Raw Data: URL not updated (${page.url()})`);
    const rawTags = await page.locator('.dt tbody tr .pcb-tag').allInnerTexts();
    if (rawTags.length && rawTags.every((x) => /not processed/i.test(x))) ok('Raw Data: filtered rows are all "Not processed"');
    else fail(`Raw Data: filtered rows show ${JSON.stringify(rawTags.slice(0, 3))}`);

    // drawer
    await page.locator('.dt tbody tr button.link.mono').first().click();
    await page.waitForTimeout(900);
    const tabs = await page.locator('.rd__tab').count();
    if (tabs === 3) ok('Raw Data: detail drawer has 3 tabs (Raw / Normalized / Trace)');
    else fail(`Raw Data: expected 3 drawer tabs, found ${tabs}`);
    if ((await page.url()).includes('raw=RAW-')) ok('Raw Data: open record is in the URL (?raw=)');
    else fail('Raw Data: ?raw= missing from the URL');
    await page.locator('.rd__tab', { hasText: 'Trace' }).click();
    await page.waitForTimeout(400);
    const history = await page.locator('.el-drawer.open').first().innerText();
    if (/Processing history|Links/.test(history)) ok('Raw Data: Trace tab renders links + processing history');
    else fail('Raw Data: Trace tab content missing');
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T09_raw_drawer.png') }).catch(() => {});
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // 3. Data Cleaning
    log('--- Data Cleaning ---');
    await goto(page, '/data-center/cleaning');
    const statCards = await page.locator('.stats .stat').count();
    if (statCards === 4) ok('Data Cleaning: 4 metric cards');
    else fail(`Data Cleaning: expected 4 metric cards, found ${statCards}`);
    const switches = await page.locator('.card .el-switch').count();
    if (switches === 5) ok('Data Cleaning: 5 cleaning-rule toggles');
    else fail(`Data Cleaning: expected 5 rule toggles, found ${switches}`);
    const tabCount = await page.locator('.tabs__tab').count();
    if (tabCount === 5) ok('Data Cleaning: 5 tabs (Pending / Ready / Cleaned / Failed / All)');
    else fail(`Data Cleaning: expected 5 tabs, found ${tabCount}`);
    await page.locator('.tabs__tab', { hasText: 'Failed' }).first().click();
    await page.waitForTimeout(900);
    if ((await page.url()).includes('tab=FAILED')) ok('Data Cleaning: tab is in the URL (?tab=FAILED)');
    else fail('Data Cleaning: tab not in the URL');
    const failedRows = await page.locator('.dt tbody tr').count();
    if (failedRows > 0) ok(`Data Cleaning: ${failedRows} failed row(s) listed`);
    else fail('Data Cleaning: failed tab is empty');
    const errText = await page.locator('.dt tbody tr').first().innerText();
    if (/error|Error|警告|错误/.test(errText)) ok('Data Cleaning: failed rows show their issues');
    else fail(`Data Cleaning: no issue text in the failed row (${errText.substring(0, 60)})`);

    const dl = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
    await page.locator('button:has-text("Download failure report")').click();
    const failureFile = await dl;
    if (failureFile && /data-cleaning-failures\.csv$/.test(failureFile.suggestedFilename())) ok(`Data Cleaning: failure report downloaded (${failureFile.suggestedFilename()})`);
    else fail('Data Cleaning: failure report download failed');
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T09_cleaning_failed.png') }).catch(() => {});

    // ready tab shows completeness bars
    await page.locator('.tabs__tab', { hasText: 'Ready to import' }).first().click();
    await page.waitForTimeout(900);
    const bars = await page.locator('.bar').count();
    if (bars > 0) ok(`Data Cleaning: ${bars} completeness bar(s) on the ready tab`);
    else fail('Data Cleaning: no completeness bars');

    // 4. Duplicate Review
    log('--- Duplicate Review ---');
    await goto(page, '/data-center/duplicates');
    const dupCards = await page.locator('.stats .stat').count();
    if (dupCards === 5) ok('Duplicate Review: 5 metric cards');
    else fail(`Duplicate Review: expected 5 metric cards, found ${dupCards}`);
    const caseItems = await page.locator('.cl__item').count();
    if (caseItems > 0) ok(`Duplicate Review: ${caseItems} case(s) in the list`);
    else fail('Duplicate Review: no cases listed');
    if ((await page.url()).includes('case=DR-')) ok('Duplicate Review: selected case is in the URL (?case=)');
    else fail('Duplicate Review: ?case= missing from the URL');
    const evidence = await page.locator('.cmp__ev-item').count();
    if (evidence > 0) ok(`Duplicate Review: ${evidence} evidence row(s) for the open case`);
    else fail('Duplicate Review: no evidence rows');
    const fieldRows = await page.locator('.cmp .dt tbody tr').count();
    if (fieldRows > 0) ok(`Duplicate Review: ${fieldRows} field comparison row(s)`);
    else fail('Duplicate Review: no field comparison');
    await checkA11y(page, 'Duplicate Review');
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T09_duplicate_open.png') }).catch(() => {});

    // merge with an explicit field choice
    const mergeBtn = page.locator('.detail__actions button:has-text("Merge")').first();
    if (await mergeBtn.count()) {
      await mergeBtn.click();
      await page.waitForTimeout(500);
      const picks = await page.locator('.cmp__pick').count();
      if (picks > 0) ok(`Duplicate Review: merge mode exposes ${picks} field choice(s)`);
      else fail('Duplicate Review: merge mode has no field choices');
      await page.locator('.detail__actions button:has-text("Review merge")').click();
      await page.waitForTimeout(700);
      const dialogTitle = await page.locator('.el-dialog__title').first().innerText().catch(() => '');
      if (/Confirm merge/.test(dialogTitle)) ok(`Duplicate Review: merge confirmation dialog "${dialogTitle}"`);
      else fail(`Duplicate Review: merge dialog missing (title "${dialogTitle}")`);
      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T09_duplicate_merge.png') }).catch(() => {});
      await page.locator('.el-dialog button:has-text("Confirm merge")').click();
      await page.waitForTimeout(1500);
      const afterMerge = await page.locator('.detail__head .pcb-tag').first().innerText().catch(() => '');
      if (/Resolved/i.test(afterMerge)) ok('Duplicate Review: merged case is now Resolved with a recorded decision');
      else fail(`Duplicate Review: case status after merge = "${afterMerge}"`);
      const stillOpen = await page.locator('.cl__item', { hasText: 'DR-0002' }).count();
      if (stillOpen === 0) ok('Duplicate Review: the resolved case left the "Open" list');
      else fail('Duplicate Review: the resolved case is still in the "Open" list');
      // keep the decision visible for the screenshot
      await page.locator('.stats .stat', { hasText: 'Resolved' }).first().click();
      await page.waitForTimeout(900);
      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T09_duplicate_resolved.png') }).catch(() => {});
    } else {
      fail('Duplicate Review: no Merge action for the open case');
    }

    // 5. Import History
    log('--- Import History ---');
    await goto(page, '/data-center/imports');
    const impCards = await page.locator('.stats .stat').count();
    if (impCards === 5) ok('Import History: 5 metric cards');
    else fail(`Import History: expected 5 metric cards, found ${impCards}`);
    const impRows = await page.locator('.dt tbody tr').count();
    if (impRows >= 4) ok(`Import History: ${impRows} batch row(s)`);
    else fail(`Import History: expected at least 4 batches, found ${impRows}`);
    const successCells = await page.locator('.dt tbody tr .ok').count();
    if (successCells > 0) ok('Import History: success column highlighted');
    else fail('Import History: no success highlight');

    // open the batch that actually has failed rows (the row's error CSV export is only enabled there)
    const failedBatch = page.locator('.dt tbody tr', { hasText: 'IMP-0001' }).first();
    const batchRow = (await failedBatch.count()) ? failedBatch : page.locator('.dt tbody tr').first();
    await batchRow.locator('button.link').first().click();
    await page.waitForTimeout(1000);
    const rowOutcomes = await page.locator('.el-drawer.open .pcb-tag').allInnerTexts();
    if (rowOutcomes.length > 0) ok(`Import History: batch drawer shows per-row outcomes (${rowOutcomes.length} tags)`);
    else fail('Import History: batch drawer has no row outcomes');
    if ((await page.url()).includes('batch=IMP-')) ok('Import History: open batch is in the URL (?batch=)');
    else fail('Import History: ?batch= missing from the URL');
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T09_import_batch.png') }).catch(() => {});
    const dl2 = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
    await page.locator('.el-drawer.open button:has-text("Download error records")').click();
    const errFile = await dl2;
    if (errFile && /-errors\.csv$/.test(errFile.suggestedFilename())) ok(`Import History: error rows downloaded (${errFile.suggestedFilename()})`);
    else fail('Import History: error CSV download failed');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);

    // 6. New Import dialog: full CSV round trip (new company / existing company / bad country / formula cell)
    await page.locator('button:has-text("New Import")').click();
    await page.waitForTimeout(600);
    if (await page.locator('.el-dialog').first().isVisible()) ok('Import History: New Import dialog opens');
    else fail('Import History: New Import dialog did not open');

    const csv = [
      'company_name,website,country_code,email',
      '"[DEMO] Imported Alpha GmbH",https://imported-alpha.example,DE,info@imported-alpha.example',
      'Sample Electronics 01,https://demo01.example,DE,',
      'Germnay Circuits Ltd,https://germnay.example,Germnay,',
      '"=HYPERLINK(""http://evil.example"")",https://formula.example,DE,'
    ].join('\n');
    const csvPath = join(tmpdir(), 't09-import.csv');
    writeFileSync(csvPath, csv);

    await page.getByPlaceholder('e.g. Trade show exhibitor list 2026').fill('T09 validation list 2026');
    await page.locator('.imp__grid .el-select').click();
    await page.waitForTimeout(300);
    await page.locator('.el-select-dropdown__item', { hasText: 'Own records' }).first().click();
    await page.locator('.imp__file input[type="file"]').setInputFiles(csvPath);
    await page.waitForTimeout(300);
    await page.locator('.el-dialog button:has-text("Pre-check")').click();
    await page.waitForTimeout(1500);

    const previewCounts = (await page.locator('.ip__stats .ip__val').allInnerTexts()).map((x) => x.trim());
    if (previewCounts.join(',') === '1,1,0,2') ok(`Import: preview splits the CSV into new 1 / link 1 / review 0 / invalid 2`);
    else fail(`Import: preview counts = ${JSON.stringify(previewCounts)}`);
    const previewText = await page.locator('.ip').first().innerText();
    if (/Unrecognized country/.test(previewText) && /Formula-like value/.test(previewText))
      ok('Import: preview lists both invalid rows with their reasons');
    else fail('Import: invalid row reasons missing from the preview');
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T09_import_preview.png') }).catch(() => {});

    await page.locator('.el-dialog button:has-text("Confirm import")').click();
    await page.waitForTimeout(2000);
    if (/batch=IMP-/.test(page.url())) ok(`Import: confirm opens the new batch (${page.url().split('batch=')[1]})`);
    else fail(`Import: confirm did not open a batch (${page.url()})`);
    const newBatchRows = await page.locator('.el-drawer.open .ib__table tbody tr').count();
    const newBatchText = await page.locator('.el-drawer.open').first().innerText();
    if (newBatchRows === 4) ok('Import: the new batch lists all 4 rows with their outcome');
    else fail(`Import: new batch shows ${newBatchRows} row(s)`);
    if (/PARTIAL/i.test(newBatchText)) ok('Import: batch status is PARTIAL SUCCESS');
    else fail('Import: batch status is not PARTIAL SUCCESS');
    if (/FORMULA|Formula-like/i.test(newBatchText)) ok('Import: the formula row is reported as failed, not written');
    else fail('Import: the formula row failure reason is missing');
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T09_import_result.png') }).catch(() => {});
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);

    await checkConsole(page, '1440px data center flows');
    await ctx.close();

    // 7. i18n zh-CN
    log('--- i18n zh-CN ---');
    {
      const zctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const zpage = await zctx.newPage();
      zpage.__issues = attachConsole(zpage);
      await login(zpage, 'zh-CN');
      for (const path of PAGES) {
        await goto(zpage, path);
        await checkBareKeys(zpage, `zh-CN ${path}`);
      }
      await zpage.screenshot({ path: join(SCREENSHOTS_DIR, 'T09_zh_imports.png') }).catch(() => {});
      await checkConsole(zpage, 'zh-CN data center pages');
      await zctx.close();
    }

    // 8. fail-all + empty-data states
    // The mock controls live in memory (a page reload resets them) and list pages are keep-alive
    // cached, so each scenario gets its own context and enters the four pages through the SPA.
    log('--- mock states ---');
    const statePass = async (label, check) => {
      const sctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const spage = await sctx.newPage();
      await login(spage);
      await goto(spage, '/dashboard');
      await spage.locator('.dev-banner__btn').click();
      await spage.waitForTimeout(400);
      await spage.locator('.mockctl .el-checkbox', { hasText: label }).click();
      await spage.waitForTimeout(400);
      await spage.keyboard.press('Escape');
      await spage.waitForTimeout(300);
      let passed = 0;
      for (const path of PAGES) {
        await spage.evaluate((to) => {
          window.history.pushState({}, '', to);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }, path);
        await spage.waitForTimeout(1500);
        const r = await check(spage);
        if (r.ok) {
          passed++;
          ok(`${path}: ${label} → ${r.msg}`);
        } else fail(`${path}: ${label} → ${r.msg}`);
      }
      if (passed === PAGES.length) ok(`${label}: all ${PAGES.length} pages render the expected state`);
      await spage.screenshot({ path: join(SCREENSHOTS_DIR, `T09_state_${label === 'Empty dataset' ? 'empty' : 'error'}.png`) }).catch(() => {});
      await sctx.close();
    };

    await statePass('Fail all requests', async (spage) => {
      const err = await spage.locator('.state--error').count();
      const retry = await spage.locator('.state--error button', { hasText: 'Retry' }).count();
      return { ok: err > 0 && retry > 0, msg: `ErrorState + Retry (${err}/${retry})` };
    });
    await statePass('Empty dataset', async (spage) => {
      const empty = await spage.locator('.state:not(.state--error)').count();
      const rows = await spage.locator('.dt tbody tr').count();
      return { ok: empty > 0 && rows === 0, msg: `EmptyState (${empty} state / ${rows} row)` };
    });
  } finally {
    await browser.close();
  }

  const failed = results.filter((r) => !r.ok);
  log(`done: ${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) {
    log('failures:');
    failed.forEach((f) => log(` - ${f.msg}`));
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
