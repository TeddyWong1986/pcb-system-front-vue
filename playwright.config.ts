import { defineConfig, devices } from '@playwright/test'

/**
 * T20 E2E configuration.
 * - `npm run test:e2e` starts the Vite dev server (mock mode) once for the whole run.
 * - Tests run serially (workers: 1): the mock dataset is per-context localStorage, but a
 *   single worker keeps console/error attribution unambiguous and the run reproducible.
 * - Base URL is the dev server on 127.0.0.1:5173 (vite.config.ts).
 */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  timeout: 120_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://127.0.0.1:5173',
    headless: true,
    viewport: { width: 1440, height: 900 },
    trace: 'off'
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } }
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: true,
    timeout: 120_000
  }
})
