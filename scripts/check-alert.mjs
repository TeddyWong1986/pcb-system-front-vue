import { chromium } from '@playwright/test';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:5173/login', { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', 'owner@example.com');
  await page.fill('input[type="password"]', 'password123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 10000 });
  await page.waitForTimeout(2000);
  
  const alert = page.locator('[role="alert"]').first();
  const alertText = await alert.textContent();
  console.log('Alert text:', JSON.stringify(alertText?.trim()));
  
  // Also check what the pending alert span contains
  const alertSpan = await page.locator('.dash-alert span').first().textContent();
  console.log('Alert span:', JSON.stringify(alertSpan?.trim()));
  
  // Check the pending replies count in the KPI row
  const repliedCard = await page.locator('.stat:has-text("Emails Replied")').textContent();
  console.log('Replied card:', repliedCard?.trim().substring(0, 100));
  
  await browser.close();
}

main().catch(err => { console.error(err); process.exit(1); });
