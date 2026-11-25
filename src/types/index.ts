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

export type LeadStatus =
  | 'NEW'
  | 'VERIFIED'
  | 'CONTACTED'
  | 'REPLIED'
  | 'QUALIFIED'
  | 'DISQUALIFIED'
  | 'INTERESTED'
  | 'QUOTATION'
  | 'SAMPLE'
  | 'NEGOTIATION'
  | 'WON'
  | 'LOST'
  | 'NURTURE'
  | 'DO_NOT_CONTACT'

export type SourceType = 'GOOGLE' | 'CUSTOMS' | 'LINKEDIN' | 'WEBSITE' | 'B2B' | 'EXHIBITION' | 'CSV_IMPORT'

export type SourceStatus = 'CONNECTED' | 'NOT_CONFIGURED' | 'ERROR' | 'DISABLED'

export type CrawlStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'PARTIAL_SUCCESS' | 'FAILED' | 'CANCELLED'

export type EmailVerificationStatus = 'VERIFIED' | 'UNVERIFIED' | 'RISKY' | 'INVALID'

export type TaskStatus = 'PENDING' | 'DUE' | 'COMPLETED' | 'PAUSED' | 'CANCELLED' | 'OVERDUE'

export type SmtpStatus = 'ACCEPTED' | 'FAILED' | 'PENDING' | 'UNKNOWN'

export type ReplyStatus = 'REPLIED' | 'NO_REPLY'

export type BounceStatus = 'NONE' | 'BOUNCED' | 'UNKNOWN'

export type CampaignStatus = 'DRAFT' | 'SCHEDULED' | 'RUNNING' | 'COMPLETED' | 'PAUSED' | 'CANCELLED'

export type TemplateCategory =
  | 'FIRST_OUTREACH'
  | 'FOLLOW_UP'
  | 'PRODUCT_INTRODUCTION'
  | 'PCB_CAPABILITY'
  | 'QUOTATION'
  | 'CUSTOMER_REPLY'

export type SuppressionType = 'UNSUBSCRIBED' | 'BOUNCED' | 'INVALID' | 'MANUAL'

export type ProcessingStatus = 'PENDING' | 'CLEANED' | 'FAILED' | 'IMPORTED'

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

export type RfqStatus = 'NEW' | 'REVIEWING' | 'QUOTED' | 'WON' | 'LOST' | 'ON_HOLD'

export type QuotationStatus = 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED'

export type ActivityType =
  | 'COMPANY_ADDED'
  | 'EMAIL_SENT'
  | 'EMAIL_REPLY'
  | 'GRADE_CHANGED'
  | 'STATUS_CHANGED'
  | 'TASK_COMPLETED'
  | 'NOTE_ADDED'
  | 'DATA_IMPORTED'
  | 'AI_ANALYSIS'

export type FollowupTaskType =
  | 'FIRST_OUTREACH'
  | 'FOLLOW_UP'
  | 'PRODUCT_INTRO'
  | 'CASE_STUDY'
  | 'FINAL_FOLLOWUP'
  | 'MANUAL'

export type AiRelevance = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN'

export type Sentiment = 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE'

export type InboxCategory = 'REPLY' | 'AUTOREPLY' | 'BOUNCE' | 'UNMATCHED' | 'OTHER'

// ---------- CRM: Companies / Contacts ----------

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

export interface CompanyCreatePayload {
  companyName: string
  legalName?: string
  website?: string
  countryCode: string
  city?: string
  address?: string
  industry?: string
  companyType?: string
  employeeSize?: string
  description?: string
  products?: string[]
  sourceType?: SourceType
  leadGrade?: LeadGrade
  leadStatus?: LeadStatus
}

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

export interface DataSourceConfig {
  id: number
  sourceType: SourceType
  name: string
  type: 'SEARCH_API' | 'DATA_PROVIDER' | 'CRAWLER' | 'IMPORT'
  status: SourceStatus
  description: string
  capabilities?: string[]
  lastRunAt?: string | null
  lastResult?: string | null
}

export interface SearchFormPayload {
  keyword: string
  countryCode?: string
  region?: string
  industry?: string
  product?: string
  companyType?: string
  sources: SourceType[]
  websiteRequired: boolean
  emailRequired: boolean
  limit: number
}

export interface SearchResultItem {
  id: number
  companyName: string
  countryCode: string
  countryName?: string
  website?: string | null
  email?: string | null
  industry?: string | null
  companyType?: string | null
  sourceType: SourceType
  completeness: number
  collectedAt: string
  demo?: boolean
}

export interface SearchExecution {
  taskId: number
  status: 'RUNNING' | 'COMPLETED' | 'FAILED' | 'NOT_CONFIGURED'
  resultCount: number
  demo: boolean
  unconfiguredSources: SourceType[]
  message?: string
}

export interface SearchHistoryItem {
  id: number
  keyword: string
  countryCode?: string
  sources: SourceType[]
  resultCount: number
  status: 'RUNNING' | 'COMPLETED' | 'FAILED' | 'NOT_CONFIGURED'
  taskId?: number
  searchedAt: string
}

export interface CrawlTask {
  id: number
  taskName: string
  sourceType: SourceType
  keyword: string
  countryCode: string
  status: CrawlStatus
  progress: number
  totalFound: number
  importedCount: number
  duplicateCount: number
  failedCount: number
  startedAt?: string | null
  finishedAt?: string | null
  createdAt: string
}

export interface CrawlTaskStats {
  total: number
  running: number
  completed: number
  failed: number
  cancelled: number
}

export interface CrawlLogItem {
  time: string
  level: 'INFO' | 'WARN' | 'ERROR'
  message: string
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
  currency?: string | null
  sourceType?: SourceType | null
}

// ---------- Email Marketing ----------

export interface EmailAccount {
  id: number
  accountName: string
  emailAddress: string
  smtpHost: string
  smtpPort: number
  smtpSecurity: 'SSL' | 'STARTTLS' | 'NONE'
  imapHost: string
  imapPort: number
  imapSecurity: 'SSL' | 'STARTTLS' | 'NONE'
  username?: string | null
  dailyLimit: number
  sentToday: number
  status: SourceStatus
  enabled: boolean
  lastSyncAt?: string | null
  createdAt: string
}

export interface EmailAccountPayload {
  accountName: string
  emailAddress: string
  smtpHost: string
  smtpPort: number
  smtpSecurity: 'SSL' | 'STARTTLS' | 'NONE'
  smtpUsername?: string
  smtpPassword?: string
  imapHost: string
  imapPort: number
  imapSecurity: 'SSL' | 'STARTTLS' | 'NONE'
  imapPassword?: string
  dailyLimit: number
  enabled?: boolean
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
}

export interface Campaign {
  id: number
  name: string
  targetLeads: number
  templateId: number
  templateName?: string
  accountId: number
  accountName?: string
  sentCount: number
  replyCount: number
  replyRate: number
  status: CampaignStatus
  scheduledAt?: string | null
  createdAt: string
}

export interface CampaignStats {
  total: number
  draft: number
  scheduled: number
  running: number
  completed: number
  paused: number
}

export interface CampaignRecipient {
  id: number
  companyName: string
  contactName: string
  email: string
  status: 'PENDING' | 'SENT' | 'SKIPPED_SUPPRESSED' | 'FAILED'
  sentAt?: string | null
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
  accountId?: number
  fromName?: string | null
  fromEmail: string
  companyId?: number | null
  companyName?: string | null
  contactId?: number | null
  contactName?: string | null
  subject: string
  preview: string
  body?: string
  receivedAt: string
  isRead: boolean
  category: InboxCategory
}

export interface InboxDetail {
  message: InboxMessage
  thread: InboxMessage[]
  company?: Company | null
  contact?: Contact | null
}

export interface SuppressionItem {
  id: number
  email: string
  type: SuppressionType
  reason?: string | null
  source?: string | null
  addedAt: string
}

// ---------- Follow-up ----------

export interface FollowupRule {
  id: number
  ruleName: string
  sequenceNumber: number
  delayDays: number
  templateId?: number | null
  templateName?: string | null
  enabled: boolean
}

export interface FollowupTask {
  id: number
  companyId: number
  companyName: string
  contactId?: number | null
  contactName?: string | null
  taskType: FollowupTaskType
  emailMessageId?: number | null
  subject?: string | null
  scheduledAt: string
  status: TaskStatus
  notes?: string | null
  countryCode?: string | null
  leadGrade?: LeadGrade
  overdueDays?: number
}

export interface FollowupStats {
  dueToday: number
  overdue: number
  completed: number
  paused: number
}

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
  emailType: TemplateCategory
  tone: 'PROFESSIONAL' | 'FRIENDLY' | 'DIRECT'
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

export interface Opportunity {
  id: number
  companyId: number
  companyName: string
  contactId?: number | null
  contactName?: string | null
  name: string
  stage: OpportunityStage
  estimatedAmount?: number | null
  currency?: string | null
  expectedCloseDate?: string | null
  lastActivityAt?: string | null
  createdAt: string
}

export interface Rfq {
  id: number
  rfqNumber: string
  companyId: number
  companyName: string
  contactName?: string | null
  product: string
  pcbSpec?: string | null
  quantity: number
  deliveryDate?: string | null
  status: RfqStatus
  receivedAt: string
}

export interface Quotation {
  id: number
  quotationNumber: string
  rfqNumber?: string | null
  companyId: number
  customerName: string
  product: string
  quantity: number
  unitPrice: number
  currency: string
  totalAmount: number
  validUntil: string
  status: QuotationStatus
  createdAt: string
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

export interface DashboardMetric {
  value: number
  delta?: number | null
  suffix?: string
  unavailable?: boolean
}

export interface DashboardOverview {
  totalCompanies: DashboardMetric
  totalContacts: DashboardMetric
  newLeads: DashboardMetric
  qualifiedLeads: DashboardMetric
  activeOpportunities: DashboardMetric
  emailsSent: DashboardMetric
  emailsAccepted: DashboardMetric
  emailsDelivered: DashboardMetric | null
  emailsReplied: DashboardMetric
  replyRate: DashboardMetric
  pendingReplies: number
}

export interface TrendPoint {
  date: string
  count: number
}

export interface CountryStat {
  countryCode: string
  countryName: string
  count: number
}

export interface SourceStat {
  sourceType: SourceType
  count: number
  percent: number
}

export interface GradeStat {
  grade: LeadGrade
  count: number
  percent: number
}

export interface EmailStats {
  sent: number
  accepted: number
  replied: number
  bounced: number
  replyRate: number
  trend: { date: string; sent: number; replied: number }[]
}

export interface FunnelStage {
  stage: string
  stageLabel: string
  count: number
  percent: number
}

export interface DashboardUpcoming {
  today: FollowupTask[]
  overdueCount: number
  next7Count: number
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
  status: SourceStatus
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
  requireApproval: boolean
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
