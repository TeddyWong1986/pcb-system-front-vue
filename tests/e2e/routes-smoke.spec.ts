import { test, expect } from '@playwright/test'
import { PAGES } from './pages'
import { attachConsole, checkNoHorizontalScroll, goto, login, expectNoConsoleNoise } from './helpers'

const WIDTHS = [1440, 1024, 768, 390] as const

test.describe('T20 E2E — all-route smoke (41 routes x widths)', () => {
  for (const width of WIDTHS) {
    test(`all routes render without console errors at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      const console = attachConsole(page)
      await page.goto('/login')
      await expect(page.locator('input[type="email"]')).toBeVisible()
      expect(await checkNoHorizontalScroll(page), `horizontal overflow at /login`).toBe(true)
      await login(page)
      for (const p of PAGES) {
        await goto(page, p)
        expect(new URL(page.url()).pathname).toBe(p)
        await expect(page.locator('main h1'), `page ${p} did not render its title`).toBeVisible()
        await expect(page.locator('main .state--error'), `page ${p} rendered an error`).toHaveCount(0)
        expect(await checkNoHorizontalScroll(page), `horizontal overflow at ${p}`).toBe(true)
      }
      expectNoConsoleNoise(console)
    })
  }
})
