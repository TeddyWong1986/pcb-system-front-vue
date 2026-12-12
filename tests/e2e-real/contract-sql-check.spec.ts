import { execSync } from 'node:child_process'
import { expect, test } from '@playwright/test'

/**
 * J08 真实联调：接口/SQL 持续集成检查（业务库证据）。
 *
 * 说明：浏览器同源 HTTPS 链路由 m1-real.spec.ts 在真实 Chrome 中验证；
 * 本用例做接口级核对，直接打真实后端（HTTP :8080），避免 APIRequestContext
 * 对自签证书的 TLS 校验干扰；核对内容与走入口完全一致。
 *
 * 核对：
 * - 登录响应封套与 X-Request-Id；
 * - 公司列表分页 total 与数据库行数一致（SQL 计数证据）；
 * - Dashboard 计数与 SQL 聚合一致；
 * - 未认证访问受保护接口 401 封套。
 *
 * 数据库核对用 psql 直连 pcb_e2e（只读 COUNT 查询），把「接口数 = SQL 数」写进测试证据。
 */

const email = process.env.E2E_EMAIL
const password = process.env.E2E_PASSWORD

test.skip(!email || !password, 'E2E_EMAIL / E2E_PASSWORD 未设置，跳过真实联调')

const API = process.env.E2E_API_BASE || 'http://127.0.0.1:8080'
const PSQL = process.env.E2E_PSQL || 'E:\\AICache\\postgres\\pgsql\\bin\\psql.exe'
const DB = {
  host: process.env.E2E_DB_HOST || '127.0.0.1',
  port: process.env.E2E_DB_PORT || '55432',
  user: process.env.E2E_DB_USER || 'postgres',
  password: process.env.E2E_DB_PASSWORD || 'postgres',
  name: process.env.E2E_DB_NAME || 'pcb_j24_e2e'
}

async function sqlCount(sql: string): Promise<number> {
  const out = execSync(
    `"${PSQL}" -h ${DB.host} -p ${DB.port} -U ${DB.user} -d ${DB.name} -t -A -c "${sql.replace(/"/g, '\\"')}"`,
    { shell: 'cmd.exe', encoding: 'utf8', env: { ...process.env, PGPASSWORD: DB.password } }
  ).trim()
  return Number(out)
}

test.describe('J08 contract-vs-SQL reconciliation', () => {
  test('dashboard counts and company totals match the business database', async ({ request }) => {
    // 登录前先取 CSRF（双提交：X-CSRF-TOKEN 头 + pcb_csrf cookie）
    const csrfRes = await request.get(`${API}/api/v1/auth/csrf`)
    expect(csrfRes.status()).toBe(200)
    const csrfToken = (await csrfRes.json()).data.csrfToken as string

    // 登录
    const loginRes = await request.post(`${API}/api/v1/auth/login`, {
      data: { email, password },
      headers: { 'X-CSRF-TOKEN': csrfToken, 'X-Request-Id': 'e2e-reconcile-1' }
    })
    expect(loginRes.status()).toBe(200)
    expect(loginRes.headers()['x-request-id']).toBe('e2e-reconcile-1')
    const accessToken = (await loginRes.json()).data.accessToken as string
    const auth = { Authorization: `Bearer ${accessToken}` }
    const meRes = await request.get(`${API}/api/v1/auth/me`, { headers: auth })
    expect(meRes.status()).toBe(200)

    // 公司列表 total vs SQL COUNT（同口径：未归档）
    const listRes = await request.get(`${API}/api/v1/companies?page=1&size=10`, { headers: auth })
    expect(listRes.status()).toBe(200)
    const listBody = await listRes.json()
    const apiTotal: number = listBody.data.total
    const dbTotal = await sqlCount('SELECT COUNT(*) FROM companies WHERE archived_at IS NULL')
    expect(apiTotal).toBe(dbTotal)

    // Dashboard totalCompanies 与 SQL 一致
    const dashRes = await request.get(`${API}/api/v1/dashboard/overview?days=30`, { headers: auth })
    expect(dashRes.status()).toBe(200)
    const dashBody = await dashRes.json()
    expect(dashBody.data.totalCompanies).toBe(dbTotal)

    // 未认证访问受保护接口 → 401 封套
    const anon = await request.get(`${API}/api/v1/companies?page=1&size=10`)
    expect(anon.status()).toBe(401)
    const anonBody = await anon.json()
    expect(anonBody.code).toBe(401)
    expect(anonBody.details.errorKey).toBeTruthy()
  })
})
