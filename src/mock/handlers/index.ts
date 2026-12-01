/**
 * Registry of all mock endpoint handlers. Each task adds its module here:
 *   T03 shell (companies search, notifications) · T04 auth · T07 dashboard / activities ·
 *   T08 lead generation · T09 data center · T10–T11 CRM · T12–T13 email · T14 follow-up · T15 AI ·
 *   T16 sales · T17 analytics · T18 settings.
 * Unregistered paths answer 501.
 */
import type { MockRouter } from '../adapter'
import { registerAuthHandlers } from './auth'
import { registerDatacenterHandlers } from './datacenter'
import { registerCoreHandlers } from './core'
import { registerDashboardHandlers } from './dashboard'
import { registerLeadgenHandlers } from './leadgen'

export function registerHandlers(router: MockRouter): void {
  registerCoreHandlers(router)
  registerAuthHandlers(router)
  // T07: Dashboard endpoints and activities feed
  registerDashboardHandlers(router)
  // T09: Data Center owns the raw-record + import-batch endpoints (full import pipeline) and
  // registers before T08 so its richer views win over the T08 minimal placeholders.
  registerDatacenterHandlers(router)
  // T08: sources, searches, crawl tasks, raw records, imports
  registerLeadgenHandlers(router)
}
