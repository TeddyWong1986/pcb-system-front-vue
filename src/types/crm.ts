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
  FollowupOutcome,
  FollowupTaskKind,
  FollowupTaskState,
  LeadGrade,
  LeadStatus,
  PageResult,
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

/** Contact stats of the Contacts page (prototype `GET /contacts` `stats`). */
export interface ContactStats {
  total: number
  contactable: number
  unverified: number
  blocked: number
  noEmail: number
  archived: number
}

export interface ContactListPage extends ContactPage {
  stats: ContactStats
}

export interface ContactImportIssue {
  row: number
  message: string
}

export interface ContactImportSample {
  row: number
  fullName: string
  company: string
  email: string | null
  jobTitle: string | null
}

/**
 * `POST /contacts/import-preview` (prototype `ctPrev`).
 * Contacts are matched to companies by exact website domain only — never by name, never created.
 */
export interface ContactImportPreview {
  rows: number
  create: number
  invalid: ContactImportIssue[]
  warnings: ContactImportIssue[]
  sample: ContactImportSample[]
}

export interface ContactImportPayload {
  fileName: string
  headers?: string[]
  rows: Record<string, string>[]
  delimiter?: string
  source: string
  license: string
  idempotencyKey: string
}

export interface ContactImportResult {
  id: string
  created: number
  failed: number
  status?: string
  replayed?: boolean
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

/** Stats of the Trade Records page (prototype `GET /customs/records` `stats`). */
export interface TradeRecordStats {
  total: number
  linked: number
  unlinked: number
  pcbHs: number
  unknownValue: number
  /** Currencies present on the records — never summed together. */
  currencies: string[]
}

export interface TradeRecordListPage extends PageResult<TradeRecordRow> {
  stats: TradeRecordStats
}

export interface TradeRecordHistoryEntry {
  at: number
  event: string
  reason?: string | null
}

/** `GET /customs/records/{id}`: row + link / unlink history. */
export interface TradeRecordDetail extends TradeRecordRow {
  history: TradeRecordHistoryEntry[]
}

/** `POST /customs/records/{id}/link`: companyId null = unlink. */
export interface TradeLinkPayload {
  companyId: number | null
  reason: string
}

export interface TradeImportIssue {
  row: number
  message: string
}

export interface TradeImportSample {
  row: number
  importer: string
  hs: string
  date: string
  value: string
  link: string
}

/**
 * `POST /customs/import-preview`. A record is linked only when `importer_domain` equals a company
 * domain — matching by importer name is never automatic (DATA-SOURCE §10).
 */
export interface TradeImportPreview {
  rows: number
  valid: number
  linked: number
  unlinked: number
  invalid: TradeImportIssue[]
  warnings: TradeImportIssue[]
  sample: TradeImportSample[]
}

export interface TradeImportPayload {
  fileName: string
  headers?: string[]
  rows: Record<string, string>[]
  delimiter?: string
  source: string
  license: string
  idempotencyKey: string
}

export interface TradeImportResult {
  id: string
  status: string
  linked: number
  unlinked: number
  failed: number
  replayed?: boolean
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
  /** T15: COMPANY_ANALYSIS = full run, LEAD_SCORE = scoring-only run. */
  type: 'COMPANY_ANALYSIS' | 'LEAD_SCORE'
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
  /** T15 workspace additions: suggested grade (null = not enough data), reasoning lines, run inputs. */
  suggestedGrade?: 'A' | 'B' | 'C' | 'D' | null
  reasoning?: string[]
  inputs?: {
    website?: string | null
    description?: string
    products?: string
    tradeRecords?: number
    run?: string
  }
}

/**
 * Row of `GET /followups?companyId=` (read-only view for the company detail Follow-up tab, T10,
 * served by the full T14 handler). Task actions belong to the Follow-up Center (T14); this page
 * never changes a task.
 */
export interface CompanyFollowupTask {
  id: number
  companyId: number
  companyName: string
  /** Best contact of the task ('' = none on record; addresses are never guessed). */
  contactName: string
  /** Plan label, e.g. "Day 7 · PCB capability". */
  type: string
  kind: FollowupTaskKind
  ruleId: string | null
  /** Epoch ms. */
  dueAt: number
  grade: LeadGrade
  countryCode: string
  state: FollowupTaskState
  outcome: FollowupOutcome | null
  /** Why the task was stopped (status change / archive / manual pause). */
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
