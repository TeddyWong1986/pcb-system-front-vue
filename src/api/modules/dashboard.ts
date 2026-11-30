/**
 * Dashboard API (UI-PAGE-MAP Dashboard; API-SPEC §9). T02: signatures only — the mock handlers
 * and the page arrive in T07. Response shapes = prototype mock.js `/dashboard/*` (TBD-17).
 * Note: UI-PAGE-MAP also lists GET /dashboard/email-stats; the prototype dashboard takes its email
 * cards from /dashboard/overview and never calls it, so it is not exposed here (DECISION, see
 * VUE-PROGRESS T02).
 */
import { api, type ApiClient } from '@/api/http'
import type {
  ConversionStats,
  CountryStats,
  DashboardOverview,
  DashboardRangeQuery,
  FollowupStatsResponse,
  GradeStats,
  LeadsTrend,
  NotificationItem,
  PendingReplies,
  SourceStats
} from '@/types'

/** One activity event from GET /activities (T07). */
export interface DashboardActivity {
  /** "company" | "email" | "reply" | "stop" */
  type: string
  text: string
  /** Epoch milliseconds. */
  at: number
  /** In-app route. */
  route: string
}

export interface DashboardApi {
  getOverview(query?: DashboardRangeQuery): Promise<DashboardOverview>
  getLeadsTrend(query?: DashboardRangeQuery): Promise<LeadsTrend>
  getSourceStats(): Promise<SourceStats>
  getConversion(): Promise<ConversionStats>
  getFollowupStats(): Promise<FollowupStatsResponse>
  getCountryStats(): Promise<CountryStats>
  getGradeStats(): Promise<GradeStats>
  getPendingReplies(): Promise<PendingReplies>
  /** Recent business activities (T07). */
  getActivities(): Promise<DashboardActivity[]>
  /** Header notifications (T03). */
  listNotifications(): Promise<NotificationItem[]>
}

export function createDashboardApi(client: ApiClient): DashboardApi {
  return {
    getOverview: (query = {}) => client.get<DashboardOverview>('/dashboard/overview', query),
    getLeadsTrend: (query = {}) => client.get<LeadsTrend>('/dashboard/leads-trend', query),
    getSourceStats: () => client.get<SourceStats>('/dashboard/source-stats'),
    getConversion: () => client.get<ConversionStats>('/dashboard/conversion'),
    getFollowupStats: () => client.get<FollowupStatsResponse>('/dashboard/followup-stats'),
    // candidate endpoint (API-SPEC §11)
    getCountryStats: () => client.get<CountryStats>('/dashboard/country-stats'),
    // candidate endpoint (API-SPEC §11)
    getGradeStats: () => client.get<GradeStats>('/dashboard/grade-stats'),
    // candidate endpoint (API-SPEC §11)
    getPendingReplies: () => client.get<PendingReplies>('/dashboard/pending-replies'),
    getActivities: () => client.get<DashboardActivity[]>('/activities'),
    // candidate endpoint (API-SPEC §11) — not in API-SPEC / UI-PAGE-MAP; prototype mock.js only
    listNotifications: () => client.get<NotificationItem[]>('/notifications')
  }
}

export const dashboardApi: DashboardApi = createDashboardApi(api)
