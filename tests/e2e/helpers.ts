import { expect, type Page } from '@playwright/test'

/** localStorage key of the mock snapshot (src/mock/db.ts). */
export const MOCK_KEY = 'pcb.mock.v2'

export interface ConsoleCollector {
  errors: string[]
  warnings: string[]
}

/** Attach browser error and Vue warning collectors before navigation. */
export function attachConsole(page: Page): ConsoleCollector {
  const errors: string[] = []
  const warnings: string[] = []
  page.on('console', (msg) => {
    const text = msg.text()
    if (msg.type() === 'error') {
      errors.push(text)
    } else if (msg.type() === 'warning' && /\[Vue warn\]/.test(text)) {
      warnings.push(text)
    }
  })
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
  return { errors, warnings }
}

export function expectNoConsoleNoise(console: ConsoleCollector): void {
  expect(console.errors, `console errors: ${console.errors.join(' | ')}`).toEqual([])
  expect(console.warnings, `Vue warnings: ${console.warnings.join(' | ')}`).toEqual([])
}

export function checkNoHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
}

/** Log in through the real login form (owner@example.com / password123). */
export async function login(page: Page): Promise<void> {
  await page.goto('/login')
  await page.locator('input[type="email"]').fill('owner@example.com')
  await page.locator('input[type="password"]').fill('password123')
  await page.locator('button:has-text("Sign in"), button[type="submit"]').first().click()
  await page.waitForURL('**/dashboard')
}

/** Navigate and let the mock settle (networkidle + short settle).
 *  J05: a reload now confirms the session first (`POST /auth/refresh` + `GET /auth/me`) before the
 *  page fetches its data, so a fixed 600 ms is no longer enough on the first navigation of a page
 *  load. Wait for the loading placeholders to disappear instead, with a bounded fallback. */
export async function goto(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await page
    .waitForFunction(
      () => {
        // `main` is null until the app has mounted — an empty query would otherwise read as
        // "no loading placeholders" and resolve the moment navigation commits.
        const main = document.querySelector('main')
        // Placeholder copy varies per page ("Loading…", "Loading AI settings…"), so match the stem.
        return main !== null && !(main.textContent ?? '').includes('Loading')
      },
      undefined,
      { timeout: 8000 }
    )
    .catch(() => {})
  await page.waitForTimeout(300)
}

/** SPA navigation (keeps in-memory mock flags such as forceEmpty / failAll alive).
 *  Bounded wait: pages with background polling never reach networkidle. */
export async function spaNavigate(page: Page, path: string): Promise<void> {
  await page.evaluate((p) => {
    history.pushState({}, '', p)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
  await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {})
  await page.waitForTimeout(500)
}

/** Open the DevBanner mock control popover (dev mode only). */
export async function openDevBanner(page: Page): Promise<void> {
  await page.locator('.dev-banner__btn').click()
  await page.locator('.mockctl').waitFor({ state: 'visible' })
}

/** Close the DevBanner popover (Escape). */
export async function closeDevBanner(page: Page): Promise<void> {
  await page.keyboard.press('Escape')
  await page.locator('.mockctl').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {})
}

/** Reset demo data through the DevBanner "Reset demo data" button (re-seeds + reloads). */
export async function resetDemoData(page: Page): Promise<void> {
  await openDevBanner(page)
  await page.locator('.mockctl button:has-text("Reset demo data")').click()
  await page.locator('.confirm-dialog:visible').waitFor({ state: 'visible', timeout: 10_000 })
  await page.locator('.confirm-dialog:visible .confirm__ok').click()
  await page.waitForLoadState('load', { timeout: 30_000 })
  await page.waitForTimeout(800)
}

/** Toggle a DevBanner checkbox by its label text.
 *  Clicks the <label> (the el-checkbox input itself is visually hidden 0ￗ0). */
async function setMockFlag(page: Page, label: string, value: boolean): Promise<void> {
  await openDevBanner(page)
  const checkbox = page.locator('.mockctl label:has-text("' + label + '")')
  const current = await checkbox.locator('input[type="checkbox"]').isChecked()
  if (current !== value) {
    await checkbox.click()
    await page.waitForTimeout(200)
  }
  await closeDevBanner(page)
}

export function setFailAll(page: Page, value: boolean): Promise<void> {
  return setMockFlag(page, 'Fail all requests', value)
}

export function setEmptyData(page: Page, value: boolean): Promise<void> {
  return setMockFlag(page, 'Empty dataset', value)
}

/** Lower mock latency for faster E2E runs (450ms default). */
export async function setLatency(page: Page, ms: number): Promise<void> {
  await openDevBanner(page)
  const labels = { 150: '150 ms', 450: '450 ms', 1500: '1500 ms' }
  const label = labels[ms as 150 | 450 | 1500] ?? '450 ms'
  await page.locator('.mockctl .el-select').click()
  await page
    .locator('.el-select-dropdown:visible .el-select-dropdown__item:visible')
    .filter({ hasText: label })
    .click()
  await closeDevBanner(page)
}

/** Last rendered ElMessage text (success/error/info toasts). */
export async function lastToast(page: Page): Promise<string> {
  const toast = page.locator('.el-message').last()
  await toast.waitFor({ state: 'visible', timeout: 10_000 })
  return (await toast.innerText()).trim()
}

/** Wait until the app ConfirmDialog (useConfirm host) is open and accept it. */
export async function confirmDialog(page: Page): Promise<void> {
  await page.locator('.confirm-dialog:visible').waitFor({ state: 'visible', timeout: 10_000 })
  await page.locator('.confirm-dialog:visible .confirm__ok').click()
}

/** Wait until an ElMessageBox confirm is open and accept it. */
export async function confirmElMessageBox(page: Page): Promise<void> {
  await page.locator('.el-message-box:visible').waitFor({ state: 'visible', timeout: 10_000 })
  await page.locator('.el-message-box:visible .el-message-box__btns .el-button--primary').click()
}

/** Choose an el-select option by its visible label. */
export async function selectOption(
  page: Page,
  trigger: string,
  label: string
): Promise<void> {
  await page.locator(trigger).first().click()
  await page
    .locator('.el-select-dropdown:visible .el-select-dropdown__item:visible')
    .filter({ hasText: label })
    .first()
    .click()
}

/** Poll the search task status tags until the search reaches a terminal state. */
export async function waitSearchTerminal(page: Page, timeoutMs = 60_000): Promise<string> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const tags = await page.locator('main .pcb-tag').allInnerTexts().catch(() => [])
    const joined = tags.join(' | ')
    if (/completed|partial success|failed/i.test(joined)) return joined
    await page.waitForTimeout(500)
  }
  return ''
}
