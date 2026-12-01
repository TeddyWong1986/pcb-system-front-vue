/**
 * Storage shapes of the mock database (prototype `PCB_MOCK._raw`). These are the mock's internal
 * records, not API VOs — handlers map them to the response shapes in src/types.
 * Later tasks add their collections to `MockData` (and bump MOCK_SCHEMA_VERSION in db.ts).
 */
import type { FollowupTaskState, InboundKind, LeadGrade, LeadStatus, ProcessingStatus, SmtpStatus, SourceCapability, SourceType } from '@/types'

/** Stored grade: null = not graded yet (shown as UNKNOWN). */
export type StoredGrade = Exclude<LeadGrade, 'UNKNOWN'> | null

export interface MockCompany {
  id: number
  companyName: string
  countryCode: string
  countryName: string
  website: string
  domain: string
  companyType: string
  /** Number of contacts (prototype field; T10/T11 derive it from contact records). */
  contacts: number
  leadGrade: StoredGrade
  leadStatus: LeadStatus
  source: SourceType
  createdAt: string
  lastContactAt: string | null
  nextFollowupAt: string | null
  completeness: number
  archivedAt?: string
  archivedBy?: string
}

export interface MockOutboundEmail {
  id: number
  companyId: number
  direction: 'OUTBOUND'
  smtpStatus: SmtpStatus
  bounced: boolean
  /** Epoch ms. */
  at: number
}

export interface MockInboundEmail {
  id: number
  companyId: number
  direction: 'INBOUND'
  handled: boolean
  /** Absent on seed records = REPLY (prototype `!e.kind || e.kind === 'REPLY'`). */
  kind?: InboundKind
  at: number
}

export type MockEmail = MockOutboundEmail | MockInboundEmail

export interface MockTask {
  id: number
  companyId: number
  companyName: string
  contact: string
  type: string
  /** Epoch ms. */
  dueAt: number
  grade: StoredGrade
  countryCode: string
  /** Absent on seed records = PENDING (prototype `!t.state || t.state === 'PENDING'`). */
  state?: FollowupTaskState
}

// ---------- Lead Generation (T08; prototype mock-leadgen.js internal records) ----------

export interface MockSource {
  id: string
  name: string
  type: string
  capability: SourceCapability
  provider: string | null
  license: string | null
  credentialRef: string | null
  credentialHint: string | null
  rateLimit: number | null
  scope: string
  lastTestAt: number | null
  lastTestResult: string | null
  lastTestMessage: string | null
  reason: string | null
  note: string
  /** Demo simulation knobs (not sent to the client). */
  failRate: number
  missingWebsite: number
  emailRate: number
  knowsTotal: boolean
  enabled: boolean
}

export interface MockSearch {
  id: string
  keyword: string
  countryCode: string
  countryName: string
  region: string | null
  industry: string | null
  product: string | null
  companyType: string | null
  limit: number
  sources: string[]
  filters: { websiteRequired: boolean; emailRequired: boolean }
  createdAt: number
  idempotencyKey: string | null
}

export interface MockCrawlTask {
  id: string
  searchId: string
  source: string
  keyword: string
  countryCode: string
  countryName: string
  limit: number
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'PARTIAL_SUCCESS' | 'FAILED' | 'CANCELLED'
  attempt: number
  found: number
  stored: number
  duplicates: number
  failed: number
  filtered: number
  processed: number
  target: number
  knowsTotal: boolean
  page: number
  createdAt: number
  startedAt: number | null
  finishedAt: number | null
  error: string | null
  /** Demo simulation knobs. */
  failTrigger: boolean
  cancelRequested: boolean
  failRate: number | null
  retrying: boolean
  ticks: number
  /** Seed-only knob: request a cooperative cancel after N processed pages (seeded history). */
  cancelAfter?: number
}

export interface MockSearchResult {
  id: string
  rawId: string
  taskId: string
  searchId: string
  source: string
  companyName: string
  countryCode: string
  countryName: string
  region: string | null
  website: string | null
  domain: string
  email: string | null
  industry: string
  companyType: string
  collectedAt: number
  completeness: number
  status: 'NEW' | 'IN_CRM' | 'SUSPECTED' | 'IMPORTED' | 'LINKED' | 'IN_REVIEW' | 'REJECTED'
  companyId: number | null
}

export interface MockRawRecord {
  id: string
  resultId: string
  taskId: string
  searchId: string
  provider: string | null
  sourceType: string
  sourceUrl: string
  providerRecordId: string | null
  keyword: string
  collectedAt: number
  licenseBasis: string | null
  idempotencyKey: string
  processingStatus: ProcessingStatus | 'RAW'
  payload: Record<string, unknown>
}

export interface MockTaskLog {
  at: number
  level: 'INFO' | 'WARN' | 'ERROR'
  attempt: number
  msg: string
}

/** Minimal import batch (prototype runImports calls `POST /imports`); T09 extends the shape. */
export interface MockImportBatch {
  id: string
  type: string
  label: string
  total: number
  createdAt: number
}

export interface LeadgenData {
  sources: MockSource[]
  searches: MockSearch[]
  ctasks: MockCrawlTask[]
  results: MockSearchResult[]
  raws: MockRawRecord[]
  logs: Record<string, MockTaskLog[]>
  imports: MockImportBatch[]
}

export interface MockData {
  companies: MockCompany[]
  archived: MockCompany[]
  emails: MockEmail[]
  tasks: MockTask[]
  /** T08: sources, searches, crawl tasks, results, raw records, logs, import batches. */
  leadgen: LeadgenData
  /** Id counters per entity prefix, so new ids continue after a reload (prototype `M._seq`). */
  seq: Record<string, number>
}
