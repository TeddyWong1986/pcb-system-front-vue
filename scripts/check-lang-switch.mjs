/**
 * Quick script to inspect the language switcher UI structure and test zh-CN switching.
 */
import { chromium } from '@playwright/test';
import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE_URL = 'http://127.0.0.1:5173';

async function loginAndNavigate(page) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', 'owner@example.com');
  await page.fill('input[type="password"]', 'password123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 10000 });
  await page.waitForTimeout(2000);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  await loginAndNavigate(page);

  // Dump all buttons and their text/aria to find the language switcher
  const interactive = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('button, [role="menuitem"], [role="option"], li'))
      .filter(el => {
        const t = el.textContent?.trim() || '';
        return t.length > 0 && t.length < 50;
      })
      .map(el => ({
        tag: el.tagName,
        text: el.textContent?.trim(),
        ariaLabel: el.getAttribute('aria-label'),
        class: (el.className || '').substring(0, 60),
        role: el.getAttribute('role')
      }))
      .filter(el => /lang|locale|english|中文|zh|en/i.test(el.text + el.ariaLabel + el.class));
  });

  console.log('Language-related elements:');
  console.log(JSON.stringify(interactive, null, 2));

  // Try the localStorage approach
  const h1Before = await page.locator('h1').first().textContent();
  console.log('\nh1 before:', h1Before);

  // Switch to zh-CN via localStorage
  await page.evaluate(() => {
    localStorage.setItem('pcb.language', 'zh-CN');
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  const h1After = await page.locator('h1').first().textContent();
  console.log('h1 after zh-CN switch:', h1After);

  // Check for bare keys
  const bodyText = await page.evaluate(() => document.body.innerText);
  const bareKeys = [...new Set(bodyText.match(/\bdashboard\.[a-z][a-zA-Z.]+\b/g) || [])];
  console.log('\nBare keys in zh-CN mode:', bareKeys.length === 0 ? 'NONE' : bareKeys.join(', '));

  // Screenshot
  await page.screenshot({ path: join(__dirname, '..', 'docs', 'screenshots', 'T07_zh-CN.png'), fullPage: false });
  console.log('Screenshot saved: T07_zh-CN.png');

  // Also check the full page text has Chinese
  const hasChinese = /[\u4e00-\u9fff]/.test(bodyText);
  console.log('Page contains Chinese text:', hasChinese);

  // Switch back to English
  await page.evaluate(() => {
    localStorage.setItem('pcb.language', 'en');
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const h1En = await page.locator('h1').first().textContent();
  console.log('h1 after switching back to en:', h1En);

  // Check bare keys in English too
  const bodyTextEn = await page.evaluate(() => document.body.innerText);
  const bareKeysEn = [...new Set(bodyTextEn.match(/\bdashboard\.[a-z][a-zA-Z.]+\b/g) || [])];
  console.log('Bare keys in en mode:', bareKeysEn.length === 0 ? 'NONE' : bareKeysEn.join(', '));

  await browser.close();
}

main().catch(err => { console.error(err); process.exit(1); });
