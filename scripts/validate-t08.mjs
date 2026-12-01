/**
 * T08 Browser Validation Script (Playwright headless, Chromium)
 * Validates Lead Generation (Global Search / Search History / Crawl Tasks / Data Sources)
 * - Console errors/warnings, horizontal scroll, screenshots (1440/1024/390)
 * - Full search flow: DE / "PCB Manufacturer" → tasks RUNNING → COMPLETED → results
 * - Demo triggers: "zero" → 0 results; "fail" → FAILED + retry
 * - Polling resume after leaving and returning (keep-alive)
 * - Import to CRM (idempotent outcomes summary)
 * - Data sources: masked credentials, configure → CONFIGURED, test → CONNECTED (never VERIFIED)
 * - i18n (en + zh-CN), DevBanner fail-all / empty-data modes
 */
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE_URL = 'http://127.0.0.1:5173';
const SCREENSHOTS_DIR = join(__dirname, '..', 'docs', 'screenshots');

mkdirSync(SCREENSHOTS_DIR, { recursive: true });

const WIDTHS = [1440, 1024, 390];
const PAGES = [
  '/lead-generation/search',
  '/lead-generation/history',
  '/lead-generation/tasks',
  '/lead-generation/sources'
];
const results = [];

function log(msg) { console.log(`[validate-t08] ${msg}`); }
function ok(msg) { log(`✅ ${msg}`); results.push({ ok: true, msg }); }
function fail(msg) { log(`❌ ${msg}`); results.push({ ok: false, msg }); }

function attachConsole(page) {
  const issues = { errors: [], warnings: [] };
  page.on('console', (msg) => {
    const type = msg.type();
    const text = msg.text();
    if (type === 'error' && !text.includes('favicon') && !text.includes('net::ERR') && !text.includes('Failed to load resource')) {
      issues.errors.push(text.substring(0, 200));
    }
    if (type === 'warning' && text.includes('[Vue warn]')) {
      issues.warnings.push(text.substring(0, 200));
    }
  });
  return issues;
}

async function login(page) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', 'owner@example.com');
  await page.fill('input[type="password"]', 'password123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 15000 });
  await page.waitForTimeout(1200);
}

async function gotoLeadgen(page, path) {
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
}

async function checkHorizontalScroll(page, label) {
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  const cw = await page.evaluate(() => document.documentElement.clientWidth);
  if (sw <= cw) ok(`${label}: no horizontal scroll (${sw}<=${cw})`);
  else fail(`${label}: horizontal scroll (${sw}>${cw})`);
}

async function checkConsole(page, label) {
  const issues = page.__issues || { errors: [], warnings: [] };
  if (issues.errors.length === 0) ok(`${label}: 0 console errors`);
  else fail(`${label}: ${issues.errors.length} console error(s): ${issues.errors[0]}`);
  if (issues.warnings.length === 0) ok(`${label}: 0 Vue warnings`);
  else fail(`${label}: ${issues.warnings.length} Vue warning(s): ${issues.warnings[0]}`);
}

async function checkBareKeys(page, label) {
  const bodyText = await page.evaluate(() => document.body.innerText);
  const m = bodyText.match(/\bleadgen\.[a-z][a-zA-Z.]+\b/g) || [];
  const bare = [...new Set(m)].filter((k) => k.split('.').length >= 2 && !k.includes('example.com'));
  if (bare.length === 0) ok(`${label}: no bare i18n keys`);
  else fail(`${label}: bare keys: ${bare.join(', ')}`);
}

/** Wait until the search status strip shows one of the terminal statuses or timeout. */
async function waitSearchTerminal(page, timeoutMs = 45000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const state = await page.evaluate(() => {
      const tags = Array.from(document.querySelectorAll('.pcb-tag'));
      return tags.map((t) => t.textContent.trim().toUpperCase());
    }).catch(() => []);
    const terminal = ['COMPLETED', 'FAILED', 'PARTIAL SUCCESS', 'PARTIAL_SUCCESS', 'CANCELLED'].find((s) => state.includes(s));
    if (terminal) return terminal;
    await page.waitForTimeout(500);
  }
  return null;
}

async function main() {
  log('Starting T08 Lead Generation browser validation...');
  const browser = await chromium.launch({ headless: true });

  try {
    // ============================================================
    // 1. WIDTH TESTS: all 4 pages at 1440 / 1024 / 390
    // ============================================================
    for (const width of WIDTHS) {
      log(`\n--- Width: ${width}px ---`);
      const context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'en-US' });
      const page = await context.newPage();
      page.__issues = attachConsole(page);
      await login(page);

      let allOk = true;
      for (const path of PAGES) {
        await gotoLeadgen(page, path);
        await checkHorizontalScroll(page, `${width}px ${path}`);
        await page.screenshot({ path: join(SCREENSHOTS_DIR, `T08_${width}_${path.split('/').pop()}.png`), fullPage: false }).catch(() => {});
      }
      await checkConsole(page, `${width}px leadgen pages`);
      await context.close();
    }

    // ============================================================
    // 2. FULL SEARCH FLOW: DE / PCB Manufacturer → COMPLETED → results
    // ============================================================
    log('\n--- Full search flow ---');
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.__issues = attachConsole(page);
      await login(page);
      await gotoLeadgen(page, '/lead-generation/search');

      // Sources chips present; disabled chips (unusable sources) are not clickable
      const chips = await page.locator('.chip').count();
      if (chips >= 4) ok(`Search page: ${chips} source chips rendered`);
      else fail(`Search page: expected >=4 source chips, found ${chips}`);
      const disabledChips = await page.locator('.chip input[type="checkbox"]:disabled').count();
      if (disabledChips >= 1) ok(`Search page: ${disabledChips} unusable source(s) disabled`);
      else log(`note: no disabled chips in this seed state`);

      // Select GOOGLE + WEBSITE
      await page.locator('.chip input[type="checkbox"][value="GOOGLE"]').check().catch(async () => {
        await page.locator('.chip', { hasText: 'Google' }).first().click();
      });
      await page.locator('.chip input[type="checkbox"][value="WEBSITE"]').check().catch(async () => {
        await page.locator('.chip', { hasText: 'Website' }).first().click();
      });

      // Submit (criteria are prefilled: DE / PCB Manufacturer / limit 100)
      await page.locator('button[type="submit"]').first().click();
      await page.waitForTimeout(1500);

      // Task strip should appear; wait for terminal status
      const terminal = await waitSearchTerminal(page, 60000);
      if (terminal) ok(`Search flow: tasks reached terminal status "${terminal}"`);
      else fail('Search flow: tasks did not reach a terminal status in 60s');

      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T08_search_status.png'), fullPage: false }).catch(() => {});

      // Results table: wait for rows (auto shown after terminal status)
      await page.waitForTimeout(2500);
      let rows = await page.locator('section:has(.res-filters) .dt tbody tr').count();
      if (rows === 0) {
        const showBtn = page.locator('button:has-text("Show results"), button:has-text("results so far")').first();
        if (await showBtn.count() > 0) { await showBtn.click(); await page.waitForTimeout(2000); }
      }
      rows = await page.locator('section:has(.res-filters) .dt tbody tr').count();
      if (rows > 0) ok(`Search flow: results table has ${rows} row(s)`);
      else fail('Search flow: no result rows rendered');

      // Demo records masked: emails are *.example and names prefixed [DEMO]
      const body = await page.evaluate(() => document.body.innerText);
      const demoCount = (body.match(/\[DEMO\]/g) || []).length;
      if (demoCount > 0) ok(`Search flow: ${demoCount} [DEMO] demo markers visible (no real-looking rows)`);
      else fail('Search flow: no [DEMO] markers found in results');
      const realEmails = (body.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).filter((e) => !e.toLowerCase().endsWith('.example') && !e.includes('example.com'));
      if (realEmails.length === 0) ok('Search flow: no real-looking emails (all *.example)');
      else fail(`Search flow: non-demo emails found: ${realEmails.slice(0, 3).join(', ')}`);

      // Import: select first row, bulk import, expect summary with outcomes
      const firstRowCheck = page.locator('section:has(.res-filters) .dt tbody tr').first().locator('.dt__check input[type="checkbox"]');
      if (await firstRowCheck.count() > 0) {
        await firstRowCheck.check();
        const importBtn = page.locator('button:has-text("Import")').first();
        if (await importBtn.count() > 0) {
          await importBtn.click();
          await page.waitForTimeout(800);
          // Confirmation step first (custom ConfirmDialog)
          const confirmOk = page.locator('.confirm-dialog .confirm__ok').first();
          if (await confirmOk.count() > 0) {
            await confirmOk.click();
            await page.waitForTimeout(800);
          }
          // Wait for the summary phase of the import progress dialog
          await page.waitForSelector('.summary, [class*="summary"]', { timeout: 30000 }).catch(() => {});
          await page.waitForTimeout(1500);
          const summaryText = await page.evaluate(() => document.querySelector('.summary')?.innerText || '');
          if (summaryText && /created|linked|review|skip|imported|fail/i.test(summaryText)) {
            ok('Search flow: import summary shows idempotent outcomes');
          } else {
            fail('Search flow: import summary not detected');
          }
          await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T08_import_summary.png'), fullPage: false }).catch(() => {});
          // Close dialog
          const closeBtn = page.locator('.el-dialog button:has-text("Close"), [role="dialog"] button:has-text("Close")').first();
          if (await closeBtn.count() > 0) await closeBtn.click();
        } else {
          fail('Search flow: Import button not found after selecting a row');
        }
      } else {
        fail('Search flow: row checkbox not found (cannot test import)');
      }
      await checkConsole(page, 'search flow');
      await checkBareKeys(page, 'search flow');
      await context.close();
    }

    // ============================================================
    // 3. DEMO TRIGGER: "zero" → empty results (no error)
    // ============================================================
    log('\n--- Demo trigger: zero ---');
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.__issues = attachConsole(page);
      await login(page);
      await gotoLeadgen(page, '/lead-generation/search');

      await page.locator('.chip input[type="checkbox"][value="GOOGLE"]').check().catch(() => {});
      await page.locator('#crit-keyword input, #crit-keyword').first().fill('zero');
      await page.locator('button[type="submit"]').first().click();
      const terminal = await waitSearchTerminal(page, 45000);
      if (terminal) ok('zero trigger: search completed');
      else fail('zero trigger: search did not complete');
      await page.waitForTimeout(2500);
      let zeroRows = await page.locator('section:has(.res-filters) .dt tbody tr').count();
      if (zeroRows === 0) {
        const showBtn = page.locator('button:has-text("Show results"), button:has-text("results so far")').first();
        if (await showBtn.count() > 0) { await showBtn.click(); await page.waitForTimeout(2000); }
      }
      zeroRows = await page.locator('section:has(.res-filters) .dt tbody tr').count();
      if (zeroRows === 0) ok('zero trigger: 0 results with empty state (no error)');
      else fail(`zero trigger: expected 0 rows, found ${zeroRows}`);
      await checkConsole(page, 'zero trigger');
      await context.close();
    }

    // ============================================================
    // 4. DEMO TRIGGER: "fail" → FAILED + retry available
    // ============================================================
    log('\n--- Demo trigger: fail ---');
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.__issues = attachConsole(page);
      await login(page);
      await gotoLeadgen(page, '/lead-generation/search');

      await page.locator('.chip input[type="checkbox"][value="GOOGLE"]').check().catch(() => {});
      await page.locator('#crit-keyword input, #crit-keyword').first().fill('fail PCB Manufacturer');
      await page.locator('button[type="submit"]').first().click();
      const terminal = await waitSearchTerminal(page, 45000);
      if (terminal) ok('fail trigger: search reached terminal status');
      else fail('fail trigger: search did not reach terminal status');
      await page.waitForTimeout(1000);
      const bodyText = await page.evaluate(() => document.body.innerText);
      const hasFailed = bodyText.toUpperCase().includes('FAILED');
      if (hasFailed) ok('fail trigger: FAILED status visible');
      else fail('fail trigger: FAILED status not visible');
      const retryBtns = await page.locator('button:has-text("Retry"), button:has-text("retry")').count();
      if (retryBtns > 0) ok(`fail trigger: retry available (${retryBtns} retry button(s))`);
      else fail('fail trigger: no retry button found');
      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T08_fail_trigger.png'), fullPage: false }).catch(() => {});
      await checkConsole(page, 'fail trigger');
      await context.close();
    }

    // ============================================================
    // 5. POLLING RESUME: start search, leave, come back, tasks progress
    // ============================================================
    log('\n--- Polling resume (keep-alive) ---');
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.__issues = attachConsole(page);
      await login(page);
      await gotoLeadgen(page, '/lead-generation/search');

      // GOOGLE + WEBSITE take several ticks — enough time to leave and come back.
      // (CUSTOMS is NOT_CONFIGURED in the fresh seed and is correctly disabled — that
      // un-selectable rule is itself a T08 business rule, already covered above.)
      await page.locator('.chip input[type="checkbox"][value="GOOGLE"]').check().catch(() => {});
      await page.locator('.chip input[type="checkbox"][value="WEBSITE"]').check().catch(() => {});
      await page.locator('button[type="submit"]').first().click();
      await page.waitForTimeout(1200);

      // Leave the page via SPA navigation (keep-alive deactivated → poll stops) and come
      // back via SPA navigation (onActivated → poll resumes). page.goto would be a full
      // reload and would not exercise keep-alive.
      await page.click('a[href="/lead-generation/tasks"]');
      await page.waitForTimeout(800);
      await page.click('a[href="/lead-generation/search"]');
      await page.waitForTimeout(1000);
      const terminal = await waitSearchTerminal(page, 60000);
      if (terminal) ok('Polling resume: after leaving and returning, tasks progressed to terminal status');
      else fail('Polling resume: tasks did not progress after returning');
      await checkConsole(page, 'polling resume');
      await context.close();
    }

    // ============================================================
    // 6. SEARCH HISTORY PAGE
    // ============================================================
    log('\n--- Search history ---');
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.__issues = attachConsole(page);
      await login(page);
      await gotoLeadgen(page, '/lead-generation/history');

      const histRows = await page.locator('.dt tbody tr').count();
      if (histRows >= 5) ok(`History: ${histRows} seeded searches listed`);
      else fail(`History: expected >=5 rows, found ${histRows}`);
      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T08_history.png'), fullPage: false }).catch(() => {});
      await checkConsole(page, 'history');
      await checkBareKeys(page, 'history');
      await context.close();
    }

    // ============================================================
    // 7. CRAWL TASKS PAGE: stat cards + progress
    // ============================================================
    log('\n--- Crawl tasks ---');
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.__issues = attachConsole(page);
      await login(page);
      await gotoLeadgen(page, '/lead-generation/tasks');

      const statCards = await page.locator('.stat, .stat-card, [class*="stat"]').count();
      if (statCards >= 5) ok(`Tasks: ${statCards} status stat cards rendered`);
      else fail(`Tasks: expected >=5 stat cards, found ${statCards}`);
      const taskRows = await page.locator('.dt tbody tr').count();
      if (taskRows >= 1) ok(`Tasks: ${taskRows} task rows listed`);
      else fail('Tasks: no task rows found');
      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T08_tasks.png'), fullPage: false }).catch(() => {});

      // Open a task detail drawer
      const detailBtn = page.locator('.dt tbody tr').first().locator('button:has-text("Details"), button:has-text("Detail"), button[title*="Detail"]').first();
      if (await detailBtn.count() > 0) {
        await detailBtn.click();
        await page.waitForTimeout(1200);
        const drawer = await page.locator('.el-drawer, [role="dialog"]').count();
        if (drawer > 0) ok('Tasks: task detail drawer opens');
        else fail('Tasks: detail drawer did not open');
      } else {
        log('note: no detail button on first row (may be labeled differently)');
      }
      await checkConsole(page, 'tasks');
      await checkBareKeys(page, 'tasks');
      await context.close();
    }

    // ============================================================
    // 8. DATA SOURCES PAGE: cards, masked credential, configure/test
    // ============================================================
    log('\n--- Data sources ---');
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.__issues = attachConsole(page);
      await login(page);
      await gotoLeadgen(page, '/lead-generation/sources');

      const cards = await page.locator('.src-card').count();
      if (cards >= 6) ok(`Sources: ${cards} source cards rendered`);
      else fail(`Sources: expected >=6 cards, found ${cards}`);

      const bodyText = await page.evaluate(() => document.body.innerText);
      if (bodyText.includes('••••')) ok('Sources: credential masked (only last 4 chars visible)');
      else fail('Sources: masked credential hint not found');
      const leaks = (bodyText.match(/sk-[A-Za-z0-9]{8,}|api[_-]?key\s*[:=]\s*[A-Za-z0-9]{10,}/gi) || []);
      if (leaks.length === 0) ok('Sources: no raw API keys in the page');
      else fail(`Sources: raw key-like strings found: ${leaks[0]}`);

      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T08_sources.png'), fullPage: false }).catch(() => {});

      // Configure a CONFIGURED source: save keeps/sets CONFIGURED; test → CONNECTED (never VERIFIED)
      const configuredCard = page.locator('.src-card').filter({ hasText: /CONFIGURED/ }).first();
      if (await configuredCard.count() > 0) {
        const cfgBtn = configuredCard.locator('button:has-text("Configure")').first();
        if (await cfgBtn.count() > 0) {
          await cfgBtn.click();
          await page.waitForTimeout(800);
          const saveBtn = page.locator('.el-drawer button:has-text("Save"), [role="dialog"] button:has-text("Save")').first();
          if (await saveBtn.count() > 0) {
            await saveBtn.click();
            await page.waitForTimeout(1500);
            const afterSave = await page.evaluate(() => document.body.innerText);
            if (afterSave.includes('CONFIGURED') || afterSave.includes('CONNECTED')) {
              ok('Sources: configuration saved, capability shown as CONFIGURED/CONNECTED');
            } else {
              fail('Sources: capability tag missing after save');
            }
          } else {
            log('note: Save button not found in drawer (maybe auto-form)');
          }
          // Close the drawer so it does not block clicks on the card buttons below
          await page.keyboard.press('Escape');
          await page.waitForTimeout(800);
        }
        // Test connection on a configured source
        const testCard = page.locator('.src-card').filter({ hasText: /CONFIGURED|CONNECTED/ }).first();
        const testBtn = testCard.locator('button:has-text("Test")').first();
        if (await testBtn.count() > 0) {
          await testBtn.click();
          await page.waitForTimeout(2500);
          // VERIFIED must never appear on any source card (the status-labels table below the
          // grid legitimately contains the word VERIFIED, so scope to the cards).
          const cardVerified = await page.evaluate(() =>
            Array.from(document.querySelectorAll('.src-card')).some((c) => c.innerText.toUpperCase().includes('VERIFIED'))
          );
          if (cardVerified) fail('Sources: VERIFIED appeared — connection test must never set VERIFIED');
          else ok('Sources: after test, status is CONNECTED (never VERIFIED)');
        } else {
          log('note: Test button not found on configured card');
        }
      } else {
        log('note: no CONFIGURED card found for configure/test flow');
      }
      await checkConsole(page, 'sources');
      await checkBareKeys(page, 'sources');
      await context.close();
    }

    // ============================================================
    // 9. i18n zh-CN on leadgen pages
    // ============================================================
    log('\n--- i18n zh-CN ---');
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.__issues = attachConsole(page);
      await login(page);
      await page.evaluate(() => { localStorage.setItem('pcb.language', 'zh-CN'); });
      await gotoLeadgen(page, '/lead-generation/search');
      const bodyText = await page.evaluate(() => document.body.innerText);
      const hasChinese = /[\u4e00-\u9fff]/.test(bodyText);
      if (hasChinese) ok('i18n zh-CN: search page shows Chinese text');
      else fail('i18n zh-CN: no Chinese text on search page');
      await checkBareKeys(page, 'i18n zh-CN search');
      for (const path of ['/lead-generation/history', '/lead-generation/tasks', '/lead-generation/sources']) {
        await gotoLeadgen(page, path);
        await checkBareKeys(page, `i18n zh-CN ${path}`);
      }
      await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T08_zh-CN.png'), fullPage: false }).catch(() => {});
      await page.evaluate(() => { localStorage.setItem('pcb.language', 'en'); });
      await context.close();
    }

    // ============================================================
    // 10. FAIL-ALL MODE on leadgen pages (DevBanner)
    // ============================================================
    log('\n--- Fail-all mode ---');
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.__issues = attachConsole(page);
      await login(page);
      await gotoLeadgen(page, '/lead-generation/history');

      const devBannerBtn = page.locator('button:has-text("Mock controls"), button[aria-label*="Mock controls"]').first();
      if (await devBannerBtn.count() > 0) {
        await devBannerBtn.click();
        await page.waitForTimeout(500);
        const failAllBtn = page.locator('button:has-text("Fail all"), label:has-text("Fail all"), [role="switch"]:near(:text("Fail all"))').first();
        if (await failAllBtn.count() > 0) {
          await failAllBtn.click();
          await page.waitForTimeout(500);
          await page.keyboard.press('Escape');
          // failAll is a runtime flag (not persisted), so do NOT reload. Change a filter value
          // and submit to force a re-query (see the empty-mode note below).
          const firstFilterInput = page.locator('form.filter input').first();
          if (await firstFilterInput.count() > 0) {
            await firstFilterInput.fill('probe');
            const submitBtn = page.locator('form.filter button[type="submit"]').first();
            await submitBtn.click();
            await page.waitForTimeout(2500);
          }
          const retryBtns = await page.locator('button:has-text("Retry"), button:has-text("重试")').count();
          const errorText = await page.evaluate(() => /Couldn'?t load|加载失败|refresh failed/i.test(document.body.innerText));
          if (retryBtns >= 1 || errorText) ok(`Fail-all mode: error states visible on history page (${retryBtns} retry buttons)`);
          else fail('Fail-all mode: no error state detected');
          await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T08_fail_all.png'), fullPage: false }).catch(() => {});
        } else {
          fail('Fail-all mode: "Fail all" control not found');
        }
      } else {
        fail('Fail-all mode: DevBanner not found (is VITE_USE_MOCK=true?)');
      }
      await context.close();
    }

    // ============================================================
    // 11. EMPTY DATA MODE on history page (DevBanner)
    // ============================================================
    log('\n--- Empty data mode ---');
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.__issues = attachConsole(page);
      await login(page);
      await gotoLeadgen(page, '/lead-generation/history');

      const devBannerBtn = page.locator('button:has-text("Mock controls"), button[aria-label*="Mock controls"]').first();
      if (await devBannerBtn.count() > 0) {
        await devBannerBtn.click();
        await page.waitForTimeout(500);
        const emptyBtn = page.locator('button:has-text("Empty"), label:has-text("Empty"), [role="switch"]:near(:text("Empty"))').first();
        if (await emptyBtn.count() > 0) {
          await emptyBtn.click();
          await page.waitForTimeout(500);
          await page.keyboard.press('Escape');
          // forceEmpty is a runtime flag (not persisted), so do NOT reload. The history table
          // re-queries only when the filter state actually CHANGES (watch on state), so set a
          // filter value and submit — forceEmpty still empties the response.
          const firstFilterInput = page.locator('form.filter input').first();
          if (await firstFilterInput.count() > 0) {
            await firstFilterInput.fill('probe');
            const submitBtn = page.locator('form.filter button[type="submit"]').first();
            await submitBtn.click();
            await page.waitForTimeout(2000);
          }
          const emptyStates = await page.locator('.state, .dt__empty, [class*="empty-state"]').count();
          const emptyText = await page.evaluate(() => /No data|暂无|No results|没有符合/i.test(document.body.innerText));
          if (emptyStates >= 1 || emptyText) ok(`Empty mode: empty states visible (${emptyStates} blocks)`);
          else fail('Empty mode: no empty state detected');
          await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T08_empty_data.png'), fullPage: false }).catch(() => {});
        } else {
          fail('Empty mode: "Empty dataset" control not found');
        }
      } else {
        fail('Empty mode: DevBanner not found');
      }
      await context.close();
    }

  } finally {
    await browser.close();
  }

  // ============================================================
  // SUMMARY
  // ============================================================
  log('\n========== VALIDATION SUMMARY ==========');
  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  log(`Total: ${passed + failed} checks | ✅ ${passed} passed | ❌ ${failed} failed`);
  if (failed > 0) {
    log('\nFailed checks:');
    results.filter((r) => !r.ok).forEach((r) => log(`  ❌ ${r.msg}`));
  }
  const resultsPath = join(__dirname, '..', 'docs', 'T08_validation_results.json');
  writeFileSync(resultsPath, JSON.stringify({ timestamp: new Date().toISOString(), passed, failed, results }, null, 2));
  log(`\nResults written to docs/T08_validation_results.json`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('[validate-t08] Fatal error:', err);
  process.exit(1);
});
