/**
 * Verify fail-all and empty-data modes via DevBanner mock controls.
 * The mock adapter intercepts at Axios level, so we must use the in-app UI controls.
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

  // ===== Inspect the DevBanner in detail =====
  console.log('\n=== DevBanner inspection ===');
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await loginAndNavigate(page);

    // Check the DevBanner banner text
    const bannerText = await page.locator('.dev-banner').textContent().catch(() => 'not found');
    console.log('DevBanner text:', bannerText.substring(0, 100));

    // Find and click the Mock controls button
    const ctrlBtn = page.locator('button:has-text("Mock controls")').first();
    if (await ctrlBtn.count() === 0) {
      console.log('No Mock controls button found!');
      await ctx.close();
      return;
    }

    await ctrlBtn.click();
    await page.waitForTimeout(800);

    // Now dump what's visible in the dropdown popup
    const popup = page.locator('.el-dropdown__popper, [class*="mock-controls"], [class*="dropdown"]').first();
    const popupHtml = await popup.innerHTML().catch(() => 'not found');
    console.log('Popup HTML (first 1000):', popupHtml.substring(0, 1000));

    // Find all switches/toggles in the popup
    const switches = await page.locator('.el-switch, [role="switch"]').all();
    console.log(`Switches found: ${switches.length}`);
    for (const sw of switches) {
      const text = await sw.evaluate(el => el.closest('[class]')?.previousElementSibling?.textContent || el.textContent || '').catch(() => '');
      const isChecked = await sw.getAttribute('aria-checked').catch(() => null);
      const cls = await sw.getAttribute('class').catch(() => '');
      console.log(`  Switch: "${text.trim().substring(0,40)}" checked=${isChecked} class=${cls.substring(0,30)}`);
    }

    // Find all buttons inside the dropdown
    const buttons = await page.locator('.el-dropdown__popper button, .el-popper button').all();
    console.log(`Buttons in dropdown: ${buttons.length}`);
    for (const btn of buttons) {
      const text = await btn.textContent().catch(() => '');
      console.log(`  Button: "${text.trim().substring(0, 50)}"`);
    }

    // Also check for items with specific text
    const failAllItem = await page.locator(':text("Fail all"), :text("fail all"), :text("503")').count();
    const emptyItem = await page.locator(':text("Empty"), :text("empty data"), :text("forceEmpty")').count();
    console.log(`"Fail all" items: ${failAllItem}, "Empty" items: ${emptyItem}`);

    await page.keyboard.press('Escape');
    await ctx.close();
  }

  // ===== Use the DevBanner to enable fail-all =====
  console.log('\n=== Fail-all via DevBanner ===');
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await loginAndNavigate(page);

    // Click Mock controls
    await page.locator('button:has-text("Mock controls")').first().click();
    await page.waitForTimeout(500);

    // Dump all visible text to find our toggle
    const allText = await page.locator('.el-dropdown__popper, .el-popper').first().textContent().catch(() => '');
    console.log('Dropdown all text:', allText.substring(0, 300));

    // Try clicking any element that relates to fail-all
    // The DevBanner uses el-switch elements
    const allSwitches = await page.locator('.el-switch').all();
    console.log(`Found ${allSwitches.length} el-switch elements`);

    // Look at each switch's label
    for (let i = 0; i < allSwitches.length; i++) {
      const sw = allSwitches[i];
      const parent = await sw.evaluate(el => el.parentElement?.textContent || '');
      const parentOuter = await sw.evaluate(el => el.parentElement?.parentElement?.textContent || '');
      console.log(`  Switch[${i}]: parent="${parent.trim().substring(0,50)}", parentOuter="${parentOuter.trim().substring(0,80)}"`);
    }

    // The "Fail all requests (503)" toggle is likely the first switch
    // Let's try clicking the first switch that's in the dropdown
    if (allSwitches.length >= 2) {
      // Switch 0 = Fail all, Switch 1 = Empty dataset (based on DevBanner.vue order)
      const failSwitch = allSwitches[0];
      await failSwitch.click({ force: true });
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);

      // Now click Refresh
      await page.locator('button:has-text("Refresh")').first().click();
      await page.waitForTimeout(4000);

      // Count retry buttons
      const retryBtns = await page.locator('button:has-text("Retry")').count();
      console.log(`After fail-all + Refresh: ${retryBtns} Retry buttons`);

      // Check stat cards
      const statCards = await page.locator('.stat').count();
      console.log(`Stat cards: ${statCards}`);

      // Check one of the chart cards
      const trendCard = await page.locator('.card').filter({ hasText: 'Lead Acquisition Trend' }).first().textContent().catch(() => '');
      console.log('Trend card has Retry:', trendCard.includes('Retry'));

      const activitiesCard = await page.locator('.card').filter({ hasText: 'Recent Activities' }).first().textContent().catch(() => '');
      console.log('Activities card has Retry:', activitiesCard.includes('Retry'));

      await page.screenshot({ path: join(SS_DIR, 'T07_fail_all_devbanner.png'), fullPage: false });
      console.log('Screenshot: T07_fail_all_devbanner.png');

      if (retryBtns >= 5) {
        console.log(`✅ PASS: ${retryBtns} independent error blocks with Retry buttons`);
      } else {
        console.log(`⚠️  Only ${retryBtns} Retry buttons (expected ≥5)`);
      }
    }

    await ctx.close();
  }

  // ===== Empty data mode =====
  console.log('\n=== Empty data via DevBanner ===');
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await loginAndNavigate(page);

    await page.locator('button:has-text("Mock controls")').first().click();
    await page.waitForTimeout(500);

    const allSwitches = await page.locator('.el-switch').all();
    if (allSwitches.length >= 3) {
      // Switch 2 = Empty dataset (based on DevBanner.vue order: failAll, failNext, forceEmpty)
      await allSwitches[2].click({ force: true });
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');

      await page.locator('button:has-text("Refresh")').first().click();
      await page.waitForTimeout(4000);

      // Should show EmptyState for charts, 0s for KPI
      const statCards = await page.locator('.stat').count();
      console.log(`Stat cards: ${statCards}`);

      const trendText = await page.locator('.card').filter({ hasText: 'Lead Acquisition Trend' }).first().textContent().catch(() => '');
      console.log('Trend card empty:', trendText.includes('No new') || trendText.includes('暂无'));

      const activitiesText = await page.locator('.card').filter({ hasText: 'Recent Activities' }).first().textContent().catch(() => '');
      console.log('Activities empty:', activitiesText.includes('No recent activity') || activitiesText.includes('暂无'));

      await page.screenshot({ path: join(SS_DIR, 'T07_empty_devbanner.png'), fullPage: false });
      console.log('Screenshot: T07_empty_devbanner.png');
    }

    await ctx.close();
  }

  await browser.close();
  console.log('\nDone.');
}

main().catch(err => { console.error('Fatal:', err.message, err.stack?.substring(0, 300)); process.exit(1); });
