/**
 * T11 Browser Validation Script (Playwright headless, Chromium)
 * CRM ②: Contacts · Lead Pipeline · Trade Records · Customer Timeline
 *
 * - Console errors / Vue warnings, horizontal scroll, screenshots (1440 / 1024 / 390)
 * - Contacts: 5 contactability stat cards, Active/Archived, 4 filters, 10 columns, a contact without
 *   an email says "No email", Add Contact asks for the company, import dialog opens
 * - Lead Pipeline: 5 columns, drag & drop changes the status, the "Move to" menu is the keyboard
 *   alternative, REPLIED is not a drop target, a failed save moves the card back, sales stages
 * - Trade Records: connector banner, 5 stats, 6 filters, 11 columns, unlinked filter, record drawer,
 *   link needs evidence
 * - Customer Timeline: recent companies, ?company= selection, stage bar + timeline + category chips
 * - i18n (zh-CN) has no bare keys; fail-all / empty-data states; accessible names
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE_URL = 'http://127.0.0.1:5173';
const SCREENSHOTS_DIR = join(__dirname, '..', 'docs', 'screenshots');
mkdirSync(SCREENSHOTS_DIR, { recursive: true });

const WIDTHS = [1440, 1024, 390];
const PAGES = [
  ['/crm/contacts', 'contacts'],
  ['/crm/pipeline', 'pipeline'],
  ['/crm/trade-records', 'trade-records'],
  ['/crm/timeline', 'timeline']
];
const results = [];

function log(msg) { console.log(`[validate-t11] ${msg}`); }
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
  await page.waitForTimeout(1000);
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
  const bare = [...new Set(text.match(/\b(crm|common)\.[a-z][a-zA-Z.]+/g) || [])];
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

/** Native HTML5 drag & drop between a pipeline card and a column. */
async function dragCardTo(page, cardId, colKey) {
  return page.evaluate(
    ({ cardId, colKey }) => {
      const card = document.querySelector(`.kcard[data-id="${cardId}"]`);
      const col = document.querySelector(`.kcol[data-col="${colKey}"]`);
      if (!card || !col) return false;
      const dt = new DataTransfer();
      const fire = (el, type) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
      fire(card, 'dragstart');
      fire(col, 'dragover');
      fire(col, 'drop');
      fire(card, 'dragend');
      return true;
    },
    { cardId, colKey }
  );
}

async function columnCount(page, colKey) {
  return page.locator(`.kcol[data-col="${colKey}"] .kcard`).count();
}

async function lastToast(page) {
  const el = page.locator('.el-message').last();
  if (!(await el.count())) return '';
  return (await el.innerText()).replace(/\s+/g, ' ').trim();
}

async function openDevBanner(page) {
  await goto(page, '/dashboard');
  await page.locator('.dev-banner__btn').click();
  await page.waitForTimeout(400);
}

async function main() {
  log('Starting T11 CRM browser validation...');
  const browser = await chromium.launch({ headless: true });

  try {
    // 1. widths / console / horizontal scroll
    for (const width of WIDTHS) {
      log(`--- width ${width}px ---`);
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'en-US' });
      const page = await ctx.newPage();
      page.__issues = attachConsole(page);
      await login(page);
      for (const [path, name] of PAGES) {
        await goto(page, path);
        await checkScroll(page, `${width}px ${path}`);
        await page.screenshot({ path: join(SCREENSHOTS_DIR, `T11_${width}_${name}.png`) }).catch(() => {});
      }
      await checkConsole(page, `${width}px T11 pages`);
      await ctx.close();
    }

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.__issues = attachConsole(page);
    await login(page);

    // 2. Contacts
    log('--- Contacts ---');
    await goto(page, '/crm/contacts');
    const cStats = await page.locator('.stats .stat').count();
    if (cStats === 5) ok('Contacts: 5 stat cards (total / contactable / unverified / blocked / no email)');
    else fail(`Contacts: expected 5 stat cards, found ${cStats}`);
    const cPills = await page.locator('.statusbar__pill').count();
    if (cPills === 2) ok('Contacts: Active / Archived switch');
    else fail(`Contacts: expected 2 status pills, found ${cPills}`);
    const cFilters = await page.locator('.filter__field').count();
    if (cFilters === 4) ok('Contacts: 4 filters (keyword, job title, email status, source)');
    else fail(`Contacts: expected 4 filters, found ${cFilters}`);
    const cHeaders = await page.locator('.dt thead th:not(.dt__check)').allInnerTexts();
    if (cHeaders.length === 10) ok(`Contacts: 10 data columns (${cHeaders.map((h) => h.trim()).join(' | ')})`);
    else fail(`Contacts: expected 10 data columns, found ${cHeaders.length}`);
    const cRows = await page.locator('.dt tbody tr').count();
    if (cRows > 0) ok(`Contacts: ${cRows} rows rendered`);
    else fail('Contacts: no rows rendered');
    const totalText = await page.locator('.stats .stat').first().innerText();
    if (/128/.test(totalText)) ok('Contacts: 128 seeded active contacts (same as the prototype)');
    else fail(`Contacts: total card reads "${totalText.replace(/\s+/g, ' ')}"`);
    await checkA11y(page, 'Contacts');

    // No email stat card → filter + "No email" cells
    await page.locator('.stats .stat', { hasText: 'No email' }).first().click();
    await page.waitForTimeout(1100);
    if (/contactability=NO_EMAIL/.test(page.url())) ok('Contacts: the "No email" card filters and is in the URL (?contactability=NO_EMAIL)');
    else fail(`Contacts: contactability filter not in the URL (${page.url()})`);
    const noEmailCells = await page.locator('.dt tbody tr td', { hasText: 'No email' }).count();
    const noEmailRows = await page.locator('.dt tbody tr').count();
    if (noEmailRows > 0 && noEmailCells >= noEmailRows) ok(`Contacts: every filtered row says "No email" (${noEmailRows} rows, addresses are never guessed)`);
    else fail(`Contacts: ${noEmailCells} "No email" cell(s) for ${noEmailRows} row(s)`);
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T11_contacts_no_email.png') }).catch(() => {});

    // Add Contact asks for the company (no preselection on this page)
    await page.locator('.stats .stat').first().click();
    await page.waitForTimeout(900);
    await page.locator('button:has-text("Add Contact")').first().click();
    await page.waitForTimeout(600);
    const cdlg = page.locator('.el-dialog:visible').first();
    if (await cdlg.locator('.company-selector').count()) ok('Contacts: Add Contact asks which company the contact belongs to');
    else fail('Contacts: Add Contact has no company picker');
    await cdlg.locator('button:has-text("Add")').last().click();
    await page.waitForTimeout(500);
    const companyErr = await cdlg.locator('.el-form-item__error').allInnerTexts();
    if (companyErr.some((x) => /company/i.test(x))) ok(`Contacts: saving without a company is rejected ("${companyErr.find((x) => /company/i.test(x))}")`);
    else fail(`Contacts: missing company validation (${JSON.stringify(companyErr)})`);
    await cdlg.locator('button:has-text("Cancel")').click();
    await page.waitForTimeout(400);

    // import dialog
    await page.locator('button:has-text("Import")').first().click();
    await page.waitForTimeout(600);
    const idlg = page.locator('.el-dialog:visible').first();
    const idlgText = (await idlg.innerText()).replace(/\s+/g, ' ');
    if (/Import Contacts/i.test(idlgText) && /company_domain/.test(idlgText)) ok('Contacts: CSV import dialog lists the required columns (company_domain, full_name)');
    else fail(`Contacts: import dialog content = "${idlgText.slice(0, 120)}"`);
    await idlg.locator('button:has-text("Cancel")').first().click();
    await page.waitForTimeout(400);

    // 3. Lead Pipeline
    log('--- Lead Pipeline ---');
    await goto(page, '/crm/pipeline');
    const cols = await page.locator('.kcol').count();
    if (cols === 5) ok('Pipeline: 5 columns (New Lead / Contacted / Replied / Qualified / Disqualified)');
    else fail(`Pipeline: expected 5 columns, found ${cols}`);
    const locked = await page.locator('.kcol--locked[data-col="replied"]').count();
    if (locked === 1) ok('Pipeline: the Replied column is locked (no drop target)');
    else fail('Pipeline: the Replied column is not locked');
    const cardCount = await page.locator('.kcard').count();
    if (cardCount > 0) ok(`Pipeline: ${cardCount} cards rendered`);
    else fail('Pipeline: no cards');
    const salesTags = await page.locator('.sales__row .pcb-tag').count();
    if (salesTags === 5) ok('Pipeline: sales-stage summary (INTERESTED / QUOTATION / SAMPLE / NEGOTIATION / WON)');
    else fail(`Pipeline: expected 5 sales tags, found ${salesTags}`);
    await checkA11y(page, 'Pipeline');

    // drag & drop: first card of New Lead → Contacted
    const dragCard = page.locator('.kcol[data-col="newLead"] .kcard').first();
    const dragId = await dragCard.getAttribute('data-id');
    const beforeContacted = await columnCount(page, 'contacted');
    const beforeNew = await columnCount(page, 'newLead');
    await dragCardTo(page, dragId, 'contacted');
    await page.waitForTimeout(1600);
    const afterContacted = await columnCount(page, 'contacted');
    const afterNew = await columnCount(page, 'newLead');
    if (afterContacted === beforeContacted + 1 && afterNew === beforeNew - 1) ok(`Pipeline: drag & drop moved ${dragId} to Contacted (${beforeContacted}→${afterContacted})`);
    else fail(`Pipeline: drag & drop did not move the card (contacted ${beforeContacted}→${afterContacted}, new ${beforeNew}→${afterNew})`);
    const dropToast = await lastToast(page);
    if (/Contacted|New Lead/i.test(dropToast)) ok(`Pipeline: the move is saved immediately ("${dropToast}")`);
    else fail(`Pipeline: no save toast after the drop ("${dropToast}")`);

    // REPLIED is not a drop target
    const beforeReplied = await columnCount(page, 'replied');
    await dragCardTo(page, dragId, 'replied');
    await page.waitForTimeout(1200);
    if ((await columnCount(page, 'replied')) === beforeReplied) ok('Pipeline: dropping on Replied does not change the status');
    else fail('Pipeline: a card was dropped on the Replied column');

    // keyboard alternative to dragging: a native select (Tab / arrow keys / Enter)
    const moveCard = page.locator(`.kcard[data-id="${dragId}"]`);
    const moveSelect = moveCard.locator('select.move-select');
    const moveOptions = await moveSelect.locator('option').evaluateAll((els) =>
      els.map((e) => `${e.value}:${e.disabled ? 'off' : 'on'}`)
    );
    if (moveOptions.includes('replied:off')) ok('Pipeline: "Move to" offers the stages but keeps Replied disabled');
    else fail(`Pipeline: Replied is selectable in the move menu (${moveOptions.join(', ')})`);
    await moveSelect.focus();
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(1800);
    const backToNew = await columnCount(page, 'newLead');
    if (backToNew === beforeNew) ok('Pipeline: the keyboard move (arrow keys on the focused menu) put the card back in New Lead');
    else fail(`Pipeline: keyboard move left ${backToNew} card(s) in New Lead (expected ${beforeNew})`);

    // a failed save moves the card back (fail only the next request, so the board stays loaded)
    await page.locator('.dev-banner__btn').click();
    await page.waitForTimeout(400);
    await page.locator('.mockctl button:has-text("Fail next request only")').click();
    await page.waitForTimeout(400);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const beforeFail = await columnCount(page, 'qualified');
    const target = await page.locator('.kcol[data-col="newLead"] .kcard').first().getAttribute('data-id');
    await dragCardTo(page, target, 'qualified');
    await page.waitForTimeout(2000);
    const afterFail = await columnCount(page, 'qualified');
    const rollbackToast = await lastToast(page);
    if (afterFail === beforeFail) ok('Pipeline: a failed save moves the card back to its column');
    else fail(`Pipeline: card stayed in Qualified after a failed save (${beforeFail}→${afterFail})`);
    if (/moved back|Not saved/i.test(rollbackToast)) ok(`Pipeline: the rollback is explained ("${rollbackToast}")`);
    else fail(`Pipeline: no rollback message ("${rollbackToast}")`);
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T11_pipeline.png') }).catch(() => {});

    // 4. Trade Records
    log('--- Trade Records ---');
    await goto(page, '/crm/trade-records');
    const tStats = await page.locator('.stats .stat').count();
    if (tStats === 5) ok('Trade Records: 5 stat cards (total / linked / unlinked / PCB HS 8534 / unknown value)');
    else fail(`Trade Records: expected 5 stat cards, found ${tStats}`);
    const tBanner = await page.locator('.el-alert').first().innerText();
    if (/NOT_CONFIGURED/.test(tBanner) && /currenc/i.test(tBanner)) ok('Trade Records: connector + currency banner rendered');
    else fail(`Trade Records: banner = "${tBanner.replace(/\s+/g, ' ').slice(0, 120)}"`);
    const tFilters = await page.locator('.filter__field').count();
    if (tFilters === 6) ok('Trade Records: 6 filters (keyword, HS, country, evidence, link, date)');
    else fail(`Trade Records: expected 6 filters, found ${tFilters}`);
    const tHeaders = await page.locator('.dt thead th:not(.dt__check)').allInnerTexts();
    if (tHeaders.length === 11) ok(`Trade Records: 11 data columns (${tHeaders.map((h) => h.trim()).join(' | ')})`);
    else fail(`Trade Records: expected 11 data columns, found ${tHeaders.length}`);
    const totalCard = await page.locator('.stats .stat').first().innerText();
    if (/114/.test(totalCard)) ok('Trade Records: 114 seeded records (same as the prototype)');
    else fail(`Trade Records: total card reads "${totalCard.replace(/\s+/g, ' ')}"`);
    const unlinkedCard = await page.locator('.stats .stat', { hasText: 'Unlinked' }).first().innerText();
    if (/6/.test(unlinkedCard)) ok('Trade Records: 6 unlinked records need a manual decision');
    else fail(`Trade Records: unlinked card reads "${unlinkedCard.replace(/\s+/g, ' ')}"`);
    await checkA11y(page, 'Trade Records');

    await page.locator('.stats .stat', { hasText: 'Unlinked' }).first().click();
    await page.waitForTimeout(1100);
    if (/link=UNLINKED/.test(page.url())) ok('Trade Records: the Unlinked card filters and is in the URL (?link=UNLINKED)');
    else fail(`Trade Records: link filter not in the URL (${page.url()})`);
    const unlinkedRows = await page.locator('.dt tbody tr').count();
    if (unlinkedRows === 6) ok('Trade Records: the filter returns the 6 unlinked rows');
    else fail(`Trade Records: ${unlinkedRows} row(s) for link=UNLINKED`);
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T11_trade_unlinked.png') }).catch(() => {});

    // record drawer
    await page.locator('.dt tbody tr').first().locator('button:has-text("View")').click();
    await page.waitForTimeout(1000);
    const drawer = page.locator('.el-drawer:visible').first();
    if (await drawer.count()) ok('Trade Records: the record drawer opens');
    else fail('Trade Records: drawer did not open');
    const drawerText = (await drawer.innerText()).replace(/\s+/g, ' ');
    if (/HS code/i.test(drawerText) && /Demo sample record/i.test(drawerText)) ok('Trade Records: drawer shows the record and its demo/HS caveat');
    else fail(`Trade Records: drawer content = "${drawerText.slice(0, 120)}"`);
    await drawer.locator('button:has-text("Link to company")').click();
    await page.waitForTimeout(700);
    const ldlg = page.locator('.el-dialog:visible').first();
    if (/never linked by name alone/i.test((await ldlg.innerText()).replace(/\s+/g, ' '))) ok('Trade Records: the link dialog states that a name alone is never enough');
    else fail('Trade Records: link dialog evidence note missing');
    await ldlg.locator('.el-dialog__footer button').last().click();
    await page.waitForTimeout(600);
    const linkErr = await ldlg.locator('.el-form-item__error').allInnerTexts();
    if (linkErr.length > 0) ok(`Trade Records: linking without company / evidence is rejected ("${linkErr[0]}")`);
    else fail('Trade Records: the link dialog accepted an empty form');
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T11_trade_link.png') }).catch(() => {});
    await ldlg.locator('button:has-text("Cancel")').click();
    await page.waitForTimeout(400);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);

    // 5. Customer Timeline
    log('--- Customer Timeline ---');
    await goto(page, '/crm/timeline');
    const recent = await page.locator('.recent__item').count();
    if (recent === 8) ok('Timeline: 8 recently updated companies');
    else fail(`Timeline: expected 8 recent companies, found ${recent}`);
    await page.locator('.recent__item').first().click();
    await page.waitForTimeout(1600);
    if (/company=\d+/.test(page.url())) ok('Timeline: the selected company is in the URL (?company=)');
    else fail(`Timeline: company not in the URL (${page.url()})`);
    const stageSteps = await page.locator('.stage__step').count();
    if (stageSteps > 0) ok(`Timeline: stage bar rendered (${stageSteps} stages)`);
    else fail('Timeline: stage bar missing');
    const chips = await page.locator('.chips .chip').count();
    const events = await page.locator('.tl .ev').count();
    if (chips >= 2 && events > 0) ok(`Timeline: ${chips} category chips + ${events} events`);
    else fail(`Timeline: ${chips} chip(s), ${events} event(s)`);
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T11_timeline_company.png') }).catch(() => {});
    await page.locator('button:has-text("Clear")').first().click();
    await page.waitForTimeout(1200);
    if ((await page.locator('.recent__item').count()) === 8) ok('Timeline: Clear returns to the recent list');
    else fail('Timeline: Clear did not return to the recent list');

    await checkConsole(page, '1440px T11 flows');
    await ctx.close();

    // 6. i18n zh-CN
    log('--- i18n zh-CN ---');
    {
      const zctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const zpage = await zctx.newPage();
      zpage.__issues = attachConsole(zpage);
      await login(zpage, 'zh-CN');
      for (const [path, name] of PAGES) {
        await goto(zpage, path);
        await checkBareKeys(zpage, `zh-CN ${name}`);
      }
      await zpage.locator('.recent__item').first().click().catch(() => {});
      await zpage.waitForTimeout(1400);
      await checkBareKeys(zpage, 'zh-CN timeline company');
      await zpage.screenshot({ path: join(SCREENSHOTS_DIR, 'T11_zh.png') }).catch(() => {});
      await checkConsole(zpage, 'zh-CN T11 pages');
      await zctx.close();
    }

    // 7. fail-all / empty dataset on the three list pages
    log('--- mock states ---');
    const statePass = async (label, paths, check) => {
      const sctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const spage = await sctx.newPage();
      await login(spage);
      await openDevBanner(spage);
      await spage.locator('.mockctl .el-checkbox', { hasText: label }).click();
      await spage.waitForTimeout(400);
      await spage.keyboard.press('Escape');
      await spage.waitForTimeout(300);
      for (const path of paths) {
        await spage.evaluate((to) => {
          window.history.pushState({}, '', to);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }, path);
        await spage.waitForTimeout(1800);
        const res = await check(spage);
        if (res.ok) ok(`${path}: ${label} → ${res.msg}`);
        else fail(`${path}: ${label} → ${res.msg}`);
      }
      await spage.screenshot({ path: join(SCREENSHOTS_DIR, `T11_state_${label === 'Empty dataset' ? 'empty' : 'error'}.png`) }).catch(() => {});
      await sctx.close();
    };

    const listPaths = ['/crm/contacts', '/crm/trade-records', '/crm/pipeline', '/crm/timeline'];
    await statePass('Fail all requests', listPaths, async (spage) => {
      const err = await spage.locator('.state--error').count();
      const retry = await spage.locator('.state--error button', { hasText: 'Retry' }).count();
      return { ok: err > 0 && retry > 0, msg: `ErrorState + Retry (${err}/${retry})` };
    });
    await statePass('Empty dataset', listPaths, async (spage) => {
      const empty = await spage.locator('.state:not(.state--error)').count();
      const rows = await spage.locator('.dt tbody tr').count();
      const cards = await spage.locator('.kcard, .recent__item').count();
      return { ok: empty > 0 && rows === 0 && cards === 0, msg: `EmptyState (${empty} state / ${rows} row / ${cards} card)` };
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
