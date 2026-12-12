import { execSync } from 'node:child_process'
import { expect, test } from '@playwright/test'

/**
 * J08：重启持久化（进程重启等价「容器重启」）。
 *
 * 真实链路：HTTPS 入口 → 真实后端（8080，PostgreSQL pcb_e2e）。
 * 步骤：登录 → UI 建公司 → 杀掉后端进程 → 以同样环境变量重启 → 轮询 /actuator/health
 * 直到 UP → 浏览器 reload，公司行仍在（数据在业务库而非内存/临时存储）。
 *
 * 后端进程由外部启动（与 m1-real.spec.ts 同一实例）；本用例结束时会把它留在运行态，
 * 便于后续用例复用；若用例失败，进程可能处于被杀状态，重跑前需手动重启。
 */

const email = process.env.E2E_EMAIL
const password = process.env.E2E_PASSWORD
const jar = process.env.E2E_BACKEND_JAR || 'E:\\pcb-system\\backend-java\\target\\pcb-lead-intelligence.jar'
const java = process.env.E2E_JAVA || 'E:\\AICache\\jdk\\jdk-21.0.13.1+2\\bin\\java.exe'
const logFile = process.env.E2E_RESTART_LOG || 'E:\\AICache\\app-j08-restart.log'
/** 重启必须连回同一个业务库，否则「重启后仍可读」不成立；默认值与 J24 联调库一致，可用环境变量覆盖。 */
const dbUrl = process.env.E2E_DB_URL || 'jdbc:postgresql://127.0.0.1:55432/pcb_j24_e2e'
const dbUsername = process.env.E2E_DB_USERNAME || 'postgres'
const dbPassword = process.env.E2E_DB_PASSWORD || 'postgres'

test.skip(!email || !password, 'E2E_EMAIL / E2E_PASSWORD 未设置，跳过真实联调')

const COMPANY_NAME = `E2E Restart ${Date.now()}`
const COMPANY_WEBSITE = `https://e2e-restart-${Date.now()}.example`

async function signIn(page: import('@playwright/test').Page) {
  await page.goto('/login')
  await page.locator('input[type="email"]').fill(email as string)
  await page.locator('input[type="password"]').fill(password as string)
  await page.locator('button:has-text("Sign in"), button[type="submit"]').first().click()
  await page.waitForURL('**/dashboard')
}

async function waitForBackendUp(timeoutMs = 90_000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch('http://127.0.0.1:8080/actuator/health')
      if (res.ok) {
        const body = await res.json() as { status?: string }
        if (body.status === 'UP') return
      }
    } catch {
      // 尚未启动，继续轮询
    }
    await new Promise((r) => setTimeout(r, 1500))
  }
  throw new Error('backend did not become healthy within timeout')
}

test('backend restart keeps the created company readable', async ({ page }) => {
  await signIn(page)

  // 1) UI 建公司（重启前落库）
  await page.goto('/crm/companies')
  await page.locator('button:has-text("Add Company"), button:has-text("新增公司")').first().click()
  const dialog = page.locator('.el-dialog:visible')
  await dialog.locator('input').nth(0).fill(COMPANY_NAME)
  await dialog.locator('input').nth(2).fill(COMPANY_WEBSITE)
  await dialog.locator('.el-select').first().click()
  await page.locator('.el-select-dropdown__item:visible').first().click()
  await dialog.locator('.el-form-item', { hasText: 'Source / evidence' }).locator('input').fill('Created by J08 restart persistence E2E')
  await dialog.locator('button:has-text("Create company"), button:has-text("创建公司")').first().click()
  // 列表按名称排序、分页 10 条：新公司可能落在第 2 页，用名称过滤定位
  await page.locator('input[placeholder="Name, domain or ID"]').fill(COMPANY_NAME)
  await page.locator('button:has-text("Search")').first().click()
  await expect(page.locator(`tr:has-text("${COMPANY_NAME}")`).first()).toBeVisible({ timeout: 15_000 })

  // 2) 杀掉后端（8080 监听进程）
  execSync(
    'powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }"',
    { shell: 'cmd.exe', stdio: 'ignore' }
  )
  await new Promise((r) => setTimeout(r, 3000))

  // 3) 以同一套环境变量重启（DB_URL/DB_USERNAME/DB_PASSWORD/FLYWAY_ENABLED 与启动时一致）
  execSync(
    `cmd.exe /c start "" /B "${java}" -jar "${jar}" > "${logFile}" 2>&1`,
    {
      shell: 'cmd.exe',
      stdio: 'ignore',
      env: {
        ...process.env,
        DB_URL: dbUrl,
        DB_USERNAME: dbUsername,
        DB_PASSWORD: dbPassword,
        FLYWAY_ENABLED: 'true',
        SERVER_PORT: '8080'
      }
    }
  )

  // 4) 等后端就绪
  await waitForBackendUp()

  // 5) reload：会话经 refresh cookie 恢复，公司行仍在（业务库持久化）
  await page.goto('/crm/companies')
  await page.locator('input[placeholder="Name, domain or ID"]').fill(COMPANY_NAME)
  await page.locator('button:has-text("Search")').first().click()
  await expect(page.locator(`tr:has-text("${COMPANY_NAME}")`).first()).toBeVisible({ timeout: 20_000 })
  await page.reload()
  await page.locator('input[placeholder="Name, domain or ID"]').fill(COMPANY_NAME)
  await page.locator('button:has-text("Search")').first().click()
  await expect(page.locator(`tr:has-text("${COMPANY_NAME}")`).first()).toBeVisible({ timeout: 20_000 })
})
