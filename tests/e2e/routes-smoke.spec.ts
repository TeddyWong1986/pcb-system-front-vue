import { test, expect } from '@playwright/test'
import { PAGES } from './pages'
import { attachConsole, checkNoHorizontalScroll, goto, login, expectNoConsoleNoise } from './helpers'

const WIDTHS = [1440, 1024, 390] as const

test.describe('T20 E2E — all-route smoke (41 routes x widths)', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
  })

  for (const width of WIDTHS) {
    test(`all routes render without console errors at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      const console = attachConsole(page)
      for (const p of PAGES) {
        await goto(page, p)
        // The shell must render its content area (no blank screen)
        const main = await page.locator('main').innerText().catch(() => '')
        expect(main.trim().length, `page ${p.path} rendered empty`).toBeGreaterThan(0)
        expect(await checkNoHorizontalScroll(page), `horizontal overflow at ${p.path}`).toBe(true)
      }
      // /login itself renders (a fresh page: the guard would redirect the logged-in one)
      const loginPage = await page.context().newPage()
      await loginPage.goto('/login')
      await expect(loginPage.locator('input[type="email"]')).toBeVisible()
      await loginPage.close()
      expectNoConsoleNoise(console)
    })
  }
})
