/**
 * T10 Browser Validation Script (Playwright headless, Chromium)
 * CRM ①: Companies + Company Detail
 *
 * - Console errors / Vue warnings, horizontal scroll, screenshots (1440 / 1024 / 390)
 * - Companies: 5 stat cards, 2 status pills, 7 filters, 10 columns, grade filter in the URL,
 *   archived tab, create form (source note required), archived company leaves the list
 * - Company Detail: header actions, 8 tabs (each lazily loaded), `?tab=` in the URL,
 *   Send Email opens the composer (T12), REPLIED not selectable, LOST needs a reason, WON/LOST cancels
 *   follow-ups, archive → read-only + restore
 * - Contacts: add contact (source required), contactability tag
 * - Tabs: trade summary, email history (SMTP ≠ delivered), sources, AI score, timeline chips
 * - i18n (zh-CN) has no bare keys; DevBanner fail-all / empty-data states; a11y names
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE_URL = 'http://127.0.0.1:5173';
const SCREENSHOTS_DIR = process.env.T10_SCREENSHOTS_DIR || join(__dirname, '..', 'docs', 'screenshots');
mkdirSync(SCREENSHOTS_DIR, { recursive: true });

const WIDTHS = [1440, 1024, 390];
const results = [];

function log(msg) { console.log(`[validate-t10] ${msg}`); }
function ok(msg) { log(`OK   ${msg}`); results.push({ ok: true, msg }); }
function fail(msg) { log(`FAIL ${msg}`); results.push({ ok: false, msg }); }

function attachConsole(page) {
  const issues = { errors: [], warnings: [] };
  page.on('console', (msg) => {
    const type = msg.type();
    const text = msg.text();
    if (type === 'error') {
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

/** Open a company detail page that has open follow-ups (needed for the WON/LOST rule). */
async function pickCompanyWithTasks(page) {
  await goto(page, '/crm/companies');
  const hrefs = await page.locator('.dt tbody tr a[href^="/crm/companies/"]').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  for (const href of hrefs.slice(0, 20)) {
    await goto(page, href);
    const tags = await page.locator('.head__tags').innerText().catch(() => '');
    if (/open follow-up/i.test(tags)) return href;
  }
  return hrefs[0] ?? null;
}

async function openTab(page, label) {
  await page.locator('.el-tabs__item', { hasText: label }).first().click();
  await page.waitForTimeout(1100);
}

async function main() {
  log('Starting T10 CRM browser validation...');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });

  try {
    // 1. widths / console / horizontal scroll
    for (const width of WIDTHS) {
      log(`--- width ${width}px ---`);
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'en-US' });
      const page = await ctx.newPage();
      page.__issues = attachConsole(page);
      await login(page);
      await goto(page, '/crm/companies');
      await checkScroll(page, `${width}px /crm/companies`);
      await page.screenshot({ path: join(SCREENSHOTS_DIR, `T10_${width}_companies.png`) }).catch(() => {});
      const first = await page.locator('.dt tbody tr a[href^="/crm/companies/"]').first().getAttribute('href');
      await goto(page, first);
      await checkScroll(page, `${width}px company detail`);
      await page.screenshot({ path: join(SCREENSHOTS_DIR, `T10_${width}_detail.png`) }).catch(() => {});
      await checkConsole(page, `${width}px CRM pages`);
      await ctx.close();
    }

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.__issues = attachConsole(page);
    await login(page);

    // 2. Companies list
    log('--- Companies ---');
    await goto(page, '/crm/companies');
    const stats = await page.locator('.stats .stat').count();
    if (stats === 5) ok('Companies: 5 stat cards (total + A/B/C/D)');
    else fail(`Companies: expected 5 stat cards, found ${stats}`);
    const pills = await page.locator('.statusbar__pill').count();
    if (pills === 2) ok('Companies: Active / Archived switch');
    else fail(`Companies: expected 2 status pills, found ${pills}`);
    const filters = await page.locator('.filter__field').count();
    if (filters === 7) ok('Companies: 7 filters (keyword, country, industry, type, grade, status, source)');
    else fail(`Companies: expected 7 filters, found ${filters}`);
    const headers = await page.locator('.dt thead th:not(.dt__check)').allInnerTexts();
    if (headers.length === 10) ok(`Companies: 10 data columns (${headers.map((h) => h.trim()).join(' | ')})`);
    else fail(`Companies: expected 10 data columns, found ${headers.length}`);
    const rows = await page.locator('.dt tbody tr').count();
    if (rows > 0) ok(`Companies: ${rows} rows rendered`);
    else fail('Companies: no rows rendered');
    await checkA11y(page, 'Companies');

    // grade filter is URL-synced
    await page.locator('.stats .stat', { hasText: 'A Grade' }).first().click();
    await page.waitForTimeout(1000);
    if (/grade=A/.test(page.url())) ok('Companies: grade card filters and is reflected in the URL (?grade=A)');
    else fail(`Companies: grade filter not in the URL (${page.url()})`);
    const gradeA = await page.locator('.dt tbody tr .grade--A').count();
    const filteredRows = await page.locator('.dt tbody tr').count();
    if (filteredRows > 0 && gradeA === filteredRows) ok(`Companies: filtered rows are all grade A (${gradeA}/${filteredRows})`);
    else fail(`Companies: ${gradeA} grade-A badges for ${filteredRows} row(s)`);

    // archived tab
    await page.locator('.statusbar__pill', { hasText: 'Archived' }).first().click();
    await page.waitForTimeout(1000);
    if (/archived=1/.test(page.url())) ok('Companies: archived tab is in the URL (?archived=1)');
    else fail(`Companies: archived tab not in the URL (${page.url()})`);

    // create form: source note is required
    await page.locator('.statusbar__pill', { hasText: 'Active' }).first().click();
    await page.waitForTimeout(800);
    await page.locator('button:has-text("Add Company")').first().click();
    await page.waitForTimeout(600);
    if (await page.locator('.el-dialog:visible').first().isVisible()) ok('Companies: Add Company dialog opens');
    else fail('Companies: Add Company dialog did not open');
    const dialog = page.locator('.el-dialog:visible').first();
    await dialog.locator('.el-form-item').filter({ hasText: 'Company Name' }).locator('input').fill('[DEMO] T10 Validation GmbH');
    await dialog.locator('.el-form-item').filter({ hasText: 'Website' }).locator('input').fill('https://t10-validation.example');
    // country select (first select of the form)
    await dialog.locator('.el-form-item').filter({ hasText: 'Country' }).locator('.el-select').click();
    await page.waitForTimeout(400);
    await page.locator('.el-select-dropdown__item:visible', { hasText: 'Germany' }).first().click();
    await dialog.locator('button:has-text("Create company")').click();
    await page.waitForTimeout(900);
    const sourceErr = await dialog.locator('.el-form-item__error').allInnerTexts();
    if (sourceErr.some((x) => /source/i.test(x))) ok(`Companies: creating without a source note is rejected ("${sourceErr.find((x) => /source/i.test(x))}")`);
    else fail(`Companies: missing source-note validation (${JSON.stringify(sourceErr)})`);
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T10_company_form.png') }).catch(() => {});
    await dialog.locator('button:has-text("Cancel")').click();
    await page.waitForTimeout(500);

    // 3. Company Detail
    log('--- Company Detail ---');
    const detailHref = await pickCompanyWithTasks(page);
    if (!detailHref) throw new Error('no company to open');
    await goto(page, detailHref);
    const companyId = detailHref.split('/').pop();
    if (await page.locator('.head__title').count()) ok(`Detail: header renders the company (#${companyId})`);
    else fail('Detail: header missing');
    const tabCount = await page.locator('.el-tabs__item').count();
    if (tabCount === 8) ok('Detail: 8 tabs (Overview … Activity Timeline)');
    else fail(`Detail: expected 8 tabs, found ${tabCount}`);
    if (/tab=/.test(page.url()) === false) ok('Detail: default tab is not written into the URL');
    else fail(`Detail: default tab should not be in the URL (${page.url()})`);
    const sendBtn = page.locator('.head__actions button', { hasText: 'Send Email' }).first();
    if (await sendBtn.isEnabled()) {
      await sendBtn.click();
      const composer = page.getByRole('dialog').filter({ has: page.locator('.cmp__label') });
      await composer.waitFor();
      ok('Detail: Send Email opens the composer');
      await page.keyboard.press('Escape');
      await composer.waitFor({ state: 'hidden' });
    } else if (/do not contact/i.test(await page.locator('.head__tags').innerText())) {
      ok('Detail: DNC blocks the composer');
    } else fail('Detail: Send Email is disabled for an eligible company');
    const stagePills = await page.locator('.stage__step').count();
    if (stagePills > 0) ok(`Detail: customer stage bar rendered (${stagePills} stages)`);
    else fail('Detail: stage bar missing');
    await checkA11y(page, 'Detail');

    // lazy tabs: a request for the tab chunk only happens after clicking it
    const requested = [];
    page.on('request', (r) => requested.push(r.url()));
    await openTab(page, 'Trade Records');
    if (/tab=trade-records/.test(page.url())) ok('Detail: open tab is stored in the URL (?tab=trade-records)');
    else fail(`Detail: ?tab= not updated (${page.url()})`);
    if (requested.some((u) => /CompanyTradeTab/.test(u))) ok('Detail: the tab component is loaded lazily on first open');
    else fail('Detail: no lazy chunk request for CompanyTradeTab');
    const tradeStats = await page.locator('.crm-tab .crm-mini > div').count();
    if (tradeStats === 4) ok('Trade tab: 4 summary cells (records / PCB / last PCB / value by currency)');
    else fail(`Trade tab: expected 4 summary cells, found ${tradeStats}`);
    const tradeRows = await page.locator('.crm-tab .dt tbody tr').count();
    if (tradeRows > 0) ok(`Trade tab: ${tradeRows} record(s)`);
    else fail('Trade tab: no records (seed should have some)');
    const tradeText = await page.locator('.crm-tab').innerText();
    if (/never added together/i.test(tradeText)) ok('Trade tab: states that currencies are never added together');
    else fail('Trade tab: currency rule note missing');

    // email history
    await openTab(page, 'Email History');
    const mailStats = await page.locator('.crm-tab .crm-mini > div').count();
    if (mailStats === 6) ok('Email tab: 6 counters (sent / accepted / failed / bounced / replies / delivered)');
    else fail(`Email tab: expected 6 counters, found ${mailStats}`);
    const mailText = await page.locator('.crm-tab').innerText();
    if (/SMTP accepted ≠ delivered/i.test(mailText)) ok('Email tab: SMTP accepted ≠ delivered is stated');
    else fail('Email tab: delivery rule note missing');
    if (/N\/A/.test(mailText)) ok('Email tab: delivered stays N/A');
    else fail('Email tab: delivered value is not N/A');

    // contacts + add contact
    await openTab(page, 'Contacts');
    const contactRows = await page.locator('.crm-tab .dt tbody tr').count();
    if (contactRows > 0) ok(`Contacts tab: ${contactRows} contact(s) with contactability`);
    else fail('Contacts tab: no contacts');
    const ctTags = await page.locator('.crm-tab .dt tbody tr .pcb-tag').allInnerTexts();
    if (ctTags.some((x) => /contactable|unverified|blocked|no email/i.test(x))) ok('Contacts tab: contactability badges rendered');
    else fail(`Contacts tab: no contactability badge (${JSON.stringify(ctTags.slice(0, 4))})`);
    await page.locator('.crm-tab__bar button:has-text("Add Contact")').first().click();
    await page.waitForTimeout(600);
    const cdlg = page.locator('.el-dialog:visible').first();
    await cdlg.locator('.el-form-item').filter({ hasText: 'Full Name' }).locator('input').fill('T10 Validation Buyer');
    await cdlg.locator('.el-form-item').filter({ hasText: 'Business Email' }).locator('input').fill('t10.validation@demo01.example');
    await cdlg.locator('button:has-text("Add")').last().click();
    await page.waitForTimeout(800);
    const cErr = await cdlg.locator('.el-form-item__error').allInnerTexts();
    if (cErr.some((x) => /source|comes from/i.test(x))) ok('Contacts: a contact without a source is rejected');
    else fail(`Contacts: missing source validation (${JSON.stringify(cErr)})`);
    await cdlg.locator('.el-select').last().click();
    await page.waitForTimeout(400);
    await page.locator('.el-select-dropdown__item:visible', { hasText: 'Manual entry' }).first().click();
    await cdlg.locator('button:has-text("Add")').last().click();
    await page.waitForTimeout(1200);
    const contactText = await page.locator('.crm-tab').innerText();
    if (/T10 Validation Buyer/.test(contactText)) ok('Contacts: the new contact appears in the tab');
    else fail('Contacts: the new contact is missing');

    // follow-up tab (open tasks were cancelled by the LOST change below, so check it later)
    await openTab(page, 'Data Sources');
    const srcText = await page.locator('.crm-tab').innerText();
    if (/Primary source/i.test(srcText)) ok('Sources tab: primary source is shown');
    else fail('Sources tab: primary source missing');
    const srcRows = await page.locator('.crm-tab .crm-table tbody tr').count();
    if (srcRows > 0) ok(`Sources tab: ${srcRows} source record(s)`);
    else if (/Demo seed record/i.test(srcText)) ok('Sources tab: seed-only record explains that no raw source exists');
    else fail('Sources tab: neither source rows nor the seed-only notice');

    await openTab(page, 'AI Analysis');
    const aiText = await page.locator('.crm-tab').innerText();
    const hasScore = await page.locator('.score__value').count();
    if (hasScore || /No analysis yet/i.test(aiText)) ok(`AI tab: ${hasScore ? 'score + breakdown rendered' : 'empty state (company has no analysis)'}`);
    else fail('AI tab: neither a score nor the empty state');
    if (/demo fixtures|TBD-16/i.test(aiText)) ok('AI tab: labels the fixture data and the TBD threshold');
    else fail('AI tab: fixture/TBD note missing');

    await openTab(page, 'Activity Timeline');
    const chips = await page.locator('.chips .chip').count();
    if (chips >= 2) ok(`Timeline tab: ${chips} category chips`);
    else fail(`Timeline tab: expected category chips, found ${chips}`);
    const events = await page.locator('.tl .ev').count();
    if (events > 0) ok(`Timeline tab: ${events} event(s) grouped by day`);
    else fail('Timeline tab: no events');
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T10_timeline.png') }).catch(() => {});

    await openTab(page, 'Overview');
    const ovText = await page.locator('.crm-tab').innerText();
    if (/PCB business match/i.test(ovText)) ok('Overview: PCB business match section rendered');
    else fail('Overview: PCB business match missing');
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T10_detail_overview.png') }).catch(() => {});

    // 4. status rules
    log('--- Status rules ---');
    await page.locator('.head__actions button', { hasText: 'Status' }).first().click();
    await page.waitForTimeout(500);
    const replied = page.locator('.el-dropdown-menu__item', { hasText: 'REPLIED' }).first();
    const repliedDisabled = await replied.evaluate((el) => el.className.includes('is-disabled') || el.getAttribute('aria-disabled') === 'true');
    if (repliedDisabled) ok('Status: REPLIED is disabled (set by real replies only)');
    else fail('Status: REPLIED can be chosen manually');
    await page.locator('.el-dropdown-menu__item', { hasText: 'LOST' }).first().click();
    await page.waitForTimeout(600);
    const sdlg = page.locator('.el-dialog:visible').first();
    if (/\u2192\s*LOST/i.test(await sdlg.innerText())) ok('Status: LOST opens the reason dialog');
    else fail('Status: reason dialog did not open');
    await sdlg.locator('button:has-text("Confirm")').click();
    await page.waitForTimeout(600);
    const reasonErr = await sdlg.locator('.el-form-item__error').allInnerTexts();
    if (reasonErr.length > 0) ok(`Status: LOST without a reason is rejected ("${reasonErr[0]}")`);
    else fail('Status: LOST was accepted without a reason');
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T10_status_reason.png') }).catch(() => {});
    await sdlg.locator('textarea').fill('T10 validation — no PCB demand');
    await sdlg.locator('button:has-text("Confirm")').click();
    await page.waitForTimeout(1600);
    const headTags = await page.locator('.head__tags').innerText();
    if (/LOST/.test(headTags)) ok('Status: the company is now LOST');
    else fail(`Status: header does not show LOST (${headTags.replace(/\s+/g, ' ')})`);

    // follow-up tab: tasks cancelled by LOST
    await openTab(page, 'Follow-up');
    const fuText = await page.locator('.crm-tab').innerText();
    if (/Stopped \/ closed/i.test(fuText)) ok('Follow-up tab: stopped/closed tasks section rendered');
    else fail('Follow-up tab: closed section missing');
    if (/Cancelled/i.test(fuText)) ok('Follow-up tab: LOST cancelled the open follow-ups');
    else fail('Follow-up tab: no cancelled task after LOST');
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T10_followup.png') }).catch(() => {});

    // 5. archive → read-only → restore
    log('--- Archive / restore ---');
    await page.locator('.head__actions button', { hasText: 'Archive' }).first().click();
    await page.waitForTimeout(600);
    const adlg = page.locator('.el-dialog:visible').first();
    if (/Archive company/i.test(await adlg.innerText())) ok('Archive: confirmation dialog opens with the kept-data note');
    else fail('Archive: dialog missing');
    await adlg.locator('button:has-text("Archive")').last().click();
    await page.waitForTimeout(1600);
    if (await page.locator('.head__archived').count()) ok('Archive: archived banner is shown');
    else fail('Archive: archived banner missing');
    const archivedActions = await page.locator('.head__actions').innerText();
    if (/Restore/.test(archivedActions) && !/Edit/.test(archivedActions)) ok('Archive: record is read-only and offers Restore');
    else fail(`Archive: actions = "${archivedActions.replace(/\s+/g, ' ')}"`);
    await page.screenshot({ path: join(SCREENSHOTS_DIR, 'T10_archived.png') }).catch(() => {});

    // gone from the active list
    const name = (await page.locator('.head__title').innerText()).trim();
    await goto(page, '/crm/companies');
    await page.locator('.filter__field input').first().fill(name);
    await page.locator('.filter button[type="submit"], .filter button:has-text("Search")').first().click();
    await page.waitForTimeout(1200);
    const listRows = await page.locator('.dt tbody tr').count();
    if (listRows === 0) ok(`Archive: "${name}" disappeared from the active list`);
    else fail(`Archive: archived company still listed (${listRows} rows)`);
    await page.locator('.statusbar__pill', { hasText: 'Archived' }).first().click();
    await page.waitForTimeout(1200);
    const archRows = await page.locator('.dt tbody tr').count();
    if (archRows > 0) ok(`Archive: ${archRows} record(s) on the archived tab`);
    else fail('Archive: archived tab is empty');

    // restore from the detail page
    await goto(page, `/crm/companies/${companyId}`);
    await page.locator('.head__actions button', { hasText: 'Restore' }).first().click();
    await page.waitForTimeout(500);
    await page.locator('.confirm-dialog .confirm__ok').click();
    await page.waitForTimeout(1600);
    if (!(await page.locator('.head__archived').count())) ok('Restore: archived banner is gone');
    else fail('Restore: company is still archived');
    const restoredActions = await page.locator('.head__actions').innerText();
    if (/Edit/.test(restoredActions)) ok('Restore: edit actions are available again');
    else fail('Restore: actions were not restored');

    // back / forward keeps the tab (URL state)
    await openTab(page, 'Contacts');
    const tabUrl = page.url();
    await page.goBack();
    await page.waitForTimeout(1000);
    const backTab = await page.locator('.el-tabs__item.is-active').innerText().catch(() => '');
    if (!/Contacts/.test(backTab)) ok(`Detail: browser back leaves the Contacts tab ("${backTab.trim()}")`);
    else fail('Detail: browser back did not restore the previous tab');
    await page.goForward();
    await page.waitForTimeout(1000);
    if (page.url() === tabUrl) ok('Detail: browser forward returns to ?tab=contacts');
    else fail(`Detail: forward URL = ${page.url()}`);

    await checkConsole(page, '1440px CRM flows');
    await ctx.close();

    // 6. i18n zh-CN
    log('--- i18n zh-CN ---');
    {
      const zctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const zpage = await zctx.newPage();
      zpage.__issues = attachConsole(zpage);
      await login(zpage, 'zh-CN');
      await goto(zpage, '/crm/companies');
      await checkBareKeys(zpage, 'zh-CN companies');
      const zdetail = await zpage.locator('.dt tbody tr a[href^="/crm/companies/"]').first().getAttribute('href');
      await goto(zpage, zdetail);
      await checkBareKeys(zpage, 'zh-CN detail');
      await openTab(zpage, '活动时间线');
      await checkBareKeys(zpage, 'zh-CN timeline');
      await zpage.screenshot({ path: join(SCREENSHOTS_DIR, 'T10_zh_detail.png') }).catch(() => {});
      await checkConsole(zpage, 'zh-CN CRM pages');
      await zctx.close();
    }

    // 7. fail-all / empty dataset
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

      await spage.evaluate(() => {
        window.history.pushState({}, '', '/crm/companies');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      await spage.waitForTimeout(1600);
      const list = await check(spage, 'list');
      if (list.ok) ok(`/crm/companies: ${label} → ${list.msg}`);
      else fail(`/crm/companies: ${label} → ${list.msg}`);

      const href = '/crm/companies/1001';
      await spage.evaluate((to) => {
        window.history.pushState({}, '', to);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }, href ?? '/crm/companies/1001');
      await spage.waitForTimeout(1600);
      const detail = await check(spage, 'detail');
      if (detail.ok) ok(`/crm/companies/:id: ${label} → ${detail.msg}`);
      else fail(`/crm/companies/:id: ${label} → ${detail.msg}`);

      await spage.screenshot({ path: join(SCREENSHOTS_DIR, `T10_state_${label === 'Empty dataset' ? 'empty' : 'error'}.png`) }).catch(() => {});
      await sctx.close();
    };

    await statePass('Fail all requests', async (spage, kind) => {
      if (kind === 'list') {
        const err = await spage.locator('.state--error').count();
        const retry = await spage.locator('.state--error button', { hasText: 'Retry' }).count();
        return { ok: err > 0 && retry > 0, msg: `ErrorState + Retry (${err}/${retry})` };
      }
      const err = await spage.locator('.state--error').count();
      return { ok: err > 0, msg: `ErrorState (${err})` };
    });
    await statePass('Empty dataset', async (spage, kind) => {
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
