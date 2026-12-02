/**
 * CRM wire types (T10; prototype mock-crm.js views + ui/docs/UI-PAGE-MAP.md companies / companyDetail).
 *
 * Rules carried by these shapes:
 * - Unknown stays unknown: nullable fields are `null`, never 0 / '' as a stand-in.
 * - `contacts` on a company is derived from the contact records (archived contacts excluded).
 * - Contactability is computed by the backend (suppression, DNC, bounce, unsubscribe) — the UI only
 *   displays it, it never re-derives "can we email this person" on its own.
 */
import type {
  Currency,
  EmailVerificationStatus,
  FollowupTaskState,
  LeadGrade,
  LeadStatus,
  SourceType,
  TimelineCategory
} from './index'

/** Where a contact came from (prototype mock-crm.js `CONTACT_SOURCES`). */
export type ContactSource = 'WEBSITE' | 'CSV_IMPORT' | 'MANUAL' | 'EXHIBITION'

/**
 * Contactability badge (prototype mock-crm.js `contactability`).
 * OK / UNVERIFIED / BLOCKED / NO_EMAIL / ARCHIVED — `reason` is always shown to the user.
 */
export type ContactabilityState = 'OK' | 'UNVERIFIED' | 'BLOCKED' | 'NO_EMAIL' | 'ARCHIVED'

export interface Contactability {
  state: ContactabilityState
  label: string
  reason: string
}

/** Row of `GET /companies` / `GET /companies/{id}` (prototype mock-crm.js `cview`). */
export interface CompanyRow {
  id: number
  companyName: string
  legalName: string | null
  /** '' = no website on record (never guessed). */
  website: string
  domain: string
  countryCode: string
  countryName: string
  region: string | null
  city: string | null
  address: string | null
  industry: string | null
  companyType: string
  employeeSize: string | null
  annualRevenue: number | null
  revenueCurrency: Currency | null
  revenuePeriod: string | null
  revenueSource: string | null
  products: string | null
  description: string | null
  pcbRelated: boolean | null
  leadScore: number | null
  leadGrade: Exclude<LeadGrade, 'UNKNOWN'> | null
  leadStatus: LeadStatus
  source: SourceType
  sourceLabel: string
  contacts: number
  lastContactAt: string | null
  nextFollowupAt: string | null
  createdAt: string
  updatedAt: string
  completeness: number
  version: number
  archived: boolean
  archivedAt: string | null
  archivedBy: string | null
  /** Company this record was merged into (archived records only, TBD-08). */
  mergedInto: number | null
  archiveReason: string | null
  openFollowups: number
  email: string | null
}

export interface CompanyStats {
  total: number
  A: number
  B: number
  C: number
  D: number
  unknown: number
  archived: number
}

export interface CompanyListPage {
  records: CompanyRow[]
  total: number
  page: number
  size: number
  stats: CompanyStats
}

/** Demo customer stage bar (prototype `stage`, mapping TBD-18). */
export interface CompanyStage {
  stages: string[]
  /** Index of the reached stage; null = off the main path. */
  reached: number | null
  offPath: LeadStatus | null
  mapping: string
}

export interface CompanyDetail extends CompanyRow {
  stage: CompanyStage
}

/** `GET /companies/{id}/contacts` row (prototype `ctview`). */
export interface ContactRow {
  id: string
  companyId: number
  companyName: string
  companyArchived: boolean
  firstName: string | null
  lastName: string | null
  fullName: string
  jobTitle: string | null
  department: string | null
  email: string | null
  emailStatus: EmailVerificationStatus | null
  phone: string | null
  linkedinUrl: string | null
  country: string
  source: ContactSource
  sourceLabel: string
  createdAt: number
  updatedAt: number
  archived: boolean
  version: number
  contactability: Contactability
  /** Other companies that already store this email (TBD-28). */
  crossCompanyEmail: number[]
}

export interface ContactPage {
  records: ContactRow[]
  total: number
  page: number
  size: number
}

export interface ContactPayload {
  companyId: number
  firstName?: string
  lastName?: string
  fullName?: string
  jobTitle?: string
  department?: string
  email?: string
  phone?: string
  linkedinUrl?: string
  country?: string
  source: ContactSource
  sourceUrl?: string
  emailStatus?: EmailVerificationStatus
  version?: number
}

/** PCB evidence of a customs record (prototype `REL`). */
export type PcbRelevance = 'PCB_HS' | 'VERIFY' | 'NOT_PCB'

export interface TradeRecordRow {
  id: string
  importer: string
  exporter: string | null
  hsCode: string
  hsVersion: string
  description: string | null
  pcbRelevance: PcbRelevance
  shipmentDate: string
  quantity: number | null
  quantityUnit: string | null
  weight: number | null
  weightUnit: string | null
  value: number | null
  currency: Currency | null
  originCountry: string | null
  destinationCountry: string | null
  provider: string
  sourceRecordId: string | null
  companyId: number | null
  companyName: string | null
  companyArchived: boolean
  linkedBy: 'IMPORTER_DOMAIN' | 'MANUAL' | null
  linkedAt: number | null
  importedAt: number
  importId: string | null
}

export interface CompanyTradeSummary {
  total: number
  pcbHs: number
  lastPcb: string | null
  /** Currencies are never added together (PRD). */
  valueByCurrency: Record<string, number>
  unknownValue: number
}

export interface CompanyTradePage {
  records: TradeRecordRow[]
  total: number
  page: number
  size: number
  summary: CompanyTradeSummary
}

/** One email of the company email history (prototype `GET /companies/{id}/emails`). */
export interface CompanyEmailRow {
  id: number
  companyId: number
  direction: 'OUTBOUND' | 'INBOUND'
  subject: string | null
  to: string | null
  from: string | null
  /** Epoch ms. */
  at: number
  /** OUTBOUND only. */
  smtpStatus?: 'ACCEPTED' | 'FAILED'
  bounced?: boolean
  /** INBOUND only: absent = REPLY (auto-replies and bounces are never counted as replies). */
  kind?: 'REPLY' | 'AUTO_REPLY' | 'BOUNCE'
  handled?: boolean
  jobId?: number | null
}

export interface CompanyEmailSummary {
  sent: number
  accepted: number
  failed: number
  bounced: number
  replies: number
  pendingReplies: number
  /** Always null: no reliable provider events yet (EMAIL-FLOW §7). */
  delivered: null
}

export interface CompanyEmailHistory {
  records: CompanyEmailRow[]
  summary: CompanyEmailSummary
}

/** Row of `GET /companies/{id}/sources` (prototype `sources`). */
export interface CompanySourceRow {
  rawId: string | null
  sourceType: SourceType
  sourceLabel: string
  provider: string | null
  sourceUrl: string | null
  providerRecordId: string | null
  collectedAt: number
  licenseBasis: string | null
  link: string
  taskId: string | null
  importId: string | null
  status: string | null
  mergedCompanyId?: number
}

export interface CompanySources {
  records: CompanySourceRow[]
  seedOnly: boolean
  primary: { source: SourceType; label: string }
}

export interface CompanyTimelineRef {
  kind: string
  id: string | number
  route?: string
}

export interface CompanyTimelineEvent {
  at: number
  category: TimelineCategory
  type: string
  title: string
  detail: string | null
  ref: CompanyTimelineRef | null
  tone: '' | 'success' | 'warning' | 'danger' | 'info'
}

export interface CompanyTimelineCategory {
  key: TimelineCategory
  label: string
  count: number
}

export interface CompanyTimeline {
  records: CompanyTimelineEvent[]
  categories: CompanyTimelineCategory[]
  stage: CompanyStage
}

/** One AI analysis run (prototype mock-crm.js `analyze`). Demo fixtures only. */
export interface AnalysisEvidence {
  kind: 'TRADE' | 'URL'
  id: string
  text: string
}

export interface AnalysisFactor {
  key: string
  label: string
  weight: number
  /** null = unknown — scores nothing, never full marks. */
  score: number | null
}

export interface CompanyAnalysis {
  id: string
  companyId: number
  createdAt: number
  model: string
  promptVersion: string
  type: 'COMPANY_ANALYSIS'
  result: {
    businessOverview: string
    pcbRelevance: string
    pcbaRelevance: string
    potentialProducts: string[]
    purchasingEvidence: AnalysisEvidence[]
    outreachAngle: string
    missingInformation: string[]
    evidence: AnalysisEvidence[]
  }
  score: {
    total: number
    knownWeight: number
    breakdown: AnalysisFactor[]
  }
  confidence: 'High' | 'Medium' | 'Low'
}

/**
 * Row of `GET /followups?companyId=` (read-only view for the company detail Follow-up tab, T10).
 * Task actions belong to the Follow-up Center (T14); this page never changes a task.
 */
export interface CompanyFollowupTask {
  id: number
  companyId: number
  companyName: string
  /** Stored recipient of the task ('' = none on record). */
  contact: string
  /** Demo plan label, e.g. "Day 7 · PCB capability". */
  type: string
  /** Epoch ms. */
  dueAt: number
  grade: LeadGrade
  countryCode: string
  state: FollowupTaskState
  /** Why the task was stopped (status change / archive). */
  stopReason: string | null
  stoppedAt: number | null
}

export interface CompanyFollowupList {
  records: CompanyFollowupTask[]
  total: number
}

/** Body of `PUT /companies/{id}` (fields + optional status change + optimistic lock). */export interface CompanyUpdatePayload {
  fields?: Record<string, unknown>
  leadStatus?: LeadStatus
  reason?: string
  version?: number
}

export interface CompanyUpdateResult extends CompanyDetail {
  changes: { field: string; before: unknown; after: unknown }[]
  stopped: number
  stopState: 'CANCELLED' | 'PAUSED' | null
}

export interface CompanyCreatePayload {
  companyName: string
  website: string
  countryCode: string
  legalName?: string
  region?: string
  city?: string
  address?: string
  industry?: string
  companyType?: string
  employeeSize?: string
  annualRevenue?: number | string | null
  revenueCurrency?: string | null
  revenuePeriod?: string
  products?: string
  description?: string
  pcbRelated?: boolean | string | null
  email?: string
  /** Required: facts must have a source (DATA-SOURCE §10). */
  sourceNote: string
}

export interface CompanyArchiveResult {
  id: number
  stoppedTasks: number
}
