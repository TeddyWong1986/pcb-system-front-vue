/**
 * Registry of all mock endpoint handlers. Each task adds its module here:
 *   T03 shell (companies search, notifications) · T04 auth · T07 dashboard / activities ·
 *   T08 lead generation · T09 data center · T10–T11 CRM · T12–T13 email · T14 follow-up · T15 AI ·
 *   T16 sales · T17 analytics · T18 settings.
 * Unregistered paths answer 501.
 */
import type { MockRouter } from '../adapter'
import { registerAuthHandlers } from './auth'
import { registerCrmHandlers } from './crm'
import { registerDatacenterHandlers } from './datacenter'
import { registerCoreHandlers } from './core'
import { registerDashboardHandlers } from './dashboard'
import { registerEmailHandlers } from './email'
import { registerAiHandlers } from './ai'
import { registerFollowupHandlers } from './followup'
import { registerLeadgenHandlers } from './leadgen'
import { registerTradeHandlers } from './trade'
import { registerSalesHandlers } from './sales'
import { registerAnalyticsHandlers } from './analytics'
import { registerSettingsHandlers } from './settings'

export function registerHandlers(router: MockRouter): void {
  // T10: CRM registers first so its full GET /companies (filters, stats, archived switch) replaces
  // the T03 search-only version in core.ts. `/companies/{id}` uses a digits-only pattern, so the
  // T09 import endpoints (/companies/import-preview …) are untouched.
  registerCrmHandlers(router)
  registerCoreHandlers(router)
  registerAuthHandlers(router)
  // T07: Dashboard endpoints and activities feed
  registerDashboardHandlers(router)
  // T09: Data Center owns the raw-record + import-batch endpoints (full import pipeline) and
  // registers before T08 so its richer views win over the T08 minimal placeholders.
  registerDatacenterHandlers(router)
  // T11: Trade Records page (`/customs/*`) — company tabs stay in crm.ts.
  registerTradeHandlers(router)
  // T08: sources, searches, crawl tasks, raw records, imports
  registerLeadgenHandlers(router)
  // T15: AI workspace — registers BEFORE email so its POST /ai/emails/analyze (which also
  // records an AI run) shadows the T12 minimal version in email.ts.
  registerAiHandlers(router)
  // T12: Email Accounts / Email Templates / preview / precheck / send / IMAP sync.
  registerEmailHandlers(router)
  // T14: Follow-up Center (tasks, plan rules, activity history) — must register after email so
  // the onEmailAccepted hook registration exists and /followups/today|calendar win the routes.
  registerFollowupHandlers(router)
  // T16: Sales — opportunities / RFQs / quotations (prefill needs the email analyzeText helper).
  registerSalesHandlers(router)
  // T17: Analytics — read-only aggregation over companies / emails / opportunities / suppressions.
  registerAnalyticsHandlers(router)
  // T18: Settings (SMTP/IMAP uses the T12 account routes), AI configuration, backups, exports.
  registerSettingsHandlers(router)
}
