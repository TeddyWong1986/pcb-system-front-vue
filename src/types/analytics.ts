/**
 * Analytics wire types (T17; prototype mock-sales.js `/analytics/*`).
 *
 * Rules carried by these shapes:
 * - Unknown stays unknown: a rate without a denominator is `null` (shown as "—"), never 0%.
 * - Attribution is primary-source only — one company counts for exactly one source (TBD-17).
 * - SMTP "accepted" is not delivery: `delivered` / `opened` / `clicked` are always null and
 *   `tracking` says why (EMAIL-FLOW §7, TBD-13/14).
 */
import type { LeadGrade, LeadStatus, SourceCapability, SourceType } from './index'

/** Common filters of the three analytics pages (prototype `scope(q)`). */
export interface AnalyticsQuery {
  /** 7 / 30 / 90 / 365 / all. Ignored when `from` + `to` are set. */
  days?: number | string
  /** YYYY-MM-DD, inclusive. */
  from?: string
  /** YYYY-MM-DD, exclusive upper bound (the whole end day is included). */
  to?: string
  country?: string
  source?: string
  /** A / B / C / D / UNKNOWN (not graded). */
  grade?: string
  accountId?: number | string
}

export interface AnalyticsSourceRow {
  source: SourceType
  label: string
  /** Data source capability from Lead Generation → Data Sources; null = user import. */
  capability: SourceCapability | null
  leads: number
  qualified: number
  contacted: number
  replied: number
  opportunities: number
  won: number
  /** won ÷ leads; null when the source has no lead in the period. */
  conversionRate: number | null
}

export interface AnalyticsSourcePerformance {
  rows: AnalyticsSourceRow[]
  /** Companies in the period — the sum of `rows[].leads` (one company, one source). */
  total: number
  attribution: string
  demo: string
}

export interface AnalyticsTrendBucket {
  /** Epoch ms of the bucket start. */
  from: number
  /** MM-DD. */
  label: string
  sent: number
  accepted: number
  replies: number
}

export interface AnalyticsTemplateRow {
  id: number
  name: string
  sent: number
  accepted: number
  replies: number
  replyRate: number | null
}

export interface AnalyticsAccountRow {
  id: number
  email: string
  sent: number
  accepted: number
  failed: number
  replies: number
  replyRate: number | null
}

export interface AnalyticsEmailPerformance {
  sent: number
  accepted: number
  failed: number
  unknown: number
  bounced: number
  replies: number
  autoReplies: number
  unsubscribes: number
  /** replies ÷ accepted; null when nothing was accepted in the period. */
  replyRate: number | null
  delivered: null
  opened: null
  clicked: null
  tracking: { delivery: boolean; open: boolean; click: boolean; note: string }
  trend: AnalyticsTrendBucket[]
  step: 'day' | 'week' | 'month'
  byTemplate: AnalyticsTemplateRow[]
  byAccount: AnalyticsAccountRow[]
  definition: string
}

export interface AnalyticsFunnelStage {
  label: string
  count: number
  /** Conversion from the previous stage; null on the first stage or when the previous is 0. */
  fromPrev: number | null
  /** Conversion from the first stage; null when the first stage is 0. */
  fromTop: number | null
}

export interface AnalyticsGradeRow {
  /** A / B / C / D / Unknown. */
  grade: LeadGrade | 'Unknown'
  leads: number
  won: number
}

export interface AnalyticsConversion {
  stages: AnalyticsFunnelStage[]
  /** Companies that left before the funnel end (LOST / NURTURE / DO_NOT_CONTACT). */
  off: { status: LeadStatus; count: number }[]
  byGrade: AnalyticsGradeRow[]
  mapping: string
  cohort: string
}
