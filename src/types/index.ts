/* ============================================================
   Central TypeScript type definitions
   Mirrors docs/DATABASE.md + docs/API-SPEC.md + docs/PRD.md
   ============================================================ */

// ---------- Common protocol ----------

export interface ApiResponse<T> {
  code: number
  message: string
  data: T
  timestamp?: string
}

export interface PageResult<T> {
  records: T[]
  total: number
  page: number
  size: number
}

export interface PageQuery {
  page: number
  size: number
}

export type TableQuery = PageQuery & { [key: string]: unknown }

// ---------- Enumerations ----------

export type LeadGrade = 'A' | 'B' | 'C' | 'D' | 'UNKNOWN'

/**
 * PRD lead status — 13 values, same order as prototype mock.js `STATUSES`.
 * TBD-18: the spec's 7-value list (with a "disqualified" state) is NOT used; the Lead Pipeline
 * "Disqualified" column maps to LOST / NURTURE / DO_NOT_CONTACT (see PIPELINE_COLUMNS in constants).
 */
export type LeadStatus =
  | 'NEW'
  | 'VERIFIED'
  | 'QUALIFIED'
  | 'CONTACTED'
  | 'REPLIED'
  | 'INTERESTED'
  | 'QUOTATION'
  | 'SAMPLE'
  | 'NEGOTIATION'
  | 'WON'
  | 'LOST'
  | 'NURTURE'
  | 'DO_NOT_CONTACT'

/**
 * Lead source (prototype mock.js `SOURCE_LABEL`, mock-sales.js `SRC`).
 * MANUAL is a real stored value: companies created by hand get `source: 'MANUAL'` (mock-crm.js).
 */
export type SourceType =
  | 'GOOGLE'
  | 'CUSTOMS'
  | 'LINKEDIN'
  | 'WEBSITE'
  | 'B2B'
  | 'EXHIBITION'
  | 'CSV_IMPORT'
  | 'MANUAL'

/**
 * Data-source capability label (DATA-SOURCE.md / PRD §5 / ACCEPTANCE.md). Replaces the old 4-value
 * source status (ui/TASKS.md #3). A label is configuration state, never a test verdict.
 * A source disabled by the Owner is shown as the derived display value 'DISABLED' (see constants).
 */
export type SourceCapability =
  | 'IMPLEMENTED'
  | 'CONFIGURED'
  | 'CONNECTED'
  | 'VERIFIED'
  | 'NOT_CONFIGURED'
  | 'BLOCKED'

/** Per-protocol connection test result of an email account (prototype pages-email.js `CONN`). */
export type ConnectionTestStatus = 'NOT_TESTED' | 'CONNECTED' | 'AUTH_FAILED' | 'TLS_ERROR'

/** Mail transport security. Unencrypted connections are not allowed (prototype mock-email.js acctFields). */
export type MailSecurity = 'SSL/TLS' | 'STARTTLS'

export type CrawlStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'PARTIAL_SUCCESS' | 'FAILED' | 'CANCELLED'

/**
 * Contact email status (prototype mock-crm.js `EMAIL_STATUS`).
 * BOUNCED / UNSUBSCRIBED can only come from real events (EMAIL-FLOW §10); manual edits are limited
 * to MANUAL_EMAIL_STATUSES.
 */
export type EmailVerificationStatus = 'VALID' | 'UNVERIFIED' | 'INVALID' | 'BOUNCED' | 'UNSUBSCRIBED'

/** Stored follow-up task state. TBD-26: DUE / OVERDUE / UPCOMING are derived at read time, never stored. */
export type FollowupTaskState = 'PENDING' | 'PAUSED' | 'COMPLETED' | 'CANCELLED'

/** Derived display state of a follow-up task (prototype mock-followup.js `derived`). */
export type FollowupDisplayState = 'DUE' | 'OVERDUE' | 'UPCOMING' | 'PAUSED' | 'COMPLETED' | 'CANCELLED'

/** Follow-up task kind (prototype mock-followup.js `KINDS`). */
export type FollowupTaskKind = 'EMAIL' | 'CALL' | 'TASK'

/**
 * Send-job status (prototype pages-email.js `JOB`).
 * TBD-07/10: EMAIL-FLOW §6 only describes the concept; values follow the prototype.
 * ACCEPTED means accepted by SMTP — it is NOT "delivered". UNKNOWN is never auto-retried.
 */
export type SendJobStatus =
  | 'QUEUED'
  | 'SENDING'
  | 'ACCEPTED'
  | 'FAILED'
  | 'UNKNOWN'
  | 'BLOCKED'
  | 'PAUSED'
  | 'CANCELLED'

/** SMTP result stored on an email record (only the two definite outcomes). */
export type SmtpStatus = 'ACCEPTED' | 'FAILED'

export type ReplyStatus = 'REPLIED' | 'NO_REPLY'

export type BounceStatus = 'NONE' | 'BOUNCED' | 'UNKNOWN'

export type CampaignStatus = 'DRAFT' | 'SCHEDULED' | 'RUNNING' | 'COMPLETED' | 'PAUSED' | 'CANCELLED'

/**
 * Email template category (prototype mock-email.js `CATEGORIES`).
 * DECISION: the prototype API carries the English name itself as the value, so the value is kept
 * verbatim for mock/API parity; UI text goes through `labelKey`.
 */
export type TemplateCategory =
  | 'First Outreach'
  | 'Follow-up'
  | 'Product Introduction'
  | 'PCB Capability Introduction'
  | 'Quotation'
  | 'Customer Reply'

/** Why an address / domain is suppressed (prototype pages-email.js `SUP`). */
export type SuppressionReason = 'UNSUBSCRIBED' | 'BOUNCED' | 'INVALID' | 'MANUAL'

/** What a suppression entry matches: one address or a whole domain (incl. sub-domains). */
export type SuppressionType = 'EMAIL' | 'DOMAIN'

/** Inbound message kind. Only REPLY counts as a reply (auto-replies and bounces never do). */
export type InboundKind = 'REPLY' | 'AUTO_REPLY' | 'BOUNCE'

/** How an inbound message is linked to a company / contact. */
export type Association = 'MATCHED' | 'MANUAL' | 'UNMATCHED'

export type Currency = 'USD' | 'EUR' | 'GBP' | 'CNY' | 'JPY'

/**
 * Raw-data processing status — 7 values (UI-PAGE-MAP raw data; prototype mock-datacenter.js):
 * Not processed (RAW) / Normalized / Normalization failed (FAILED) / In duplicate review (IN_REVIEW) /
 * Imported / Linked (attached to an existing company) / Rejected.
 * The Data Cleaning tabs (PENDING / READY / CLEANED / FAILED / ALL) are view filters, not statuses.
 */
export type ProcessingStatus = 'RAW' | 'NORMALIZED' | 'FAILED' | 'IN_REVIEW' | 'IMPORTED' | 'LINKED' | 'REJECTED'

export type EmailEventType =
  | 'SENT'
  | 'ACCEPTED'
  | 'DELIVERED'
  | 'OPENED'
  | 'CLICKED'
  | 'REPLIED'
  | 'BOUNCED'
  | 'UNSUBSCRIBED'

export type OpportunityStage =
  | 'NEW_LEAD'
  | 'CONTACTED'
  | 'REPLIED'
  | 'QUALIFIED'
  | 'RFQ_RECEIVED'
  | 'QUOTATION_SENT'
  | 'SAMPLE_REQUESTED'
  | 'SAMPLE_SENT'
  | 'NEGOTIATION'
  | 'WON'
  | 'LOST'

// TBD-18 / TBD-01: opportunity stages, RFQ and quotation statuses are prototype candidates (ui/TASKS.md #45).
export type RfqStatus = 'NEW' | 'REVIEWING' | 'QUOTED' | 'WON' | 'LOST' | 'CANCELLED'

/** TBD-18: EXPIRED is derived from validUntil at read time, not stored (ui/TASKS.md #47). */
export type QuotationStatus = 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED'

/**
 * Activity record type (prototype `crm.activities[].type`).
 * DECISION: DATABASE.md leaves the activity_type enum open ("枚举待确认"), so the prototype's
 * provisional values are used as-is.
 */
export type ActivityType =
  | 'CRM'
  | 'STATUS'
  | 'GRADE'
  | 'CONTACT'
  | 'TRADE'
  | 'MERGE'
  | 'AI'
  | 'EMAIL'
  | 'FOLLOWUP'
  | 'SALES'

/** Customer Timeline event category (prototype mock-crm.js company timeline `push(at, category, …)`). */
export type TimelineCategory = 'DISCOVERY' | 'CRM' | 'TRADE' | 'EMAIL' | 'FOLLOWUP' | 'AI' | 'SALES'

/** Follow-up outcome when completing a task (prototype mock-followup.js `OUTCOMES`). */
export type FollowupOutcome = 'EMAIL_SENT' | 'CALLED' | 'HANDLED_OUTSIDE' | 'OTHER'

export type AiRelevance = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN'

export type Sentiment = 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE'

/** AI email generator types / tones (prototype mock-ai.js `TYPES` / `TONES`). */
export type AiEmailType =
  | 'First Outreach'
  | 'Short Follow-up'
  | 'Product / Process Introduction'
  | 'Case Study / Advantages'
  | 'Quotation Cover'
  | 'Reply to Customer'

export type AiTone = 'Professional' | 'Friendly' | 'Concise'

// ---------- CRM: Companies / Contacts ----------

/**
 * Company row of `GET /companies` as returned by the prototype mock (mock.js). T03 uses it for the
 * global search; T10 aligns the full Company VO.
 */
export interface CompanyListItem {
  id: number
  companyName: string
  countryCode: string
  countryName: string
  website: string
  domain: string
  companyType: string
  contacts: number
  /** null = not graded (shown as UNKNOWN). */
  leadGrade: Exclude<LeadGrade, 'UNKNOWN'> | null
  leadStatus: LeadStatus
  source: SourceType
  createdAt: string
  lastContactAt: string | null
  nextFollowupAt: string | null
  completeness: number
}

/** `GET /companies` query (API-SPEC §3: country / grade / status / page / size; keyword / source / sort TBD). */
export interface CompanyListQuery {
  keyword?: string
  country?: string
  grade?: LeadGrade
  status?: LeadStatus
  source?: SourceType
  /** "field,asc" | "field,desc" */
  sort?: string
  page?: number
  size?: number
}

export interface Company {
  id: number
  companyName: string
  legalName?: string | null
  website?: string | null
  domain?: string | null
  countryCode: string
  countryName?: string | null
  city?: string | null
  address?: string | null
  industry?: string | null
  companyType?: string | null
  employeeSize?: string | null
  description?: string | null
  products?: string[] | null
  pcbRelated?: boolean | null
  leadScore?: number | null
  leadGrade: LeadGrade
  leadStatus: LeadStatus
  sourceType?: SourceType | null
  contactsCount?: number | null
  lastContactAt?: string | null
  nextFollowupAt?: string | null
  createdAt: string
  updatedAt: string
}

// T10: company create/update payloads moved to types/crm.ts (re-exported below).

export interface Contact {
  id: number
  companyId: number
  companyName?: string | null
  fullName: string
  jobTitle?: string | null
  department?: string | null
  email: string
  phone?: string | null
  linkedinUrl?: string | null
  emailStatus: EmailVerificationStatus
  sourceType?: SourceType | null
  createdAt: string
  updatedAt?: string | null
}

export interface ContactCreatePayload {
  companyId: number
  fullName: string
  jobTitle?: string
  department?: string
  email: string
  phone?: string
  linkedinUrl?: string
  emailStatus?: EmailVerificationStatus
  sourceType?: SourceType
}

export interface CompanySourceRef {
  id: number
  sourceType: SourceType
  sourceName: string
  sourceUrl?: string | null
  keyword?: string | null
  collectedAt: string
  confidence: number
}

// ---------- Lead Generation ----------

// T08: shapes follow prototype mock-leadgen.js / pages-leadgen.js (string ids "S-0001", "T-0004",
// "R-000001", "RAW-000001", "IMP-0001" — TBD-03/07/21). The previous numeric-id drafts were
// unused anywhere and are replaced by these.

/** Import status of a collected candidate (prototype pages-leadgen.js `RES_STATUS`). */
export type SearchResultStatus =
  | 'NEW'
  | 'IN_CRM'
  | 'SUSPECTED'
  | 'IMPORTED'
  | 'LINKED'
  | 'IN_REVIEW'
  | 'REJECTED'

/** Outcome of one idempotent `POST /raw-data/{id}/import` (prototype mock-leadgen.js). */
export type RawImportOutcome =
  | 'CREATED'
  | 'LINKED_EXISTING'
  | 'SENT_TO_REVIEW'
  | 'ALREADY_IMPORTED'
  | 'ALREADY_IN_REVIEW'

/** Search request body of `POST /search` (API-SPEC §4; region/industry/product noted as spec gap). */
export interface SearchCriteria {
  keyword: string
  country: string
  region?: string | null
  industry?: string | null
  product?: string | null
  companyType?: string | null
  limit: number
  sources: string[]
  filters: { websiteRequired: boolean; emailRequired: boolean }
  /** Client-generated; the same key replays the previous response (TBD-07). */
  idempotencyKey?: string
}

/** One data source row of `GET /sources` (capability label + Owner enable switch). */
export interface DataSourceView {
  id: string
  name: string
  type: string
  capability: SourceCapability
  provider: string | null
  license: string | null
  /** Encrypted reference; the value itself is never stored or returned (SECURITY §3). */
  credentialRef: string | null
  /** Last 4 characters only ("••••xxxx"). */
  credentialHint: string | null
  rateLimit: number | null
  scope: string
  lastTestAt: number | null
  lastTestResult: string | null
  lastTestMessage: string | null
  /** Auditable block / not-configured reason (DATA-SOURCE §2). */
  reason: string | null
  note: string
  enabled: boolean
  /** enabled && capability ∈ CONFIGURED / CONNECTED / VERIFIED. */
  usable: boolean
  lastRunAt: number | null
  lastRunStatus: CrawlStatus | null
  taskCount: number
}

/** Body of `PUT /sources/{id}/config` (candidate endpoint). */
export interface SourceConfigPayload {
  provider: string
  license: string
  /** Sent only when changed; stored as an encrypted reference, shown masked. */
  credential?: string
  rateLimit?: number | null
  scope?: string
}

/** Body of `PUT /sources/{id}/enabled`. */
export interface SourceEnabledPayload {
  enabled: boolean
}

/** One crawl task of a search (prototype mock-leadgen.js `taskView`). */
export interface CrawlTaskView {
  id: string
  searchId: string
  source: string
  sourceName: string
  keyword: string
  countryCode: string
  countryName: string
  limit: number
  status: CrawlStatus
  attempt: number
  found: number
  stored: number
  duplicates: number
  failed: number
  /** Filtered out post-search (e.g. email required) — semantics TBD-14/21. */
  filtered: number
  /** False = the source cannot report a total → indeterminate progress (no fake %). */
  knowsTotal: boolean
  target: number | null
  /** null when the total is unknown; 0–100 otherwise. */
  progress: number | null
  createdAt: number
  startedAt: number | null
  finishedAt: number | null
  error: string | null
  /** Cooperative cancel: worker stops at the next checkpoint; stored records are kept. */
  cancelRequested: boolean
}

/** Aggregated search (prototype `searchView`): status rule is TBD-03. */
export interface SearchSummary {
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
  /** RUNNING | all-equal | PARTIAL_SUCCESS (prototype `aggregate`). */
  status: CrawlStatus
  resultCount: number
  taskIds: string[]
  idempotencyKey: string | null
}

/** Response of `POST /search` and `GET /searches/{id}`. */
export interface SearchWithTasks {
  search: SearchSummary
  tasks: CrawlTaskView[]
  /** true when the idempotency key replayed an existing search. */
  replayed?: boolean
}

/** One candidate row of `GET /searches/{id}/results` (candidate endpoint). */
export interface SearchResultRecord {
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
  /** null = not provided by the source — emails are never guessed. */
  email: string | null
  industry: string
  companyType: string
  collectedAt: number
  /** Share of key fields present — demo algorithm (TBD-17). */
  completeness: number
  status: SearchResultStatus
  companyId: number | null
}

export interface CrawlTaskStats {
  total: number
  pending: number
  running: number
  completed: number
  partial: number
  failed: number
  cancelled: number
}

export interface CrawlTasksPage extends PageResult<CrawlTaskView> {
  stats: CrawlTaskStats
}

/** One log line of `GET /crawl-tasks/{id}/logs` (credentials masked, SECURITY §3). */
export interface CrawlTaskLog {
  at: number
  level: 'INFO' | 'WARN' | 'ERROR'
  attempt: number
  msg: string
}

export interface CrawlLogsResponse {
  attempts: number[]
  lines: CrawlTaskLog[]
}

/** Raw record of `GET /raw-data/{id}` — kept unchanged; normalization never overwrites it. */
export interface RawRecordView {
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
  processingStatus: ProcessingStatus
  payload: Record<string, unknown>
}

/** Response of one `POST /raw-data/{id}/import` (idempotent). */
export interface RawImportResult {
  outcome: RawImportOutcome
  companyId?: number
  similarCompanyId?: number
}

/** Minimal import batch (candidate `POST /imports`) — T09 extends it into IMP- batches. */
export interface ImportBatch {
  id: string
  type: string
  label: string
  total: number
  createdAt: number
}

export interface ImportBatchPayload {
  type: string
  label: string
  total: number
}

// ---------- Data Center ----------

export interface RawDataItem {
  id: number
  taskId?: number | null
  sourceType: SourceType
  companyName?: string | null
  website?: string | null
  email?: string | null
  countryCode?: string | null
  contentType: 'JSON' | 'HTML' | 'CSV'
  processingStatus: ProcessingStatus
  collectedAt: string
  contentPreview?: string
}

export interface CleaningStats {
  total: number
  pending: number
  cleaned: number
  failed: number
}

export interface CleaningItem extends RawDataItem {
  issues: string[]
}

export interface CleaningRunResult {
  processed: number
  cleaned: number
  failed: number
  details: { id: number; companyName?: string; result: 'CLEANED' | 'FAILED'; issue?: string }[]
}

export interface DuplicatePair {
  id: number
  recordA: Company
  recordB: Company
  similarity: number
  matchedFields: string[]
  status: 'PENDING' | 'RESOLVED'
  resolution?: string | null
  detectedAt: string
}

export interface ImportRecord {
  id: number
  fileName: string
  importType: string
  totalCount: number
  successCount: number
  failedCount: number
  duplicateCount: number
  status: 'COMPLETED' | 'PARTIAL_SUCCESS' | 'FAILED'
  importedAt: string
  operator?: string
}

// ---------- Trade Records ----------

export interface TradeRecord {
  id: number
  companyId?: number | null
  companyName?: string | null
  importer: string
  exporter: string
  hsCode: string
  productDescription: string
  originCountry: string
  destinationCountry: string
  shipmentDate: string
  quantity?: number | null
  quantityUnit?: string | null
  weight?: number | null
  weightUnit?: string | null
  tradeValue?: number | null
  currency?: Currency | null
  sourceType?: SourceType | null
}

// ---------- Email Marketing ----------

export interface EmailAccount {
  id: number
  accountName: string
  emailAddress: string
  smtpHost: string
  smtpPort: number
  smtpSecurity: MailSecurity
  imapHost: string
  imapPort: number
  imapSecurity: MailSecurity
  username?: string | null
  dailyLimit: number
  sentToday: number
  smtpStatus: ConnectionTestStatus
  imapStatus: ConnectionTestStatus
  enabled: boolean
  lastSyncAt?: string | null
  createdAt: string
  /** T12: last-4 of credential (never the full password). */
  credentialHint?: string | null
  smtpMessage?: string | null
  imapMessage?: string | null
  authType?: string
  lastTestAt?: number | null
  /** T12: queued jobs for this account (derived). */
  queued?: number
  /** T12: IMAP checkpoint (derived from last sync). */
  checkpoint?: { folder: string; uidValidity: number; lastUid: number } | null
}

/** Email account list VO (prototype `acView`). */
export interface EmailAccountView extends EmailAccount {
  sentToday: number
  queued: number
  checkpoint: { folder: string; uidValidity: number; lastUid: number } | null
  /** T12: fields the account editor must prefill (never the password itself). */
  senderName?: string
  smtpUser?: string
  imapUser?: string
}

export interface EmailAccountPayload {
  accountName: string
  emailAddress: string
  smtpHost: string
  smtpPort: number
  smtpSecurity: MailSecurity
  smtpUsername?: string
  smtpPassword?: string
  imapHost: string
  imapPort: number
  imapSecurity: MailSecurity
  imapUsername?: string
  imapPassword?: string
  dailyLimit: number
  enabled?: boolean
  /** T12: auth method (prototype `authType`). */
  authType?: string
}

/** Account form draft (prototype accountForm). */
export interface EmailAccountForm {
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
  password?: string
  dailyLimit: number
  authType?: string
}

export interface EmailTemplate {
  id: number
  templateName: string
  category: TemplateCategory
  language: string
  subject: string
  body: string
  variables: string[]
  enabled: boolean
  usageCount?: number
  createdAt: string
  updatedAt: string
  /** T12: version number (increments on content change). */
  version?: number
  /** T12: version history (prototype `t.history`). */
  history?: TemplateHistoryEntry[]
}

export interface TemplateHistoryEntry {
  at: number
  event: string
  detail?: string
}

/** Template list VO (prototype `tplView`). */
export interface EmailTemplateView extends EmailTemplate {
  usedByCampaigns: number[]
  usedByRules: number[]
}

export interface Campaign {
  id: number
  name: string
  targetLeads: number
  templateId: number | null
  templateName?: string | null
  templateVersion?: number | null
  templateCurrentVersion?: number | null
  accountId: number
  accountName?: string | null
  accountEmail?: string | null
  sentCount: number
  replyCount: number
  replyRate: number
  status: CampaignStatus
  scheduledAt?: string | null
  createdAt: string
  /** T13: per-target roll-up (prototype `campView`). */
  accepted?: number
  failed?: number
  unknown?: number
  blocked?: number
  queued?: number
  paused?: number
  cancelled?: number
  replies?: number
  startedAt?: string | null
  pausedAt?: string | null
  completedAt?: string | null
  approvedAt?: string | null
  approvedBy?: string | null
}

/** One campaign target (prototype `cp.targets`). */
export interface CampaignTarget {
  companyId: number
  companyName?: string | null
  contactId: string | null
  contactName?: string | null
  email: string | null
  status: string
  jobId: number | null
  reason?: string | null
}

/** Campaign detail (prototype `GET /email-campaigns/{id}`). */
export interface CampaignDetail extends Campaign {
  targets: CampaignTarget[]
}

export interface CampaignStats {
  total: number
  DRAFT: number
  SCHEDULED: number
  RUNNING: number
  COMPLETED: number
  PAUSED: number
  CANCELLED: number
}

export interface SendJobStats {
  total: number
  queued: number
  accepted: number
  failed: number
  unknown: number
  blocked: number
  paused: number
  cancelled: number
  replied: number
  bounced: number
}

export interface InboxStats {
  all: number
  unread: number
  unhandled: number
  unmatched: number
  system: number
}

export interface CampaignRecipient {
  id: number
  companyName: string
  contactName: string
  email: string
  status: 'PENDING' | 'SENT' | 'SKIPPED_SUPPRESSED' | 'FAILED'
  sentAt?: string | null
}

/** One row of the campaign pre-send check (prototype `campCheck.rows`). */
export interface CampaignCheckRow {
  companyId: number
  contactId: string | null
  companyName: string
  email: string
  ok: boolean
  blocks: string[]
  warnings: string[]
  subject: string
  body: string
}

/** Campaign pre-send check result (prototype `POST /email-campaigns/check`). */
export interface CampaignCheckResult {
  rows: CampaignCheckRow[]
  sendable: number
  blocked: number
  /** Number of recipients with at least one warning (prototype `rows.filter(r => r.warnings.length).length`). */
  warnings: number
  account: { email: string; limit: number; sentToday: number; daysNeeded: number }
}

// ---------- Send Job (T12; prototype mock-email.js `E.jobs`) ----------

export interface SendJob {
  id: number
  campaignId: number | null
  accountId: number
  companyId: number
  /** Contact ids are strings in the CRM (`CT-00001`). */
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
  status: SendJobStatus
  messageId: string
  replyToEmailId: number | null
  replyToMessageId: string | null
  followupTaskId: number | null
  checks: PrecheckResult | null
  idempotencyKey: string | null
  events: SendJobEvent[]
  /** T13: worker re-check right before SMTP (prototype `j.workerChecks`). */
  workerChecks?: PrecheckCheck[] | null
  error?: string | null
  permanent?: boolean
  reconcile?: { at: number; result: string; note: string } | null
  emailId?: number | null
  /** Derived view fields. */
  companyName?: string | null
  contactName?: string | null
  accountEmail?: string | null
  campaignName?: string | null
  replied?: boolean
  replyId?: number | null
  bounced?: boolean
  sentAt?: number | null
  sortTime?: number
}

export interface SendJobEvent {
  at: number
  event: string
  detail?: string
}

export interface PrecheckResult {
  checks: PrecheckCheck[]
  blocking: PrecheckCheck[]
  warnings: PrecheckCheck[]
}

export interface PrecheckCheck {
  key: string
  label: string
  state: 'ok' | 'warn' | 'block'
  message: string
}

export interface EmailPreviewResult {
  subject: string
  body: string
  missing: string[]
  unknown: string[]
  context: Record<string, unknown>
  to: string | null
}

/** Send payload (prototype `POST /emails/send`). */
export interface EmailSendPayload {
  accountId: number
  companyId: number
  contactId: string | null
  to?: string
  subject: string
  body: string
  templateId?: number | null
  approved: boolean
  aiGenerated?: boolean
  approvalNote?: string | null
  scheduleAt?: string | null
  replyToEmailId?: number | null
  followupTaskId?: number | null
  idempotencyKey?: string | null
}

export interface EmailSendResult extends SendJob {
  replayed?: boolean
}

export interface SentEmail {
  id: number
  recipientName?: string | null
  recipientEmail: string
  companyId?: number | null
  companyName?: string | null
  subject: string
  accountName: string
  sentAt: string
  smtpStatus: SmtpStatus
  replyStatus: ReplyStatus
  bounceStatus: BounceStatus
  body?: string
  events?: EmailEventItem[]
}

export interface EmailEventItem {
  id: number
  eventType: EmailEventType
  eventSource: string
  eventTime: string
}

export interface InboxMessage {
  id: number
  accountId?: number | null
  accountName?: string | null
  fromName?: string | null
  fromEmail: string
  to?: string | null
  companyId?: number | null
  companyName?: string | null
  /** Contact ids are strings in the CRM (`CT-00001`). */
  contactId?: string | null
  contactName?: string | null
  subject: string
  preview: string
  body?: string
  receivedAt: string
  at: number
  isRead: boolean
  handled: boolean
  handledAt?: string | null
  handledNote?: string | null
  kind: InboundKind
  association: Association
  matchedBy?: string | null
  inReplyTo?: string | null
  messageId?: string | null
  hasAnalysis?: boolean
  rfqId?: string | null
  suppressed?: boolean
  suppressedReason?: string | null
}

/** Rule-based AI analysis of an inbound message (prototype `analyzeText`). */
export interface InboxAnalysis {
  model: string
  summary: string
  intent: string
  sentiment: 'Positive' | 'Negative' | 'Neutral'
  rfqDetected: boolean
  productRequirements: Record<string, string>
  unsubscribeIntent: string
  autoReply: boolean
  recommendedResponse: string
  evidence: string[]
}

export interface InboxDetail {
  message: InboxMessage
  thread: InboxMessage[]
  company?: Company | null
  contact?: Contact | null
  analysis?: InboxAnalysis | null
}

/** `GET /emails/{id}` (T13) - flat detail used by the Inbox split view. */
export interface InboxMailDetail extends InboxMessage {
  thread: {
    id: number
    direction: 'INBOUND' | 'OUTBOUND'
    kind: InboundKind | null
    subject: string
    at: number
    from: string | null
    to: string | null
    smtpStatus: SmtpStatus | null
    bounced: boolean
    body: string
  }[]
  company: {
    id: number
    companyName: string
    countryCode: string
    leadStatus: LeadStatus
    leadGrade: LeadGrade
    website: string | null
    archived: boolean
  } | null
  contact: { id: string; fullName: string; jobTitle: string | null; email: string | null; emailStatus: EmailVerificationStatus | null } | null
  analysis: InboxAnalysis | null
  messageId?: string | null
}

export interface SuppressionItem {
  id: number
  type: SuppressionType
  /** Lower-cased email address (type EMAIL) or domain (type DOMAIN). */
  value: string
  reason: SuppressionReason
  note?: string | null
  source?: string | null
  addedAt: string
  removedAt?: string | null
  removedBy?: string | null
  /** Contacts currently blocked by this entry (prototype `supContacts`). */
  contacts?: { id: string; fullName: string; companyId: number }[]
}

export interface SuppressionStats {
  total: number
  UNSUBSCRIBED: number
  BOUNCED: number
  INVALID: number
  MANUAL: number
  removed: number
}

/** Create a suppression entry (prototype `POST /suppressions`). */
export interface SuppressionCreatePayload {
  type: SuppressionType
  value: string
  reason: SuppressionReason
  note?: string | null
  emailId?: number | null
}

/** Remove a suppression entry (prototype `DELETE /suppressions/{id}`). */
export interface SuppressionRemovePayload {
  evidence: string
  consentConfirmed?: boolean
}

// ---------- Follow-up (T14; prototype pages-followup.js) ----------

/** One history entry of a task (API shape; ISO timestamps). */
export interface FollowupHistoryEntry {
  at: string | null
  event: string
  detail: string | null
  by: string
}

/** Related email of a task (the composer's job result, the stored one, or the latest outbound). */
export interface FollowupRelatedEmail {
  id: number
  subject: string | null
  at: string | null
  status: string
}

/** Row of the follow-up lists (prototype `taskView`). */
export interface FollowupTask {
  id: number
  companyId: number
  companyName: string
  companyGrade: LeadGrade
  countryCode: string
  companyArchived: boolean
  contactId: string | null
  contactName: string | null
  contactEmail: string | null
  contactEmailStatus: EmailVerificationStatus | null
  kind: FollowupTaskKind
  ruleId: string | null
  ruleName: string | null
  type: string
  /** Epoch ms. */
  dueAt: number
  /** Derived at read time from state + due date (TBD-26). */
  display: FollowupDisplayState
  /** Stored state. */
  state: FollowupTaskState
  stopReason: string | null
  stoppedAt: string | null
  completedAt: string | null
  outcome: FollowupOutcome | null
  note: string | null
  overdueDays: number
  relatedEmail: FollowupRelatedEmail | null
  /** An EMAIL task with a contact email on an active company (the Send button gate). */
  canSend: boolean
}

/** Full task (GET /followups/{id}): adds history + pause blockers + plan step. */
export interface FollowupTaskFull extends FollowupTask {
  history: FollowupHistoryEntry[]
  blockers: string[]
  rule: { id: string; name: string; delayDays: number; kind: FollowupTaskKind; enabled: boolean } | null
}

/** Aggregate counters shared by the lists and the dashboard (§13). */
export interface FollowupStats {
  dueToday: number
  overdue: number
  next7: number
  completed7: number
  completedToday: number
  paused: number
  open: number
}

export interface FollowupListResponse {
  records: FollowupTask[]
  total: number
  page: number
  size: number
  stats: FollowupStats
}

export interface FollowupCalendarDayCell {
  open: number
  overdue: number
  completed: number
  paused: number
}

/** GET /followups/calendar — TBD-26: day boundaries use the browser time zone. */
export interface FollowupCalendar {
  month: string
  days: Record<string, FollowupCalendarDayCell>
}

/** Row of GET /followup-history (auto-stops synthesized by the mock, `by = "System (auto)"`). */
export interface FollowupHistoryItem {
  at: string
  companyId: number
  companyName: string
  contactName: string | null
  taskId: number
  type: string
  event: string
  detail: string | null
  by: string
}

export interface FollowupEventCounts {
  all: number
  created: number
  completed: number
  rescheduled: number
  paused: number
  resumed: number
  cancelled: number
  auto: number
}

export interface FollowupHistoryResponse {
  records: FollowupHistoryItem[]
  total: number
  page: number
  size: number
  counts: FollowupEventCounts
}

/** One row of the stop-condition matrix (EMAIL-FLOW §12). */
export interface FollowupStopCondition {
  condition: string
  effect: string
  tbd: string
}

/** Plan step of GET/POST/PUT /followup-rules. */
export interface FollowupRule {
  id: string
  name: string
  order: number
  delayDays: number
  kind: FollowupTaskKind
  templateId: number | null
  templateName: string | null
  templateEnabled: boolean | null
  templateVersion: number | null
  enabled: boolean
  openTasks: number
  completedTasks: number
  createdAt: string | null
  updatedAt: string | null
  version: number
}

export interface FollowupRulesResponse {
  records: FollowupRule[]
  version: number
  updatedAt: string | null
  history: { at: string | null; event: string; detail: string | null }[]
  stopConditions: FollowupStopCondition[]
  templates: { id: number; name: string; category: string; version: number }[]
  today: string | null
  openTasksKept?: number
  disabled?: boolean
  deleted?: boolean
}

export interface NewFollowupTaskPayload {
  companyId: number
  kind: FollowupTaskKind
  ruleId?: string | null
  contactId?: string | null
  dueAt: string
  note?: string
}

export interface RescheduleResult {
  done: number
  failed: { id: number; status: number; message: string }[]
}

export type BulkResult = RescheduleResult

export interface ActivityItem {
  id: number
  companyId?: number | null
  companyName?: string | null
  type: ActivityType
  title: string
  description?: string | null
  time: string
}

// ---------- AI Assistant ----------

export interface CompanyAnalysisInput {
  companyId?: number
  companyName?: string
  website?: string
  description?: string
  products?: string[]
  tradeNotes?: string
}

export interface PurchasingEvidence {
  description: string
  source: string
  date?: string
}

export interface CompanyAnalysisResult {
  businessOverview: string
  pcbRelevance: AiRelevance
  pcbaRelevance: AiRelevance
  potentialProducts: string[]
  purchasingEvidence: PurchasingEvidence[]
  outreachAngle: string
  confidence: number
  missingInfo: string[]
}

export interface ScoreBreakdownItem {
  criterion: string
  criterionLabel: string
  maxScore: number
  score: number
  reason: string | null
  unknown: boolean
}

export interface LeadScoreResult {
  totalScore: number
  grade: LeadGrade
  confidence: number
  breakdown: ScoreBreakdownItem[]
  reasoning: string
  unknownItems: string[]
}

export interface EmailGenerateInput {
  emailType: AiEmailType
  tone: AiTone
  companyId?: number
  companyName?: string
  contactId?: number
  contactName?: string
  product?: string
  background?: string
}

export interface GeneratedEmail {
  subject: string
  body: string
  explanationZh: string
  evidence: string[]
}

export interface ReplyAnalysisInput {
  subject?: string
  body: string
}

export interface ReplyAnalysisResult {
  summary: string
  intent: 'RFQ' | 'PRICING' | 'TECHNICAL' | 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE' | 'UNSUBSCRIBE' | 'OTHER'
  intentLabel: string
  sentiment: Sentiment
  requirements: string[]
  rfqDetected: boolean
  recommendedResponse: string
  unsubscribeIntent: boolean
  confidence: number
}

// ---------- Sales ----------

/** Value grouped per currency — different currencies are never added together (TBD-23). */
export type CurrencyMap = Record<string, number>

export interface SalesStageStat {
  stage: OpportunityStage
  label: string
  count: number
  valueByCurrency: CurrencyMap
  /** Cards without an estimated value (shown as "Not estimated", never 0). */
  unvalued: number
}

/** PCB specification of an RFQ; unknown fields stay null. */
export interface PcbSpec {
  layers: number | null
  material: string | null
  thickness: string | null
  copper: string | null
  finish: string | null
  size: string | null
  minTrace: string | null
}

export interface SalesEvent {
  at: number
  event: string
  detail?: string | null
  by?: string
}

export interface Opportunity {
  id: string
  companyId: number
  contactId?: string | null
  name: string
  /** Estimated value; null = not estimated — shown as "Not estimated", never 0. */
  value: number | null
  currency: Currency
  stage: OpportunityStage
  stageLabel: string
  expectedCloseDate: string | null
  createdAt: number
  updatedAt: number
  closedAt: number | null
  lostReason: string | null
  version: number
  companyName: string
  companyArchived: boolean
  grade: LeadGrade | null
  countryCode: string | null
  leadStatus: LeadStatus | null
  contactName: string | null
  lastActivityAt: number | null
  rfqs: number
  quotes: number
}

export interface OpportunityDetail extends Opportunity {
  history: SalesEvent[]
  rfqList: RfqDetail[]
  quoteList: QuotationDetail[]
}

export interface Rfq {
  id: string
  companyId: number
  contactId: string | null
  opportunityId: string | null
  product: 'PCB' | 'PCBA' | 'PCB + PCBA'
  spec: PcbSpec
  specText: string
  quantity: number
  deliveryDate: string | null
  status: RfqStatus
  receivedAt: number
  sourceEmailId: number | null
  note: string | null
  companyName: string
  contactName: string | null
  opportunityName: string | null
  /** Quotation ids created for this RFQ. */
  quotes: string[]
}

export interface RfqDetail extends Rfq {
  history: SalesEvent[]
  quoteList: QuotationDetail[]
}

/** Rule-based prefill from an inbox email (GET /rfqs/prefill). */
export interface RfqPrefill {
  companyId: number
  companyName: string | null
  contactId: string | null
  sourceEmailId: number
  subject: string
  /** Id of the RFQ this email already produced, if any (one RFQ per email). */
  existing: string | null
  opportunityId: string | null
  product: 'PCB' | 'PCBA' | 'PCB + PCBA'
  quantity: number | null
  spec: { layers: number | null; material: string | null; thickness: string | null; finish: string | null; size: string | null }
  deliveryText: string | null
  rfqDetected: boolean
  note: string
  extractedBy: string
}

export interface Quotation {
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
  /** EXPIRED is derived from validUntil at read time (TBD-18). */
  status: QuotationStatus
  storedStatus: QuotationStatus
  sentAt: number | null
  jobId: number | null
  createdAt: number
  note: string | null
  version: number
  customer: string
}

export interface QuotationDetail extends Quotation {
  history: SalesEvent[]
}

export interface OpportunitiesPage extends PageResult<Opportunity> {
  stats: SalesStageStat[]
  stages: { key: OpportunityStage; label: string }[]
  pipelineByCurrency: CurrencyMap
  wonByCurrency: CurrencyMap
  currencies: Currency[]
}

export interface RfqsPage extends PageResult<Rfq> {
  stats: Record<string, number>
  statuses: RfqStatus[]
}

export interface QuotationsPage extends PageResult<Quotation> {
  stats: Record<string, number>
  statuses: QuotationStatus[]
  openByCurrency: CurrencyMap
  acceptedByCurrency: CurrencyMap
  currencies: Currency[]
}

/** Result of POST /quotations/{id}/status: accepting may suggest marking the opportunity won. */
export interface QuotationActionResult extends Quotation {
  suggest: { opportunityId: string; stage: OpportunityStage; value: number; currency: Currency } | null
}

// ---------- Analytics ----------

export interface SourcePerformanceRow {
  sourceType: SourceType
  leads: number
  qualified: number
  contacted: number
  replied: number
  opportunities: number
  won: number
  conversionRate: number
}

export interface EmailPerformanceSummary {
  sent: number
  failed: number
  bounced: number
  replies: number
  replyRate: number
  byAccount: { accountName: string; sent: number; replies: number; replyRate: number }[]
  trend: { date: string; sent: number; replied: number }[]
}

export interface ConversionAnalysis {
  funnel: { stage: string; stageLabel: string; count: number; percent: number }[]
  totalLeads: number
  wonCount: number
  overallRate: number
}

// ---------- Dashboard ----------
// T02: response shapes of the 8 dashboard endpoints, identical to the prototype mock.js handlers
// (API-SPEC §9 leaves the schema TBD-17; country / grade / pending-replies are candidate endpoints).

/** Percentage change vs. previous period; null when the base is 0 (never a fabricated %). */
export type DeltaPercent = number | null

export interface DashboardOverview {
  days: number
  from: string
  totalCompanies: number
  totalCompaniesDelta: DeltaPercent
  totalContacts: number
  totalContactsDelta: DeltaPercent
  newLeads: number
  newLeadsDelta: DeltaPercent
  qualifiedLeads: number
  activeOpportunities: number
  emailsSent: number
  emailsSentDelta: DeltaPercent
  emailsAccepted: number
  emailsFailed: number
  /** Always null until reliable delivery events exist (SMTP ACCEPTED ≠ DELIVERED). */
  emailsDelivered: number | null
  deliveryEventsReliable: boolean
  emailsReplied: number
  emailsRepliedDelta: DeltaPercent
  pendingReplies: number
  definitions: Record<string, string>
}

export interface TrendPoint {
  date: string
  count: number
}

export interface LeadsTrend {
  days: number
  points: TrendPoint[]
  total: number
}

export interface CountryStat {
  countryCode: string
  countryName: string
  count: number
}

export interface CountryStats {
  items: CountryStat[]
  total: number
}

export interface SourceStat {
  /** One of the 6 spec sources, or OTHER (CSV / manual). */
  source: SourceType | 'OTHER'
  label: string
  count: number
}

export interface SourceStats {
  items: SourceStat[]
  total: number
  attribution: string
}

export interface GradeStat {
  grade: LeadGrade
  count: number
}

export interface GradeStats {
  items: GradeStat[]
  total: number
}

export interface FunnelStage {
  label: string
  count: number
}

export interface ConversionStats {
  stages: FunnelStage[]
  /** Companies not placed in the funnel (LOST / NURTURE / DO_NOT_CONTACT, TBD-18). */
  excluded: number
  mapping: string
  cohort: string
}

export interface DashboardFollowupTask {
  id: number
  companyId: number
  companyName: string
  contact: string
  type: string
  /** Epoch milliseconds. */
  dueAt: number
  grade: LeadGrade | null
  countryCode: string
}

export interface FollowupStatsResponse {
  today: DashboardFollowupTask[]
  overdue: DashboardFollowupTask[]
  next7: DashboardFollowupTask[]
  counts: { today: number; overdue: number; next7: number }
}

export interface PendingReplies {
  count: number
}

export interface DashboardRangeQuery {
  /** 7 / 30 / 90 (prototype range switch). */
  days?: number
}

/**
 * Header notification (candidate endpoint `GET /notifications`, prototype mock.js).
 * DECISION: besides the prototype's English `title` / `sub`, the mock returns `kind` + `count` so the
 * UI can render the text in the current language.
 */
export type NotificationKind = 'PENDING_REPLIES' | 'SOURCES_UNUSABLE' | 'OVERDUE_FOLLOWUPS'

export interface NotificationItem {
  id: number
  kind: NotificationKind
  count: number
  title: string
  sub: string
  /** In-app route to open. */
  route: string
  tone: 'warning' | 'danger' | 'info'
}

// ---------- Settings ----------

export interface AiConfig {
  provider: string
  apiBaseUrl: string
  apiKeyMasked: string
  apiKeyConfigured: boolean
  model: string
  temperature: number
  maxTokens: number
}

export interface ApiKeyConfig {
  id: number
  provider: string
  providerLabel: string
  name: string
  keyMasked: string
  keyConfigured: boolean
  status: SourceCapability
  lastTestedAt?: string | null
  notes?: string | null
}

export interface FollowupSettings {
  defaultIntervalDays: number
  dailyEmailLimit: number
  workHoursStart: string
  workHoursEnd: string
  timezone: string
  autoCreateTasks: boolean
  /** PRD §11: human approval of every email is mandatory — locked to true, the API rejects false. */
  requireApprovalTemplates: true
  requireApprovalAI: true
}

export interface BackupRecord {
  id: number
  type: 'DATABASE' | 'FILES' | 'CONFIG'
  sizeLabel: string
  status: 'SUCCESS' | 'FAILED' | 'RUNNING'
  startedAt: string
  finishedAt?: string | null
  location: string
}

export interface BackupSettings {
  autoBackup: boolean
  frequency: 'DAILY' | 'WEEKLY'
  retentionDays: number
}

export interface TestConnectionResult {
  success: boolean
  message: string
  latencyMs?: number
}

// Data Center (T09) shapes live in their own module and are re-exported here.
export * from './datacenter'
// CRM (T10) shapes live in their own module and are re-exported here.
export * from './crm'
// AI workspace (T15) shapes live in their own module and are re-exported here.
export * from './ai'
// Analytics (T17) shapes live in their own module and are re-exported here.
export * from './analytics'
