/**
 * T17 Analytics API (prototype `/analytics/*`).
 *
 * Read-only aggregation endpoints. All three accept the same period / filter query:
 * `days` (7 / 30 / 90 / 365 / all) or `from` + `to`, plus the page-specific filters.
 */
import { api, type ApiClient } from '@/api/http'
import type {
  AnalyticsConversion,
  AnalyticsEmailPerformance,
  AnalyticsQuery,
  AnalyticsSourcePerformance
} from '@/types'

export interface AnalyticsApi {
  /** GET /analytics/source-performance — leads per primary source (TBD-17). */
  sourcePerformance(query?: AnalyticsQuery): Promise<AnalyticsSourcePerformance>
  /** GET /analytics/email-performance — sending results + real replies. */
  emailPerformance(query?: AnalyticsQuery): Promise<AnalyticsEmailPerformance>
  /** GET /analytics/conversion — the full funnel from new lead to won. */
  conversion(query?: AnalyticsQuery): Promise<AnalyticsConversion>
}

export function createAnalyticsApi(client: ApiClient): AnalyticsApi {
  return {
    sourcePerformance(query) {
      return client.get<AnalyticsSourcePerformance>('/analytics/source-performance', query)
    },
    emailPerformance(query) {
      return client.get<AnalyticsEmailPerformance>('/analytics/email-performance', query)
    },
    conversion(query) {
      return client.get<AnalyticsConversion>('/analytics/conversion', query)
    }
  }
}

export const analyticsApi: AnalyticsApi = createAnalyticsApi(api)
