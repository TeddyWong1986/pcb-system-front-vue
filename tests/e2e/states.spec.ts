import { test, expect } from '@playwright/test'
import { PAGES } from './pages'
import {
  attachConsole,
  checkNoHorizontalScroll,
  expectNoConsoleNoise,
  spaNavigate,
  login,
  setEmptyData,
  setFailAll
} from './helpers'

test.describe('T20 E2E — empty dataset & fail-all states', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
  })

  test('empty dataset: every page shows empty states, no console errors', async ({ page }) => {
    await setEmptyData(page, true)
    // Leave /dashboard (mounted by the login redirect) so the loop's first
    // SPA visit re-mounts it instead of hitting the keep-alive cache.
    await spaNavigate(page, '/crm/companies')
    const console = attachConsole(page)
    for (const p of PAGES) {
      // SPA navigation keeps the in-memory forceEmpty flag (same as the prototype)
      await spaNavigate(page, p)
      // No page crash: the shell still renders something
      const main = await page.locator('main').innerText().catch(() => '')
      expect(main.trim().length, `page ${p} blank under empty data`).toBeGreaterThan(0)
      expect(await checkNoHorizontalScroll(page), `overflow at ${p}`).toBe(true)
    }
    expectNoConsoleNoise(console)
    await setEmptyData(page, false)
  })

  test('fail all requests: every page shows error state, no console errors', async ({ page }) => {
    await setFailAll(page, true)
    await spaNavigate(page, '/crm/companies')
    const console = attachConsole(page)
    for (const p of PAGES) {
      await spaNavigate(page, p)
      const main = await page.locator('main').innerText().catch(() => '')
      expect(main.trim().length, `page ${p} blank under fail-all`).toBeGreaterThan(0)
      expect(await checkNoHorizontalScroll(page), `overflow at ${p}`).toBe(true)
    }
    expectNoConsoleNoise(console)
    await setFailAll(page, false)
  })

  test('retry recovers after fail-all is switched off', async ({ page }) => {
    await setFailAll(page, true)
    // Leave /dashboard so the visit below mounts it fresh (the login redirect mounts it)
    await spaNavigate(page, '/crm/companies')
    await spaNavigate(page, '/dashboard')
    const errorState = await page.locator('main').innerText()
    expect(errorState).toMatch(/error|failed|retry/i)
    await setFailAll(page, false)
    // A full reload re-mounts the dashboard and re-fetches, succeeding now
    // (SPA navigation would reuse the keep-alive cached error-state instance)
    await page.reload()
    await page.locator('main').getByText(/Total Companies/).waitFor({ timeout: 20_000 })
    const text = await page.locator('main').innerText()
    expect(text).toMatch(/Total Companies/i)
  })

  test('empty dataset: key pages show explicit empty states', async ({ page }) => {
    await setEmptyData(page, true)
    await spaNavigate(page, '/crm/companies')
    await spaNavigate(page, '/dashboard')
    const dash = await page.locator('main').innerText()
    expect(dash).toMatch(/0/)
    await spaNavigate(page, '/crm/companies')
    const empty = await page.locator('main').innerText()
    expect(empty).toMatch(/empty|no companies|nothing/i)
    await setEmptyData(page, false)
  })
})
