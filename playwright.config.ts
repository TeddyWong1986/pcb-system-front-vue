import { defineConfig, devices } from '@playwright/test'

/**
 * T20 E2E configuration.
 * - `npm run test:e2e` starts the Vite dev server (mock mode) once for the whole run.
 * - Tests run serially (workers: 1): the mock dataset is per-context localStorage, but a
 *   single worker keeps console/error attribution unambiguous and the run reproducible.
 * - Use a dedicated port so the suite cannot pick up a developer's Vite server.
 */
const baseURL = 'http://127.0.0.1:5197'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  outputDir: './node_modules/.cache/playwright',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  timeout: 120_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    headless: true,
    viewport: { width: 1440, height: 900 },
    trace: 'off'
  },
  projects: [
    { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }
  ],
  webServer: {
    command: 'npm run dev -- --port 5197 --strictPort',
    url: baseURL,
    env: { VITE_USE_MOCK: 'true' },
    reuseExistingServer: false,
    timeout: 120_000
  }
})
