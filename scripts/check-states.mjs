/**
 * Deeper verification of fail-all and empty-data modes for T07.
 */
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE = 'http://127.0.0.1:5173';
const SS_DIR = join(__dirname, '..', 'docs', 'screenshots');
mkdirSync(SS_DIR, { recursive: true });

async function loginAndNavigate(page) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', 'owner@example.com');
  await page.fill('input[type="password"]', 'password123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 10000 });
  await page.waitForTimeout(2000);
}

async function findDevBanner(page) {
  // DevBanner is present in mock mode; look for the yellow banner or its button
  const bannerBtn = page.locator('.dev-banner button, button:has-text("Mock controls")').first();
  return bannerBtn;
}

async function main() {
  const browser = await chromium.launch({ headless: true });

  // ---- FAIL-ALL mode ----
  console.log('\n=== FAIL-ALL MODE ===');
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await loginAndNavigate(page);

    // Directly toggle fail-all via mock state using the app's store (via console)
    // The DevBanner is rendered if VITE_USE_MOCK=true
    // Check DevBanner HTML
    const bannerHtml = await page.locator('.dev-banner').innerHTML().catch(() => '(not found)');
    console.log('DevBanner HTML snippet:', bannerHtml.substring(0, 200));

    // Find the "Mock controls" button and click it
    const ctrlBtn = page.locator('button:has-text("Mock controls")').first();
    if (await ctrlBtn.count() > 0) {
      await ctrlBtn.click();
      await page.waitForTimeout(500);

      // Find "Fail all" toggle
      const dropdownContent = await page.locator('.el-dropdown-menu, .mock-controls-menu, [role="menu"]').first().innerHTML().catch(() => '');
      console.log('Dropdown content:', dropdownContent.substring(0, 500));

      // Try clicking any button that says "Fail all" or toggle containing "Fail"
      const failAllTrigger = page.locator('button:has-text("Fail all"), label:has-text("Fail all"), [role="switch"]:near(:text("Fail all")), .el-switch:near(:text("Fail all"))').first();
      const failCount = await failAllTrigger.count();
      console.log('Fail-all trigger count:', failCount);

      if (failCount > 0) {
        await failAllTrigger.click({ force: true });
        console.log('Clicked fail-all toggle');
        await page.waitForTimeout(500);
      } else {
        // Try to find it differently
        const allButtons = await page.locator('button, [role="switch"], .el-switch').all();
        console.log(`Total interactive elements visible: ${allButtons.length}`);
        for (const btn of allButtons.slice(0, 20)) {
          const text = await btn.textContent().catch(() => '');
          const cls = await btn.getAttribute('class').catch(() => '');
          if (text.trim() || cls) {
            console.log(`  - "${text.trim().substring(0,30)}" class="${cls?.substring(0,40)}"`);
          }
        }
      }
    } else {
      console.log('Mock controls button not found!');
      // Check if there's a banner at all
      const banner = await page.locator('[class*="banner"], [class*="dev"]').count();
      console.log('Banner-like elements:', banner);
    }

    await ctx.close();
  }

  // ---- Verify fail-all by intercepting all requests ----
  console.log('\n=== FAIL-ALL via route interception ===');
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    // Intercept all /api/v1/dashboard/* requests to return 503
    const interceptedPaths = [];
    await page.route('**/dashboard/**', async route => {
      const url = route.request().url();
      interceptedPaths.push(url.split('5173')[1]);
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ code: 503, message: 'Simulated 503 Service Unavailable' })
      });
    });
    // Also intercept activities
    await page.route('**/activities', async route => {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ code: 503, message: 'Simulated 503' })
      });
    });

    await loginAndNavigate(page);
    await page.waitForTimeout(4000);

    console.log('Intercepted paths:', interceptedPaths);

    // Count retry buttons
    const retryBtns = await page.locator('button:has-text("Retry"), button:has-text("重试")').count();
    console.log(`Retry buttons visible: ${retryBtns}`);

    // Count stat cards still visible (they should NOT be visible since overview failed)
    const statCards = await page.locator('.stat').count();
    console.log(`Stat cards visible: ${statCards}`);

    // Count error state blocks
    const errorBlocks = await page.locator('[class*="error"]').count();
    console.log(`Error-related elements: ${errorBlocks}`);

    // Get the main content text
    const bodyText = (await page.locator('.dash').textContent().catch(() => '')).substring(0, 500);
    console.log('Dash content (first 500 chars):', bodyText);

    // Screenshot
    await page.screenshot({ path: join(SS_DIR, 'T07_fail_all_deep.png'), fullPage: false });
    console.log('Screenshot: T07_fail_all_deep.png');

    await ctx.close();
  }

  // ---- Verify empty-data ----
  console.log('\n=== EMPTY DATA via intercepted empty responses ===');
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    // Return empty data for all dashboard endpoints
    const emptyResponses = {
      '/api/v1/dashboard/overview': { code: 200, message: 'success', data: { days: 30, from: new Date().toISOString(), totalCompanies: 0, totalCompaniesDelta: null, totalContacts: 0, totalContactsDelta: null, newLeads: 0, newLeadsDelta: null, qualifiedLeads: 0, activeOpportunities: 0, emailsSent: 0, emailsSentDelta: null, emailsAccepted: 0, emailsFailed: 0, emailsDelivered: null, deliveryEventsReliable: false, emailsReplied: 0, emailsRepliedDelta: null, pendingReplies: 0, definitions: {} }},
      '/api/v1/dashboard/leads-trend': { code: 200, message: 'success', data: { days: 30, points: [], total: 0 }},
      '/api/v1/dashboard/country-stats': { code: 200, message: 'success', data: { items: [], total: 0 }},
      '/api/v1/dashboard/source-stats': { code: 200, message: 'success', data: { items: [], total: 0, attribution: '' }},
      '/api/v1/dashboard/grade-stats': { code: 200, message: 'success', data: { items: [], total: 0 }},
      '/api/v1/dashboard/conversion': { code: 200, message: 'success', data: { stages: [{ label: 'New Lead', count: 0 }], excluded: 0, mapping: '', cohort: '' }},
      '/api/v1/dashboard/followup-stats': { code: 200, message: 'success', data: { today: [], overdue: [], next7: [], counts: { today: 0, overdue: 0, next7: 0 }}},
      '/api/v1/dashboard/pending-replies': { code: 200, message: 'success', data: { count: 0 }},
      '/api/v1/activities': { code: 200, message: 'success', data: [] }
    };

    // Mock uses /api/v1 prefix in URL but adapter matches without base
    // Since it's mock mode, intercept isn't needed — the mock db with forceEmpty is what we need
    // Let's directly use the localStorage approach the DevBanner uses
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    
    // Inject mock state before login
    await page.evaluate(() => {
      // Try to access the mock state store
      sessionStorage.setItem('pcb.session', JSON.stringify({ user: { email: 'owner@example.com', displayName: 'Owner', role: 'OWNER' }, signedInAt: new Date().toISOString() }));
    });
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(3000);
    
    const statCards = await page.locator('.stat').count();
    const emptyStates = await page.locator('[class*="EmptyState"], [class*="empty-state"]').count();
    console.log(`Stat cards: ${statCards}, Empty states: ${emptyStates}`);

    // Try to use Pinia store directly to set forceEmpty
    const result = await page.evaluate(() => {
      // Access the Pinia stores if available
      try {
        const stores = window.__pinia;
        return stores ? 'pinia found' : 'no pinia';
      } catch { return 'error'; }
    });
    console.log('Pinia access:', result);

    await ctx.close();
  }

  await browser.close();
  console.log('\nDone.');
}

main().catch(err => { console.error(err); process.exit(1); });
