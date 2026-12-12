import { defineConfig, devices } from '@playwright/test'

/**
 * J08 真实后端联调配置（与 Mock 配置相互独立，可各自复跑）。
 *
 * - `npm run test:e2e` 走 playwright.config.ts（Mock 数据、Chromium、项目自带 webServer）。
 * - 本配置走真实链路：Vite 生产构建（`VITE_USE_MOCK=false`）+ 同源 HTTPS 入口
 *   （scripts/real-entry.mjs，静态 dist + /api 反代到真实后端）+ 已安装 Chrome。
 * - 真实后端由外部启动（本机 8080），因此 webServer 只负责前端入口。
 * - Owner 凭据由环境变量注入（E2E_EMAIL / E2E_PASSWORD），不写死在仓库。
 */
const baseURL = process.env.REAL_BASE_URL || 'https://127.0.0.1:5199'

export default defineConfig({
  testDir: './tests/e2e-real',
  testMatch: '**/*.spec.ts',
  outputDir: './node_modules/.cache/playwright-real',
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
    trace: 'off',
    // 真实入口是自签证书的 HTTPS：浏览器用 launchOptions，APIRequestContext 需要这一项
    // （它不继承 launchOptions 的 --ignore-certificate-errors，J24 全量回归发现）。
    ignoreHTTPSErrors: true,
    launchOptions: { args: ['--ignore-certificate-errors'] }
  },
  projects: [
    { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }
  ],
  webServer: {
    command: 'node scripts/real-entry.mjs',
    url: baseURL,
    env: {
      REAL_PORT: '5199',
      REAL_TLS_PFX: process.env.REAL_TLS_PFX || '',
      REAL_TLS_PASS: process.env.REAL_TLS_PASS || '',
      REAL_BACKEND: process.env.REAL_BACKEND || 'http://127.0.0.1:8080'
    },
    reuseExistingServer: true,
    ignoreHTTPSErrors: true,
    timeout: 120_000
  }
})
