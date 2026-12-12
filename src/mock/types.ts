/**
 * Storage shapes of the mock database (prototype `PCB_MOCK._raw`). These are the mock's internal
 * records, not API VOs - handlers map them to the response shapes in src/types.
 * Later tasks add their collections to `MockData` (and bump MOCK_SCHEMA_VERSION in db.ts).
 */
import type {
  ConnectionTestStatus,
  ContactSource,
  Currency,
  DuplicateAction,
  DuplicateCaseStatus,
  DuplicateCaseType,
  DuplicateEvidence,
  Association,
  EmailVerificationStatus,
  FollowupOutcome,
  FollowupTaskState,
  ImportBatchStatus,
  ImportBatchType,
  ImportRowOutcome,
  InboundKind,
  LeadGrade,
  LeadStatus,
  MailSecurity,
  NormalizeChange,
  NormalizeIssue,
  NormalizeRules,
  NormalizedFields,
  OpportunityStage,
  PcbRelevance,
  ProcessingStatus,
  QuotationStatus,
  RawEvent,
  RawOriginal,
  RfqStatus,
  RejectionInfo,
  SmtpStatus,
  SourceCapability,
  SourceType
} from '@/types'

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
  industry?: string | null
  archivedAt?: string
  archivedBy?: string
  /** T09: company this record was merged into (archived, never deleted). */
  mergedInto?: number
  /** T09: contact email/phone used by the duplicate review comparison. */
  email?: string | null
  phone?: string | null
  /** T09: raw records linked to this company (first import + additional sources). */
  rawIds?: string[]
  extraSources?: MockSourceLink[]
  history?: MockCompanyEvent[]
  // ---------- T10: detail fields (prototype mock-crm.js `decorate`) ----------
  legalName?: string | null
  region?: string | null
  city?: string | null
  address?: string | null
  employeeSize?: string | null
  annualRevenue?: number | null
  revenueCurrency?: string | null
  revenuePeriod?: string | null
  revenueSource?: string | null
  products?: string | null
  description?: string | null
  pcbRelated?: boolean | null
  /** Latest analysis score (derived, null = no analysis). */
  leadScore?: number | null
  /** Optimistic lock (T10): every edit increments it. */
  version?: number
  updatedAt?: string
  archiveReason?: string | null
}

/** One additional source found for an existing company (T09 import pipeline). */
export interface MockSourceLink {
  rawId?: string
  companyId?: number
  source: string
  at: number
  how: string
}

export interface MockCompanyEvent {
  at: number
  event: string
  changes?: { field: string; before: unknown; after: unknown }[]
}

export interface MockOutboundEmail {
  id: number
  companyId: number
  direction: 'OUTBOUND'
  smtpStatus: SmtpStatus
  bounced: boolean
  /** Epoch ms. */
  at: number
  // T10: subject / recipient / send job (email history tab).
  subject?: string | null
  to?: string | null
  contactId?: string | null
  jobId?: number | null
}

export interface MockInboundEmail {
  id: number
  companyId: number
  direction: 'INBOUND'
  handled: boolean
  /** Absent on seed records = REPLY (prototype `!e.kind || e.kind === 'REPLY'`). */
  kind?: InboundKind
  at: number
  subject?: string | null
  from?: string | null
  to?: string | null
  body?: string | null
  contactId?: string | null
  accountId?: number | null
  read?: boolean
  association?: Association
  matchedBy?: string | null
  inReplyTo?: string | null
  messageId?: string | null
  handledAt?: number | null
  handledNote?: string | null
  analysis?: unknown | null
  rfqId?: string | null
  bouncedAddress?: string | null
}

export type MockEmail = MockOutboundEmail | MockInboundEmail

// ---------- Email Marketing (T12; prototype mock-email.js `R.email`) ----------

export interface MockEmailAccount {
  id: number
  name: string
  email: string
  senderName: string
  smtpHost: string
  smtpPort: number
  smtpSecurity: MailSecurity
  smtpUser: string
  imapHost: string
  imapPort: number
  imapSecurity: MailSecurity
  imapUser: string
  authType: string
  dailyLimit: number
  enabled: boolean
  smtpStatus: ConnectionTestStatus
  imapStatus: ConnectionTestStatus
  smtpMessage: string | null
  imapMessage: string | null
  credentialHint: string | null
  lastTestAt: number | null
  lastSyncAt: number | null
  checkpoint: { folder: string; uidValidity: number; lastUid: number } | null
  createdAt: number
}

export interface MockEmailTemplate {
  id: number
  name: string
  category: string
  language: string
  subject: string
  body: string
  enabled: boolean
  version: number
  createdAt: number
  updatedAt: number
  history: { at: number; event: string; detail?: string }[]
}

export interface MockSendJob {
  id: number
  campaignId: number | null
  accountId: number
  companyId: number
  /** Contact ids are strings in the CRM (CT-00001). */
  contactId: string | null
  to: string
  subject: string
  body: string
  templateId: number | null
  templateVersion: number | null
  aiGenerated: boolean
  approvedAt: number
  approvedBy: string
  approvalNote: string | null
  scheduleAt: number
  createdAt: number
  status: string
  messageId: string
  replyToEmailId: string | null
  replyToMessageId: string | null
  followupTaskId: number | null
  checks: unknown | null
  idempotencyKey: string | null
  events: { at: number; event: string; detail?: string }[]
  contentHash: string
  /** Worker-only fields (T13). */
  workerChecks?: unknown | null
  finishedAt?: number | null
  error?: string | null
  permanent?: boolean
  reconcile?: { at: number; result: string; note: string } | null
  emailId?: number | null
}

export interface MockSuppression {
  id: number
  type: 'EMAIL' | 'DOMAIN'
  value: string
  reason: string
  source: string | null
  note: string | null
  active: boolean
  addedAt: number
  removedAt: number | null
  removedBy: string | null
  history: { at: number; event: string; detail?: string }[]
}

export interface MockEmailCampaign {
  id: number
  name: string
  templateId: number | null
  templateVersion?: number | null
  accountId: number
  status: string
  scheduleAt: number | null
  createdAt: number
  approvedAt: number | null
  approvedBy: string | null
  startedAt?: number | null
  pausedAt?: number | null
  completedAt?: number | null
  targets: {
    companyId: number
    contactId: string | null
    email: string | null
    status: string
    jobId: number | null
    reason?: string | null
  }[]
}

export interface MockSync {
  id: number
  accountId: number
  status: string
  startedAt: number
  finishedAt: number | null
  folder: string
  fromUid: number
  found: number
  new: number
  matched: number
  unmatched: number
  auto: number
  bounces: number
  duplicates: number
  ticks: number
}

export interface EmailData {
  accounts: MockEmailAccount[]
  templates: MockEmailTemplate[]
  campaigns: MockEmailCampaign[]
  jobs: MockSendJob[]
  suppressions: MockSuppression[]
  syncs: MockSync[]
}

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
  // T10: why a task was stopped (status change / archive).
  stopReason?: string | null
  stoppedAt?: number | null
  // ---------- T14: full follow-up task fields (prototype mock-followup.js) ----------
  /** "CT-00001" or null when the task has no linked contact. */
  contactId?: string | null
  /** "FR-N" or null for a manual task. */
  ruleId?: string | null
  /** Absent on seed records = EMAIL. */
  kind?: 'EMAIL' | 'CALL' | 'TASK'
  note?: string | null
  completedAt?: number | null
  outcome?: FollowupOutcome | null
  /** Send job this task produced (EMAIL tasks opened in the composer). */
  jobId?: number | null
  emailId?: number | null
  createdAt?: number | null
  history?: MockTaskHistory[]
}

/** One history entry of a follow-up task (prototype `t.history`). */
export interface MockTaskHistory {
  at: number
  event: string
  detail?: string
  by?: string
}

// ---------- Follow-up plan (T14; prototype mock-followup.js `R.followup`) ----------

/** One step of the follow-up plan (FR-1..FR-5). */
export interface MockFollowupRule {
  id: string
  name: string
  delayDays: number
  /** Numeric email template id, or null for CALL / TASK steps. */
  templateId: number | null
  kind: 'EMAIL' | 'CALL' | 'TASK'
  enabled: boolean
  createdAt: number
  updatedAt: number
  version: number
  history: { at: number; event: string; detail?: string }[]
}

export interface FollowupData {
  rules: MockFollowupRule[]
  meta: { version: number; updatedAt: number; history: { at: number; event: string; detail?: string }[] }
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
  resultId: string | null
  taskId: string | null
  searchId: string | null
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
  /** T09: import batch this record came from (file imports only). */
  importId?: string | null
  /** T09: original values exactly as received (never overwritten by normalization). */
  original?: RawOriginal
  history?: RawEvent[]
  rejection?: RejectionInfo | null
  companyId?: number | null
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

// ---------- Sales (T16; prototype mock-sales.js internal records) ----------

/** PCB specification of an RFQ; unknown fields stay null (prototype `spec`). */
export interface MockPcbSpec {
  layers: number | null
  material: string | null
  thickness: string | null
  copper: string | null
  finish: string | null
  size: string | null
  minTrace: string | null
}

export interface MockSalesEvent {
  at: number
  event: string
  detail?: string | null
  by?: string
}

export interface MockOpportunity {
  /** "OPP-0001". */
  id: string
  companyId: number
  contactId: string | null
  name: string
  /** Estimated value; null = not estimated — never shown as 0 (prototype `value`). */
  value: number | null
  currency: Currency
  stage: OpportunityStage
  expectedCloseDate: string | null
  createdAt: number
  updatedAt: number
  closedAt: number | null
  lostReason: string | null
  version: number
  history: MockSalesEvent[]
}

export interface MockRfq {
  /** "RFQ-2026-0001". */
  id: string
  companyId: number
  contactId: string | null
  /** Set when the RFQ was created from an inbox email (one RFQ per email). */
  opportunityId: string | null
  product: 'PCB' | 'PCBA' | 'PCB + PCBA'
  spec: MockPcbSpec
  quantity: number
  deliveryDate: string | null
  status: RfqStatus
  receivedAt: number
  sourceEmailId: number | null
  note: string | null
  history: MockSalesEvent[]
}

export interface MockQuotation {
  /** "QT-2026-0001". */
  id: string
  rfqId: string | null
  companyId: number
  opportunityId: string | null
  product: string
  quantity: number
  unitPrice: number
  currency: Currency
  totalAmount: number
  validUntil: string
  /** Stored status; EXPIRED is derived at read time when validUntil has passed (TBD-18). */
  status: QuotationStatus
  sentAt: number | null
  jobId: number | null
  createdAt: number
  note: string | null
  version: number
  history: MockSalesEvent[]
}

/** T16: sales collections (prototype `R.sales`). */
export interface SalesData {
  opps: MockOpportunity[]
  rfqs: MockRfq[]
  quotes: MockQuotation[]
}

export interface MockData {
  companies: MockCompany[]
  archived: MockCompany[]
  emails: MockEmail[]
  tasks: MockTask[]
  /** T08: sources, searches, crawl tasks, results, raw records, logs, import batches. */
  leadgen: LeadgenData
  /** T09: normalized versions, duplicate review cases, import batches, "not a duplicate" memory. */
  datacenter: DatacenterData
  /** T10: contacts, trade records, AI analysis snapshots, activities (prototype `R.crm`). */
  crm: CrmData
  /** T12: email accounts, templates, campaigns, send jobs, suppressions, syncs. */
  email: EmailData
  /** T14: follow-up plan rules + plan meta (prototype `R.followup`). */
  followup: FollowupData
  /** T15: demo settings (prototype `R.settings`) + AI drafts and runs (prototype `R.ai`). */
  settings: MockSettings
  ai: AiData
  /** T18: simulated database backups (prototype `R.backups`, TBD-19). */
  backups: MockBackup[]
  /** T16: opportunities, RFQs, quotations (prototype `R.sales`). */
  sales: SalesData
  /** Id counters per entity prefix, so new ids continue after a reload (prototype `M._seq`). */
  seq: Record<string, number>
}

// ---------- CRM (T10; prototype mock-crm.js internal records) ----------

export interface MockContact {
  /** "CT-00001". */
  id: string
  companyId: number
  firstName: string | null
  lastName: string | null
  fullName: string
  jobTitle: string | null
  department: string | null
  /** null = no business email on record - addresses are never guessed. */
  email: string | null
  emailStatus: EmailVerificationStatus | null
  phone: string | null
  linkedinUrl: string | null
  country: string
  source: ContactSource
  sourceUrl: string | null
  createdAt: number
  updatedAt: number
  archived: boolean
  version: number
  history: MockCompanyEvent[]
}

export interface MockTrade {
  /** "TR-000001". */
  id: string
  importer: string
  exporter: string | null
  buyer: string | null
  supplier: string | null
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
  currency: string | null
  originCountry: string | null
  destinationCountry: string | null
  provider: string
  sourceRecordId: string | null
  companyId: number | null
  linkedBy: 'IMPORTER_DOMAIN' | 'MANUAL' | null
  linkedAt: number | null
  importedAt: number
  importId: string | null
  history: { at: number; event: string; reason?: string | null }[]
}

export interface MockAnalysisFactor {
  key: string
  label: string
  weight: number
  score: number | null
}

export interface MockAnalysis {
  /** "AI-00001". */
  id: string
  companyId: number
  createdAt: number
  model: string
  promptVersion: string
  /** T15: COMPANY_ANALYSIS = full analysis run, LEAD_SCORE = scoring-only run. */
  type: 'COMPANY_ANALYSIS' | 'LEAD_SCORE'
  result: {
    businessOverview: string
    pcbRelevance: string
    pcbaRelevance: string
    potentialProducts: string[]
    purchasingEvidence: { kind: 'TRADE' | 'URL'; id: string; text: string }[]
    outreachAngle: string
    missingInformation: string[]
    evidence: { kind: 'TRADE' | 'URL'; id: string; text: string }[]
  }
  score: {
    total: number
    knownWeight: number
    breakdown: MockAnalysisFactor[]
  }
  confidence: 'High' | 'Medium' | 'Low'
  /** T15: suggested grade (null = not enough data), the reasoning lines and the run inputs. */
  suggestedGrade?: 'A' | 'B' | 'C' | 'D' | null
  reasoning?: string[]
  inputs?: { description?: string; products?: string; includeTrades?: boolean }
}

/** T15: per-run AI email draft (prototype `R.ai.drafts`, GEN-####). */
export interface MockGenDraft {
  /** "GEN-0001". */
  id: string
  companyId: number | null
  contactId: string | null
  emailType: string
  tone: string
  subject: string
  body: string
  chineseExplanation: string
  personalizationEvidence: { text: string; source: string; ref: string }[]
  warnings: string[]
  createdAt: number
  runId: string
}

/** T15: AI usage record (prototype `R.ai.runs`, RUN-#####). */
export interface MockAiRun {
  /** "RUN-00001". */
  id: string
  type: 'COMPANY_ANALYSIS' | 'LEAD_SCORE' | 'EMAIL_GENERATION' | 'REPLY_ANALYSIS'
  companyId: number | null
  companyName: string | null
  at: number
  model: string
  promptVersion: string
  result: string
  /** Fields shared with the provider for this run (prototype TBD-23 listing). */
  sharedFields: string[]
}

/** T15: demo settings (prototype `R.settings` — email.js establishes the base, mock-ai.js adds `ai`). */
export interface MockSettings {
  productName: string
  autoCreateTasks: boolean
  requireApprovalTemplates: boolean
  defaultDailyLimit: number
  workingHours: { start: string; end: string; days: number[]; timezone: string }
  ai: {
    provider: string
    model: string
    dataSharing: string
    maxDailyRuns: number
    temperature: number
    promptVersion: string
    // ---------- T18: AI configuration fields (prototype mock-settings.js `AIS`) ----------
    /** null for NONE / DEMO_FIXTURE. */
    baseUrl: string | null
    /** Masked last-4 of the stored key; the key itself is never kept. */
    apiKeyHint: string | null
    maxTokens: number
    lastTest: { at: number; status: string; message: string } | null
  }
  // ---------- T18: follow-up defaults + settings audit (prototype `ST`) ----------
  followupIntervalDays: number
  settingsVersion: number
  settingsHistory: MockSettingsHistory[]
}

/** T18: one settings audit entry (prototype `ST.settingsHistory`). */
export interface MockSettingsHistory {
  at: number
  area: string
  detail: string
  by: string
  version: number
}

/** T18: simulated database backup (prototype `R.backups`, TBD-19). */
export interface MockBackup {
  /** "BK-0001". */
  id: string
  type: 'SCHEDULED' | 'MANUAL'
  startedAt: number
  finishedAt: number | null
  status: 'RUNNING' | 'COMPLETED' | 'FAILED'
  sizeMb: number | null
  error: string | null
  checksum: string | null
  retentionDays: number
  by: string
  note: string
}

/** T15: AI workspace collections (prototype `R.ai`). */
export interface AiData {
  drafts: MockGenDraft[]
  runs: MockAiRun[]
}

/** One entry of the company activity feed (prototype `crm.activities`). */
export interface MockActivity {
  /** "AC-00001". */
  id: string
  companyId: number
  type: 'CRM' | 'STATUS' | 'GRADE' | 'CONTACT' | 'TRADE' | 'MERGE' | 'AI' | 'EMAIL' | 'FOLLOWUP' | 'SALES'
  title: string
  detail: string | null
  ref: { kind: string; id: string | number } | null
  at: number
  by: string
}

export interface CrmData {
  contacts: MockContact[]
  trades: MockTrade[]
  analyses: MockAnalysis[]
  activities: MockActivity[]
}

// ---------- Data Center (T09; prototype mock-datacenter.js internal records) ----------

/** Normalized layer of one raw record. One record per raw id; a re-run replaces it. */
export interface MockNormalized {
  rawId: string
  version: number
  ruleVersion: string
  normalizedAt: number
  status: 'CLEANED' | 'FAILED'
  fields: NormalizedFields
  issues: NormalizeIssue[]
  changes: NormalizeChange[]
  rules: NormalizeRules
  /** Manual corrections (field �?value); re-normalization starts from these. */
  overrides: Record<string, string>
  manual: { at: number; by: string; note: string; fields: string[] }[]
}

/** Duplicate Review case (prototype `DR-####`). Never resolved automatically. */
export interface DupCase {
  id: string
  type: DuplicateCaseType
  status: DuplicateCaseStatus
  createdAt: number
  detectedBy: string
  /** Side A is always a CRM company; side B is a company or an incoming raw record. */
  aCompanyId: number
  b: { kind: 'COMPANY'; companyId: number } | { kind: 'RAW'; rawId: string }
  evidence: DuplicateEvidence[]
  score: number
  decision: null | {
    action: DuplicateAction
    at: number
    by: string
    note: string | null
    fields: Record<string, string> | null
    result?: { companyId?: number; createdCompanyId?: number; archivedCompanyId?: number; changes?: NormalizeChange[] }
    /** Idempotency key of the resolving request. */
    key?: string | null
    /** Frozen comparison at decision time (companies may be merged/archived later). */
    snapshot: { a: unknown; b: unknown }
  }
}

export interface ImportBatchRow {
  row: number
  rawId: string
  label: string
  outcome: ImportRowOutcome
  message: string
  companyId?: number | null
  caseId?: string | null
  /** Original CSV values, kept so failed rows can be downloaded. */
  values?: Record<string, string>
}

export interface ImportBatch {
  id: string
  type: ImportBatchType
  label: string
  fileName: string | null
  entity: string
  source: string | null
  license: string | null
  delimiter: string | null
  encoding: string | null
  total: number
  processed: number
  created: number
  linked: number
  review: number
  skipped: number
  failed: number
  status: ImportBatchStatus
  fileError: string | null
  createdAt: number
  finishedAt: number | null
  rows: ImportBatchRow[]
  by: string
  /** Idempotency key of the client request (TBD-24). */
  key: string | null
}

export interface DatacenterData {
  norms: Record<string, MockNormalized>
  cases: DupCase[]
  batches: ImportBatch[]
  /** Pairs remembered as "not a duplicate" - they are skipped by later scans. */
  notDup: string[]
}
