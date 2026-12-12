/**
 * Data Center wire shapes (T09; UI-PAGE-MAP Raw Data / Data Cleaning / Duplicate Review / Import History,
 * field names follow prototype ui/prototype/assets/mock-datacenter.js views).
 *
 * TBD-04: the normalization / review model is provisional (rule set + review case fields).
 * TBD-08: duplicate scoring and merge evidence are a demo algorithm; ambiguity is never auto-resolved.
 * TBD-24: partial-failure policy — valid rows are imported, failed rows are reported per row.
 */
import type { ProcessingStatus } from './index'

/** 7 processing statuses of a raw record (prototype `PROC`). */
export type RawProcessingStatus = ProcessingStatus

/** Normalized layer status (prototype `NORMS`); PENDING = no normalized version yet. */
export type NormalizeStatus = 'PENDING' | 'CLEANED' | 'FAILED'

export type EmailCheckStatus = 'VALID' | 'INVALID' | 'FREEMAIL' | 'DOMAIN_MISMATCH' | 'UNCHECKED'

/** Cleaning rules (prototype `RULES_DEFAULT`); a disabled rule copies the trimmed raw value. */
export interface NormalizeRules {
  name: boolean
  country: boolean
  url: boolean
  email: boolean
  completeness: boolean
}

export interface NormalizeIssue {
  field: string
  level: 'error' | 'warning'
  message: string
  /** Only ever a suggestion — never applied automatically. */
  suggestion?: string | null
}

export interface NormalizeChange {
  field: string
  before: string | null
  after: string | null
  /** Human readable rule / reason ("Manual correction" for overrides). */
  rule: string
}

export interface NormalizedFields {
  companyName: string | null
  legalForm?: string | null
  countryCode: string | null
  countryName?: string | null
  website: string | null
  domain: string | null
  email: string | null
  emailStatus?: EmailCheckStatus | null
  phone: string | null
  industry: string | null
  companyType: string | null
  /** 0–100, share of the 7 key fields present. */
  completeness: number
  normalizedName?: string
}

/** Original values of a raw record, exactly as received (source of every normalization). */
export interface RawOriginal {
  companyName: string
  /** Legal form typed by the source (usually split out of the name by the cleaning rules). */
  legalForm?: string | null
  website: string | null
  email: string | null
  country: string
  phone: string | null
  industry: string | null
  companyType: string | null
}

export interface RawEvent {
  at: number
  event: string
  detail: string | null
}

export interface RejectionInfo {
  reason: string
  note: string | null
  at: number
}

export interface RawDataRow {
  id: string
  sourceType: string
  sourceName: string
  provider: string | null
  originalName: string | null
  originalWebsite: string | null
  originalEmail: string | null
  originalCountry: string | null
  normalizedName: string | null
  normStatus: NormalizeStatus
  collectedAt: number
  processingStatus: RawProcessingStatus
  taskId: string | null
  searchId: string | null
  importId: string | null
  companyId: number | null
  caseId: string | null
}

/** Counts per processing status (null never shown — unknown stays unknown). */
export interface RawDataStats {
  total: number
  RAW: number
  NORMALIZED: number
  FAILED: number
  IN_REVIEW: number
  IMPORTED: number
  LINKED: number
  REJECTED: number
}

export interface RawDataPage extends PageLike<RawDataRow> {
  stats: RawDataStats
}

export interface RawRecordDetail {
  id: string
  sourceType: string
  sourceName: string
  provider: string | null
  sourceUrl: string
  providerRecordId: string | null
  keyword: string | null
  collectedAt: number
  licenseBasis: string | null
  idempotencyKey: string
  processingStatus: RawProcessingStatus
  payload: Record<string, unknown>
  original: RawOriginal
  companyId: number | null
  caseId: string | null
  importId: string | null
  taskId: string | null
  searchId: string | null
  rejection: RejectionInfo | null
  history: RawEvent[]
}

export interface NormalizedRecordRow {
  rawId: string
  sourceType: string
  processingStatus: RawProcessingStatus
  normStatus: NormalizeStatus
  original: RawOriginal
  fields: NormalizedFields | null
  errors: number
  warnings: number
  issueText: string
  version: number
  normalizedAt: number | null
  manual: boolean
  editable: boolean
}

export interface ManualCorrection {
  at: number
  by: string
  note: string
  fields: string[]
}

export interface NormalizedRecordDetail extends NormalizedRecordRow {
  issues: NormalizeIssue[]
  changes: NormalizeChange[]
  rules: NormalizeRules
  ruleVersion: string
  overrides: Record<string, string>
  manualHistory: ManualCorrection[]
}

export interface NormalizedDataStats {
  total: number
  pending: number
  cleaned: number
  failed: number
  ready: number
}

/** `?tab=` of the Data Cleaning page (READY = cleaned and importable). */
export type NormalizedTab = 'PENDING' | 'READY' | 'CLEANED' | 'FAILED' | 'ALL'

export interface NormalizedDataPage extends PageLike<NormalizedRecordRow> {
  stats: NormalizedDataStats
  ruleVersion: string
}

export interface NormalizeRequest {
  rawIds?: string[]
  scope?: 'ALL_PENDING'
  rules?: Partial<NormalizeRules>
}

export interface NormalizeRunResult {
  processed: number
  cleaned: number
  failed: number
  skipped: number
  ruleVersion: string
  skippedIds: string[]
}

export interface CorrectionPayload {
  overrides: Record<string, string>
  /** Required for the audit trail. */
  note: string
  /** Optimistic concurrency check; a different version answers 409. */
  version?: number
}

export interface ReviewDecisionPayload {
  decision: 'REJECT' | 'REOPEN'
  reason?: string
  note?: string
}

// ---------- Duplicate Review ----------

export type DuplicateCaseType = 'INCOMING' | 'CRM_PAIR'
export type DuplicateCaseStatus = 'OPEN' | 'RESOLVED' | 'CLOSED'
export type DuplicateAction = 'KEEP_A' | 'KEEP_B' | 'MERGE' | 'DIFFERENT' | 'AUTO_CLOSED'
export type EvidenceLevel = 'strong' | 'medium' | 'differs'

export interface DuplicateEvidence {
  rule: string
  level: EvidenceLevel
  label: string
  a: string
  b: string
}

/** One side of a comparison (a CRM company or an incoming raw record). */
export interface DuplicateRecord {
  kind: 'COMPANY' | 'RAW'
  id: number | string
  companyName: string | null
  domain: string | null
  website: string | null
  email: string | null
  countryCode: string
  countryName?: string | null
  source: string
  companyType: string | null
  phone: string | null
  contacts: number
  createdAt: string
  leadStatus?: string | null
  leadGrade?: string | null
  archived?: boolean
  emailStatus?: EmailCheckStatus | null
}

export interface DuplicateDecision {
  action: DuplicateAction
  at: number
  by: string
  note: string | null
  fields?: Record<string, string> | null
  result?: {
    companyId?: number
    createdCompanyId?: number
    archivedCompanyId?: number
    changes?: NormalizeChange[]
  }
}

export interface DuplicateCase {
  id: string
  type: DuplicateCaseType
  status: DuplicateCaseStatus
  createdAt: number
  detectedBy: string
  score: number
  confidence: 'High' | 'Medium' | 'Low'
  evidence: DuplicateEvidence[]
  a: DuplicateRecord | null
  b: DuplicateRecord | null
  decision: DuplicateDecision | null
}

export interface MergeField {
  key: string
  label: string
  mergeable: boolean
  a: string | number | null
  b: string | number | null
  same: boolean
}

export interface DuplicateCaseDetail extends DuplicateCase {
  fields: MergeField[]
  /** True when one side no longer exists in CRM (case cannot be resolved). */
  missing: boolean
}

export interface DuplicateStats {
  open: number
  resolved: number
  merged: number
  kept: number
  different: number
  closed: number
}

export interface DuplicateCasePage extends PageLike<DuplicateCase> {
  stats: DuplicateStats
}

export interface ResolveDuplicatePayload {
  action: DuplicateAction
  /** Merge choice per field: `{ companyName: 'a' | 'b' }`. */
  fields?: Record<string, string>
  note?: string
  idempotencyKey?: string
}

export interface DedupeScanResult {
  scanned: number
  newCases: string[]
  openCases: number
}

// ---------- Import History ----------

/** Batch type on the wire: the backend CHECK only accepts RAW / CSV / EXCEL.
 *  Search results and Data Center records both report as RAW (the label says which entry produced them). */
export type ImportBatchType = 'RAW' | 'CSV' | 'EXCEL'
export type ImportBatchStatus = 'PROCESSING' | 'COMPLETED' | 'PARTIAL_SUCCESS' | 'FAILED'
export type ImportRowOutcome = 'CREATED' | 'LINKED' | 'REVIEW' | 'SKIPPED' | 'FAILED'

export interface ImportBatchView {
  id: string
  type: ImportBatchType
  typeLabel: string
  label: string
  fileName: string | null
  entity: string
  total: number
  processed: number
  /** Rows that created a company. */
  success: number
  /** Linked + sent to review — the two duplicate outcomes. */
  duplicates: number
  linked: number
  review: number
  skipped: number
  failed: number
  status: ImportBatchStatus
  createdAt: number
  finishedAt: number | null
  source: string | null
  license: string | null
  delimiter: string | null
  encoding: string | null
  fileError: string | null
  by: string
}

export interface ImportRowView {
  row: number
  rawId: string
  label: string
  outcome: ImportRowOutcome
  message: string
  /** Snowflake ids arrive as strings from the API (precision-safe); render/link them verbatim. */
  companyId?: string | null
  caseId?: string | null
  caseStatus?: DuplicateCaseStatus | null
  caseDecision?: DuplicateAction | null
  values?: Record<string, string>
}

export interface ImportBatchDetail extends ImportBatchView {
  rows: ImportRowView[]
}

export interface ImportHistoryStats {
  batches: number
  rows: number
  created: number
  duplicates: number
  failed: number
}

export interface ImportHistoryPage extends PageLike<ImportBatchView> {
  stats: ImportHistoryStats
}

export interface ImportPreviewInvalidRow {
  row: number
  message: string
}

export interface ImportPreviewSample {
  row: number
  companyName: string | null
  countryCode: string | null
  domain: string | null
  outcome: 'create' | 'link' | 'review'
  match: string | null
}

export interface ImportPreviewCounts {
  create: number
  link: number
  review: number
  invalid: number
}

export interface ImportPreviewResult {
  rows: number
  counts: ImportPreviewCounts
  invalid: ImportPreviewInvalidRow[]
  warnings: ImportPreviewInvalidRow[]
  sample: ImportPreviewSample[]
  ruleVersion: string
  fileName?: string
  delimiter?: string
  unknownColumns: string[]
}

/** Payload of `POST /companies/import-preview` and `POST /companies/batch-import`. */
export interface ImportFilePayload {
  fileName: string
  headers: string[]
  rows: Record<string, string>[]
  delimiter?: string
  source: string
  license: string
  idempotencyKey?: string
}

export interface PageLike<T> {
  records: T[]
  total: number
  page: number
  size: number
}

export interface CreateImportBatchPayload {
  type: ImportBatchType
  label: string
  total: number
  idempotencyKey?: string
}

export interface ImportBatchReplay extends ImportBatchView {
  replayed?: boolean
}
