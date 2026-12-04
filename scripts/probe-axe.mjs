/**
 * T19 axe-core probe: dumps every critical/serious violation node per page
 * into docs/axe-violations.json so violations can be fixed precisely.
 * Usage: node scripts/probe-axe.mjs [BASE_URL]
 */
import { chromium } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { mkdirSync, writeFileSync } from 'node:fs'

const BASE_URL = process.argv[2] || process.env.BASE_URL || 'http://127.0.0.1:5199'
const PAGES = [
  ['/login', 'login'],
  ['/dashboard', 'dashboard'],
  ['/lead-generation/search', 'globalSearch'],
  ['/lead-generation/history', 'searchHistory'],
  ['/lead-generation/tasks', 'crawlTasks'],
  ['/lead-generation/sources', 'dataSources'],
  ['/data-center/raw', 'rawData'],
  ['/data-center/cleaning', 'dataCleaning'],
  ['/data-center/duplicates', 'duplicateReview'],
  ['/data-center/imports', 'importHistory'],
  ['/crm/companies', 'companies'],
  ['/crm/companies/1042', 'companyDetail'],
  ['/crm/contacts', 'contacts'],
  ['/crm/pipeline', 'leadPipeline'],
  ['/crm/trade-records', 'tradeRecords'],
  ['/crm/timeline', 'customerTimeline'],
  ['/email/accounts', 'emailAccounts'],
  ['/email/templates', 'emailTemplates'],
  ['/email/campaigns', 'campaigns'],
  ['/email/sent', 'sentEmails'],
  ['/email/inbox', 'inbox'],
  ['/email/suppressions', 'suppression'],
  ['/followup/today', 'todayTasks'],
  ['/followup/overdue', 'overdueTasks'],
  ['/followup/rules', 'followupRules'],
  ['/followup/history', 'activityHistory'],
  ['/ai/company-analysis', 'companyAnalysis'],
  ['/ai/lead-scoring', 'leadScoring'],
  ['/ai/email-generator', 'emailGenerator'],
  ['/ai/reply-analysis', 'replyAnalysis'],
  ['/sales/opportunities', 'opportunities'],
  ['/sales/rfq', 'rfq'],
  ['/sales/quotation', 'quotation'],
  ['/analytics/source', 'sourcePerf'],
  ['/analytics/email', 'emailPerf'],
  ['/analytics/conversion', 'conversion'],
  ['/settings/mail', 'smtpImap'],
  ['/settings/ai', 'aiConfig'],
  ['/settings/api-keys', 'apiKeys'],
  ['/settings/followup', 'followupSettings'],
  ['/settings/backup', 'backup']
]

async function login(page) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' })
  await page.fill('input[placeholder*="邮箱"], input[placeholder*="mail"], input[type="email"]', 'demo@pcb.local')
  await page.fill('input[type="password"]', 'demo1234')
  await page.click('button[type="submit"], .login-card button')
  await page.waitForURL('**/dashboard', { timeout: 15000 })
  await page.waitForTimeout(800)
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' })
  const page = await ctx.newPage()
  await login(page)
  const out = []
  for (const [path, name] of PAGES) {
    await page.goto(`${BASE_URL}${path}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(900)
    const res = await new AxeBuilder({ page }).analyze()
    const bad = res.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
    for (const v of bad) {
      for (const node of v.nodes.slice(0, 4)) {
        out.push({
          page: name,
          rule: v.id,
          impact: v.impact,
          help: v.help,
          target: node.target,
          failureSummary: node.failureSummary,
          html: String(node.html).slice(0, 260)
        })
      }
    }
  }
  await browser.close()
  mkdirSync('docs', { recursive: true })
  writeFileSync('docs/axe-violations.json', JSON.stringify(out, null, 1), 'utf8')
  console.log(`wrote ${out.length} violation nodes across ${PAGES.length} pages`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
