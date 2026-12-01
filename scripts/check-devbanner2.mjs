/**
 * Test DevBanner fail-all and empty-data modes correctly.
 * DevBanner uses el-popover (not el-dropdown) and el-checkbox (not el-switch).
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SS_DIR = join(__dirname, '..', 'docs', 'screenshots');
mkdirSync(SS_DIR, { recursive: true });
const BASE = 'http://127.0.0.1:5173';

async function loginAndNavigate(page) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', 'owner@example.com');
  await page.fill('input[type="password"]', 'password123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 10000 });
  await page.waitForTimeout(2500);
}

async function main() {
  const browser = await chromium.launch({ headless: true });

  // ===== Inspect popover content =====
  console.log('\n=== DevBanner popover inspection ===');
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await loginAndNavigate(page);

    // Find the DevBanner button (it has title "Simulate latency..." or text "Mock controls")
    const bannerBtns = await page.locator('.dev-banner button').all();
    console.log(`DevBanner buttons: ${bannerBtns.length}`);
    for (const btn of bannerBtns) {
      const text = await btn.textContent();
      const title = await btn.getAttribute('title');
      console.log(`  btn: text="${text?.trim()}", title="${title}"`);
    }

    // Click the Mock controls button
    await page.locator('.dev-banner__btn').first().click();
    await page.waitForTimeout(800);

    // The el-popover content appears as a div appended to body
    // Find it by looking for the mockctl class or the content
    const popover = await page.locator('.el-popover, [class*="popper"]').last();
    const popoverText = await popover.textContent().catch(() => '');
    console.log('\nPopover text:', popoverText.substring(0, 300));

    // Find checkboxes in the popover
    const checkboxes = await page.locator('.el-checkbox').all();
    console.log(`\nCheckboxes found: ${checkboxes.length}`);
    for (const cb of checkboxes) {
      const label = await cb.textContent();
      const isChecked = await cb.evaluate(el => el.querySelector('input')?.checked || false);
      console.log(`  Checkbox: "${label?.trim()}" checked=${isChecked}`);
    }

    // Look for the "Fail all requests" text
    const failAllText = await page.locator(':text("Fail all requests"), :text("Fail all")').count();
    console.log(`"Fail all" text elements: ${failAllText}`);

    await page.keyboard.press('Escape');
    await ctx.close();
  }

  // ===== FAIL-ALL mode =====
  console.log('\n=== Fail-all mode ===');
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await loginAndNavigate(page);

    // Open the mock controls popover
    await page.locator('.dev-banner__btn').first().click();
    await page.waitForTimeout(800);

    // Find and click the "Fail all requests (503)" checkbox
    // It's the first checkbox in the mockctl group
    const failAllCb = page.locator('.el-checkbox').filter({ hasText: 'Fail all' }).first();
    const count = await failAllCb.count();
    console.log('"Fail all" checkbox count:', count);

    if (count > 0) {
      await failAllCb.click({ force: true });
      await page.waitForTimeout(500);
      // Close popover
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);

      // Click Refresh button
      await page.locator('button:has-text("Refresh")').first().click();
      await page.waitForTimeout(5000);

      // Now check for Error states and Retry buttons
      const retryBtns = await page.locator('button:has-text("Retry")').count();
      const statCards = await page.locator('.stat').count();
      console.log(`Retry buttons: ${retryBtns}, Stat cards: ${statCards}`);

      // Check specific cards
      const cards = await page.locator('.card').all();
      let cardsWithRetry = 0;
      let cardsWithContent = 0;
      for (const card of cards) {
        const text = await card.textContent().catch(() => '');
        if (text.includes('Retry')) cardsWithRetry++;
        else if (text.trim().length > 20) cardsWithContent++;
      }
      console.log(`Cards with Retry: ${cardsWithRetry}, Cards with content: ${cardsWithContent}`);

      // The KPI rows show as one unified error block when overview fails
      const dashLoading = await page.locator('.dash-loading').count();
      console.log('Dash-loading blocks (overview error):', dashLoading);

      await page.screenshot({ path: join(SS_DIR, 'T07_fail_all_devbanner.png'), fullPage: false });
      console.log('Screenshot: T07_fail_all_devbanner.png');

      if (retryBtns >= 5) {
        console.log(`✅ PASS: ${retryBtns} Retry buttons visible (independent blocks)`);
      } else {
        console.log(`⚠️  ${retryBtns} Retry buttons (expected ≥5 for 7 independent chart/data blocks + KPI block)`);
      }
    } else {
      console.log('❌ Could not find Fail all checkbox');
    }

    await ctx.close();
  }

  // ===== EMPTY DATA mode =====
  console.log('\n=== Empty data mode ===');
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await loginAndNavigate(page);

    await page.locator('.dev-banner__btn').first().click();
    await page.waitForTimeout(800);

    // The "Empty dataset" checkbox
    const emptyCb = page.locator('.el-checkbox').filter({ hasText: 'Empty dataset' }).first();
    const count = await emptyCb.count();
    console.log('"Empty dataset" checkbox count:', count);

    if (count > 0) {
      await emptyCb.click({ force: true });
      await page.waitForTimeout(500);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);

      await page.locator('button:has-text("Refresh")').first().click();
      await page.waitForTimeout(5000);

      // Check KPI shows 0
      const statCards = await page.locator('.stat').count();
      console.log(`Stat cards: ${statCards}`);

      // Check empty states in charts
      const bodyText = await page.locator('.dash').textContent().catch(() => '');
      
      const hasNoNew = bodyText.includes('No new companies') || bodyText.includes('暂无');
      const hasNoActivity = bodyText.includes('No recent activity') || bodyText.includes('暂无最近活动');
      const hasNoLeads = bodyText.includes('No leads in the funnel') || bodyText.includes('漏斗中暂无');
      
      console.log('Trend shows empty:', hasNoNew);
      console.log('Activities shows empty:', hasNoActivity);
      console.log('Funnel shows empty:', hasNoLeads);

      // Pending alert should be gone (count=0)
      const alertVisible = await page.locator('[role="alert"]').count();
      console.log('Pending alert visible (should be 0):', alertVisible);

      await page.screenshot({ path: join(SS_DIR, 'T07_empty_devbanner.png'), fullPage: false });
      console.log('Screenshot: T07_empty_devbanner.png');

      if (hasNoNew && hasNoActivity) {
        console.log('✅ PASS: Empty states visible in independent blocks');
      }
    } else {
      console.log('❌ Could not find Empty dataset checkbox');
    }

    await ctx.close();
  }

  await browser.close();
  console.log('\nDone.');
}

main().catch(err => { console.error('Fatal:', err.message); process.exit(1); });
