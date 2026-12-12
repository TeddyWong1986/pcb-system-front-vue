import { expect, test } from '@playwright/test'
import { attachConsole, expectNoConsoleNoise, login } from './helpers'

/**
 * J05: sign-in, deep-link return and session restore in a real browser (mock mode).
 *
 * The access token only lives in memory, so a reload must restore the session through
 * `POST /auth/refresh` rather than through storage. These cases are the browser half of the J05
 * acceptance items (Q-05: login, protected deep link, reload restore).
 */
test.describe('J05 authentication', () => {
  test('deep link signed out â†’ login â†’ back to the requested page', async ({ page }) => {
    const console = attachConsole(page)
    await page.goto('/crm/contacts')
    await page.waitForURL(/\/login\?redirect=/) 
    expect(new URL(page.url()).searchParams.get('redirect')).toBe('/crm/contacts')

    await page.locator('input[type="email"]').fill('owner@example.com')
    await page.locator('input[type="password"]').fill('password123')
    await page.locator('button:has-text("Sign in"), button[type="submit"]').first().click()
    await page.waitForURL('**/crm/contacts')
    expect(page.url()).toContain('/crm/contacts')
    expectNoConsoleNoise(console)
  })

  test('a reload keeps the session (refresh cookie path) instead of bouncing to /login', async ({ page }) => {
    const console = attachConsole(page)
    await login(page)
    await page.goto('/crm/contacts')
    await page.waitForURL('**/crm/contacts')
    await page.reload()
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(600)
    expect(page.url()).toContain('/crm/contacts')
    // The reload must not have left an access token behind in browser storage.
    const stored = await page.evaluate(() => JSON.stringify({ ...sessionStorage }))
    expect(stored).not.toMatch(/accessToken|Bearer /)
    expectNoConsoleNoise(console)
  })

  test('signing out ends the session and the next protected visit asks to sign in again', async ({ page }) => {
    const console = attachConsole(page)
    await login(page)
    await page.goto('/dashboard')
    await page.waitForLoadState('networkidle')
    await page.locator('.user-btn').click()
    await page.locator('.user-logout').click()
    await page.locator('.confirm-dialog:visible .confirm__ok').click()
    await page.waitForURL('**/login')
    await page.goto('/crm/contacts')
    await page.waitForURL(/\/login\?redirect=/) 
    expect(page.url()).toContain('/login')
    expectNoConsoleNoise(console)
  })
})

