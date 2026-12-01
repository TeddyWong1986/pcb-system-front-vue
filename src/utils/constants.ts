/* ============================================================
   Enum metadata — T01.
   Every enum is described by `{ value, labelKey, tagType }`:
   - value:    the wire value (identical to the prototype mock / API)
   - labelKey: vue-i18n key under `common.enums.*` (en + zh-CN)
   - tagType:  tone, copied from the prototype (`STATUS_TONE`, `JOB`, `CONN`, `CAP`, ...)
   ============================================================ */
import type {
  ActivityType,
  AiEmailType,
  AiTone,
  Association,
  BounceStatus,
  CampaignStatus,
  ConnectionTestStatus,
  CrawlStatus,
  Currency,
  EmailVerificationStatus,
  FollowupDisplayState,
  FollowupOutcome,
  FollowupTaskKind,
  FollowupTaskState,
  InboundKind,
  LeadGrade,
  LeadStatus,
  OpportunityStage,
  ProcessingStatus,
  QuotationStatus,
  RfqStatus,
  SearchResultStatus,
  SendJobStatus,
  SmtpStatus,
  SourceCapability,
  SourceType,
  SuppressionReason,
  SuppressionType,
  TemplateCategory,
  TimelineCategory
} from '@/types'

/**
 * Prototype tag tones (styles.css `.tag.<tone>`). `neutral` = grey fill, `outline` = border only.
 * T05 StatusTag maps tones to CSS; Element Plus `el-tag` types are not used directly because the
 * prototype has two extra tones.
 */
export type TagTone = 'success' | 'info' | 'warning' | 'danger' | 'neutral' | 'outline'

export interface EnumOption<T extends string> {
  value: T
  labelKey: string
  tagType: TagTone
}

const K = 'common.enums'

/** Build options whose label key is `<group>.<VALUE>`. */
function opts<T extends string>(group: string, entries: readonly (readonly [T, TagTone])[]): EnumOption<T>[] {
  return entries.map(([value, tagType]) => ({ value, labelKey: `${K}.${group}.${value}`, tagType }))
}

/** Build options with an explicit i18n key suffix (for values that are not identifiers). */
function optsKeyed<T extends string>(
  group: string,
  entries: readonly (readonly [T, string, TagTone])[]
): EnumOption<T>[] {
  return entries.map(([value, key, tagType]) => ({ value, labelKey: `${K}.${group}.${key}`, tagType }))
}

/** Look up an option; returns undefined for unknown / null values (callers render "—"). */
export function findOption<T extends string>(
  options: readonly EnumOption<T>[],
  value: string | null | undefined
): EnumOption<T> | undefined {
  if (value === null || value === undefined) return undefined
  return options.find((o) => o.value === value)
}

export function toneOf<T extends string>(options: readonly EnumOption<T>[], value: string | null | undefined): TagTone {
  return findOption(options, value)?.tagType ?? 'neutral'
}

export function valuesOf<T extends string>(options: readonly EnumOption<T>[]): T[] {
  return options.map((o) => o.value)
}

/** Prototype components.js `STATUS_TONE` for values without an EnumOption list. */
export const STATUS_TONE_FALLBACK: Record<string, TagTone> = {
  PENDING: 'neutral',
  RUNNING: 'info',
  COMPLETED: 'success',
  PARTIAL_SUCCESS: 'warning',
  FAILED: 'danger',
  CANCELLED: 'neutral',
  PAUSED: 'warning',
  DUE: 'info',
  OVERDUE: 'danger',
  ERROR: 'danger',
  DISABLED: 'outline',
  ACCEPTED: 'info',
  SENT: 'neutral',
  DELIVERED: 'success',
  BOUNCED: 'danger',
  UNSUBSCRIBED: 'danger',
  UNKNOWN: 'warning',
  OPEN: 'warning',
  RESOLVED: 'success',
  CLOSED: 'neutral',
  PROCESSING: 'info'
}


// ---------- Lead status (PRD 13, prototype STATUS_TONE) ----------

export const LEAD_STATUS_OPTIONS: EnumOption<LeadStatus>[] = opts<LeadStatus>('leadStatus', [
  ['NEW', 'info'],
  ['VERIFIED', 'info'],
  ['QUALIFIED', 'success'],
  ['CONTACTED', 'neutral'],
  ['REPLIED', 'warning'],
  ['INTERESTED', 'success'],
  ['QUOTATION', 'info'],
  ['SAMPLE', 'info'],
  ['NEGOTIATION', 'warning'],
  ['WON', 'success'],
  ['LOST', 'danger'],
  ['NURTURE', 'neutral'],
  ['DO_NOT_CONTACT', 'danger']
])

export const LEAD_STATUSES: LeadStatus[] = valuesOf(LEAD_STATUS_OPTIONS)

/** REPLIED is only set by a real matched reply, never manually (prototype mock-crm.js). TBD-18 */
export const LEAD_STATUS_MANUAL_FORBIDDEN: LeadStatus[] = ['REPLIED']

/** Statuses that require a reason when set manually (prototype `NEED_REASON`). TBD-18 */
export const LEAD_STATUS_NEEDS_REASON: LeadStatus[] = ['LOST', 'NURTURE', 'DO_NOT_CONTACT']

/** Effect on open follow-up tasks when a company enters the status (prototype mock-crm.js `STOP`). */
export const LEAD_STATUS_FOLLOWUP_EFFECT: Partial<Record<LeadStatus, 'CANCELLED' | 'PAUSED'>> = {
  WON: 'CANCELLED',
  LOST: 'CANCELLED',
  DO_NOT_CONTACT: 'CANCELLED',
  NURTURE: 'PAUSED'
}

export interface PipelineColumn {
  key: 'newLead' | 'contacted' | 'replied' | 'qualified' | 'disqualified'
  labelKey: string
  statuses: LeadStatus[]
  /** Status written when a card is dropped here; null = drop not allowed; 'CHOOSE' = user picks. */
  target: LeadStatus | null | 'CHOOSE'
}

/**
 * Lead Pipeline 5 columns (prototype pages-crm.js `COLS`).
 * TBD-18: the "Disqualified" column = LOST / NURTURE / DO_NOT_CONTACT; INTERESTED and later
 * statuses are not on the board (summarised separately and linked to Opportunities).
 */
export const PIPELINE_COLUMNS: PipelineColumn[] = [
  { key: 'newLead', labelKey: `${K}.pipeline.newLead`, statuses: ['NEW', 'VERIFIED'], target: 'NEW' },
  { key: 'contacted', labelKey: `${K}.pipeline.contacted`, statuses: ['CONTACTED'], target: 'CONTACTED' },
  { key: 'replied', labelKey: `${K}.pipeline.replied`, statuses: ['REPLIED'], target: null },
  { key: 'qualified', labelKey: `${K}.pipeline.qualified`, statuses: ['QUALIFIED'], target: 'QUALIFIED' },
  {
    key: 'disqualified',
    labelKey: `${K}.pipeline.disqualified`,
    statuses: ['LOST', 'NURTURE', 'DO_NOT_CONTACT'],
    target: 'CHOOSE'
  }
]

// ---------- Lead grade ----------

export const LEAD_GRADES: LeadGrade[] = ['A', 'B', 'C', 'D', 'UNKNOWN']

/** Prototype charts.js `GRADE_COLOR`. */
export const GRADE_COLORS: Record<LeadGrade, string> = {
  A: '#16A34A',
  B: '#2563EB',
  C: '#F59E0B',
  D: '#6B7280',
  UNKNOWN: '#D1D5DB'
}

// ---------- Contact email status ----------

export const EMAIL_VERIFICATION_OPTIONS: EnumOption<EmailVerificationStatus>[] = opts<EmailVerificationStatus>(
  'emailStatus',
  [
    ['VALID', 'success'],
    ['UNVERIFIED', 'warning'],
    ['INVALID', 'danger'],
    ['BOUNCED', 'danger'],
    ['UNSUBSCRIBED', 'danger']
  ]
)

/** Only these can be set by hand; BOUNCED / UNSUBSCRIBED come from real events (EMAIL-FLOW §10). */
export const MANUAL_EMAIL_STATUSES: EmailVerificationStatus[] = ['VALID', 'UNVERIFIED', 'INVALID']

// ---------- Data sources ----------

/** Lead sources (prototype mock.js `SOURCE_LABEL`). MANUAL = created by hand in CRM (not a search source). */
export const SOURCE_TYPE_OPTIONS: { value: SourceType; labelKey: string }[] = (
  ['GOOGLE', 'CUSTOMS', 'LINKEDIN', 'WEBSITE', 'B2B', 'EXHIBITION', 'CSV_IMPORT', 'MANUAL'] as const
).map((value) => ({ value, labelKey: `${K}.sourceType.${value}` }))

/** Display value for a source the Owner disabled (not a capability; prototype pages-leadgen.js). */
export type SourceCapabilityDisplay = SourceCapability | 'DISABLED'

/**
 * Capability tones follow the prototype `STATUS_TONE` used by Lead Generation pages
 * (`VERIFIED_SRC` → VERIFIED). Note: pages-analytics.js `CAP` swaps IMPLEMENTED/NOT_CONFIGURED
 * (outline/neutral); the Lead Generation tones are used everywhere for consistency.
 */
export const SOURCE_CAPABILITY_OPTIONS: EnumOption<SourceCapabilityDisplay>[] = opts<SourceCapabilityDisplay>(
  'capability',
  [
    ['IMPLEMENTED', 'neutral'],
    ['CONFIGURED', 'info'],
    ['CONNECTED', 'success'],
    ['VERIFIED', 'success'],
    ['NOT_CONFIGURED', 'outline'],
    ['BLOCKED', 'danger'],
    ['DISABLED', 'outline']
  ]
)

/** Capabilities that may be selected for a search (prototype mock-leadgen.js `USABLE`). */
export const USABLE_CAPABILITIES: SourceCapability[] = ['CONFIGURED', 'CONNECTED', 'VERIFIED']

export const CRAWL_STATUS_OPTIONS: EnumOption<CrawlStatus>[] = opts<CrawlStatus>('crawlStatus', [
  ['PENDING', 'neutral'],
  ['RUNNING', 'info'],
  ['COMPLETED', 'success'],
  ['PARTIAL_SUCCESS', 'warning'],
  ['FAILED', 'danger'],
  ['CANCELLED', 'neutral']
])

/** Import status of a collected candidate (prototype pages-leadgen.js `RES_STATUS`). */
export const SEARCH_RESULT_STATUS_OPTIONS: EnumOption<SearchResultStatus>[] = opts<SearchResultStatus>(
  'resultStatus',
  [
    ['NEW', 'neutral'],
    ['IN_CRM', 'info'],
    ['SUSPECTED', 'warning'],
    ['IMPORTED', 'success'],
    ['LINKED', 'success'],
    ['IN_REVIEW', 'warning'],
    ['REJECTED', 'neutral']
  ]
)

/**
 * Raw-data processing status, 7 values (prototype pages-datacenter.js `PROC`, mock-datacenter.js).
 * Data Cleaning tabs (PENDING / READY / CLEANED / FAILED / ALL) are view filters, not statuses.
 */
export const PROCESSING_STATUS_OPTIONS: EnumOption<ProcessingStatus>[] = opts<ProcessingStatus>('processingStatus', [
  ['RAW', 'outline'],
  ['NORMALIZED', 'info'],
  ['FAILED', 'danger'],
  ['IN_REVIEW', 'warning'],
  ['IMPORTED', 'success'],
  ['LINKED', 'success'],
  ['REJECTED', 'neutral']
])

// ---------- Email ----------

/** Email account per-protocol test status (prototype pages-email.js `CONN`). */
export const CONNECTION_TEST_OPTIONS: EnumOption<ConnectionTestStatus>[] = opts<ConnectionTestStatus>('connection', [
  ['NOT_TESTED', 'outline'],
  ['CONNECTED', 'success'],
  ['AUTH_FAILED', 'danger'],
  ['TLS_ERROR', 'danger']
])

/** Send-job status (prototype pages-email.js `JOB`). TBD-07/10 */
export const SEND_JOB_STATUS_OPTIONS: EnumOption<SendJobStatus>[] = opts<SendJobStatus>('sendJob', [
  ['QUEUED', 'info'],
  ['SENDING', 'info'],
  ['ACCEPTED', 'success'],
  ['FAILED', 'danger'],
  ['UNKNOWN', 'warning'],
  ['BLOCKED', 'danger'],
  ['PAUSED', 'warning'],
  ['CANCELLED', 'neutral']
])

export const SMTP_STATUS_OPTIONS: EnumOption<SmtpStatus>[] = opts<SmtpStatus>('smtpStatus', [
  ['ACCEPTED', 'success'],
  ['FAILED', 'danger']
])

export const BOUNCE_STATUS_OPTIONS: EnumOption<BounceStatus>[] = opts<BounceStatus>('bounceStatus', [
  ['NONE', 'neutral'],
  ['BOUNCED', 'danger'],
  ['UNKNOWN', 'warning']
])

/** Campaign status (prototype pages-email.js `CMP`). TBD-09 */
export const CAMPAIGN_STATUS_OPTIONS: EnumOption<CampaignStatus>[] = opts<CampaignStatus>('campaignStatus', [
  ['DRAFT', 'outline'],
  ['SCHEDULED', 'info'],
  ['RUNNING', 'info'],
  ['COMPLETED', 'success'],
  ['PAUSED', 'warning'],
  ['CANCELLED', 'neutral']
])

/** Template categories (prototype mock-email.js `CATEGORIES`). */
export const TEMPLATE_CATEGORY_OPTIONS: EnumOption<TemplateCategory>[] = optsKeyed<TemplateCategory>(
  'templateCategory',
  [
    ['First Outreach', 'firstOutreach', 'neutral'],
    ['Follow-up', 'followUp', 'neutral'],
    ['Product Introduction', 'productIntroduction', 'neutral'],
    ['PCB Capability Introduction', 'pcbCapabilityIntroduction', 'neutral'],
    ['Quotation', 'quotation', 'neutral'],
    ['Customer Reply', 'customerReply', 'neutral']
  ]
)

/** Allowed template variables (prototype mock-email.js `VARS`). */
export const TEMPLATE_VARIABLES = [
  'company_name',
  'contact_name',
  'product_name',
  'sender_name',
  'company_website'
] as const

/** Suppression reason (prototype pages-email.js `SUP`). */
export const SUPPRESSION_REASON_OPTIONS: EnumOption<SuppressionReason>[] = opts<SuppressionReason>(
  'suppressionReason',
  [
    ['UNSUBSCRIBED', 'danger'],
    ['BOUNCED', 'danger'],
    ['INVALID', 'warning'],
    ['MANUAL', 'neutral']
  ]
)

export const SUPPRESSION_TYPE_OPTIONS: EnumOption<SuppressionType>[] = opts<SuppressionType>('suppressionType', [
  ['EMAIL', 'outline'],
  ['DOMAIN', 'outline']
])

/** Inbound kind (prototype pages-email.js `KIND`; REPLY has no badge there → neutral). */
export const INBOUND_KIND_OPTIONS: EnumOption<InboundKind>[] = opts<InboundKind>('inboundKind', [
  ['REPLY', 'neutral'],
  ['AUTO_REPLY', 'neutral'],
  ['BOUNCE', 'danger']
])

/** Association (prototype Inbox: UNMATCHED → warning badge). */
export const ASSOCIATION_OPTIONS: EnumOption<Association>[] = opts<Association>('association', [
  ['MATCHED', 'success'],
  ['MANUAL', 'info'],
  ['UNMATCHED', 'warning']
])

// ---------- Follow-up ----------

export const FOLLOWUP_STATE_OPTIONS: EnumOption<FollowupTaskState>[] = opts<FollowupTaskState>('followupState', [
  ['PENDING', 'neutral'],
  ['PAUSED', 'warning'],
  ['COMPLETED', 'success'],
  ['CANCELLED', 'neutral']
])

/** Derived display states (prototype pages-followup.js `ST`). TBD-26 */
export const FOLLOWUP_DISPLAY_OPTIONS: EnumOption<FollowupDisplayState>[] = opts<FollowupDisplayState>(
  'followupDisplay',
  [
    ['DUE', 'warning'],
    ['OVERDUE', 'danger'],
    ['UPCOMING', 'info'],
    ['PAUSED', 'warning'],
    ['COMPLETED', 'success'],
    ['CANCELLED', 'neutral']
  ]
)

export const FOLLOWUP_KIND_OPTIONS: EnumOption<FollowupTaskKind>[] = opts<FollowupTaskKind>('followupKind', [
  ['EMAIL', 'outline'],
  ['CALL', 'outline'],
  ['TASK', 'outline']
])

export const FOLLOWUP_OUTCOME_OPTIONS: EnumOption<FollowupOutcome>[] = opts<FollowupOutcome>('followupOutcome', [
  ['EMAIL_SENT', 'success'],
  ['CALLED', 'neutral'],
  ['HANDLED_OUTSIDE', 'neutral'],
  ['OTHER', 'neutral']
])

/**
 * Derive the display state of a follow-up task (prototype mock-followup.js `derived`).
 * TBD-26: DUE / OVERDUE / UPCOMING are computed from the due date in local time, never stored.
 */
export function deriveFollowupStatus(
  state: FollowupTaskState,
  dueAt: string | number | Date,
  now: number | Date = Date.now()
): FollowupDisplayState {
  if (state !== 'PENDING') return state
  const startOfDay = (v: string | number | Date): number => {
    const d = new Date(v)
    d.setHours(0, 0, 0, 0)
    return d.getTime()
  }
  const due = startOfDay(dueAt)
  const today = startOfDay(now)
  if (due < today) return 'OVERDUE'
  if (due === today) return 'DUE'
  return 'UPCOMING'
}

// ---------- AI ----------

export const AI_EMAIL_TYPE_OPTIONS: EnumOption<AiEmailType>[] = optsKeyed<AiEmailType>('aiEmailType', [
  ['First Outreach', 'firstOutreach', 'neutral'],
  ['Short Follow-up', 'shortFollowUp', 'neutral'],
  ['Product / Process Introduction', 'productProcessIntroduction', 'neutral'],
  ['Case Study / Advantages', 'caseStudyAdvantages', 'neutral'],
  ['Quotation Cover', 'quotationCover', 'neutral'],
  ['Reply to Customer', 'replyToCustomer', 'neutral']
])

export const AI_TONE_OPTIONS: EnumOption<AiTone>[] = optsKeyed<AiTone>('aiTone', [
  ['Professional', 'professional', 'neutral'],
  ['Friendly', 'friendly', 'neutral'],
  ['Concise', 'concise', 'neutral']
])

// ---------- Sales (TBD-18 / TBD-01 candidates) ----------

/** Prototype pages-sales.js `STAGE_TONE`. */
export const OPPORTUNITY_STAGE_OPTIONS: EnumOption<OpportunityStage>[] = opts<OpportunityStage>('opportunityStage', [
  ['NEW_LEAD', 'outline'],
  ['CONTACTED', 'info'],
  ['REPLIED', 'warning'],
  ['QUALIFIED', 'info'],
  ['RFQ_RECEIVED', 'info'],
  ['QUOTATION_SENT', 'info'],
  ['SAMPLE_REQUESTED', 'warning'],
  ['SAMPLE_SENT', 'warning'],
  ['NEGOTIATION', 'warning'],
  ['WON', 'success'],
  ['LOST', 'neutral']
])

export const OPPORTUNITY_STAGES: OpportunityStage[] = valuesOf(OPPORTUNITY_STAGE_OPTIONS)

/** Prototype pages-sales.js `RFQ_TONE`. */
export const RFQ_STATUS_OPTIONS: EnumOption<RfqStatus>[] = opts<RfqStatus>('rfqStatus', [
  ['NEW', 'info'],
  ['REVIEWING', 'warning'],
  ['QUOTED', 'info'],
  ['WON', 'success'],
  ['LOST', 'neutral'],
  ['CANCELLED', 'neutral']
])

/** Prototype pages-sales.js `QT_TONE`. EXPIRED is derived (TBD-18). */
export const QUOTATION_STATUS_OPTIONS: EnumOption<QuotationStatus>[] = opts<QuotationStatus>('quotationStatus', [
  ['DRAFT', 'outline'],
  ['SENT', 'info'],
  ['ACCEPTED', 'success'],
  ['REJECTED', 'neutral'],
  ['EXPIRED', 'warning'],
  ['CANCELLED', 'neutral']
])

/** Prototype mock-sales.js `CURR`. Amounts in different currencies are never added together. */
export const CURRENCIES: Currency[] = ['USD', 'EUR', 'GBP', 'CNY', 'JPY']

// ---------- Activity ----------

/** Customer Timeline category icons (prototype pages-crm.js `CAT_IC`). */
export const TIMELINE_CATEGORY_ICONS: Record<TimelineCategory, string> = {
  DISCOVERY: 'database',
  CRM: 'building',
  EMAIL: 'mail',
  FOLLOWUP: 'calendarCheck',
  TRADE: 'file',
  AI: 'sparkles',
  SALES: 'briefcase'
}

/**
 * CRM activity record type → timeline category / icon.
 * DECISION: the prototype has no per-type icon for `crm.activities`; each type uses the icon of the
 * timeline category it belongs to (`CAT_IC`).
 */
export const ACTIVITY_TYPE_META: Record<ActivityType, { category: TimelineCategory; icon: string }> = {
  CRM: { category: 'CRM', icon: TIMELINE_CATEGORY_ICONS.CRM },
  STATUS: { category: 'CRM', icon: TIMELINE_CATEGORY_ICONS.CRM },
  GRADE: { category: 'CRM', icon: TIMELINE_CATEGORY_ICONS.CRM },
  CONTACT: { category: 'CRM', icon: TIMELINE_CATEGORY_ICONS.CRM },
  MERGE: { category: 'CRM', icon: TIMELINE_CATEGORY_ICONS.CRM },
  TRADE: { category: 'TRADE', icon: TIMELINE_CATEGORY_ICONS.TRADE },
  AI: { category: 'AI', icon: TIMELINE_CATEGORY_ICONS.AI },
  EMAIL: { category: 'EMAIL', icon: TIMELINE_CATEGORY_ICONS.EMAIL },
  FOLLOWUP: { category: 'FOLLOWUP', icon: TIMELINE_CATEGORY_ICONS.FOLLOWUP },
  SALES: { category: 'SALES', icon: TIMELINE_CATEGORY_ICONS.SALES }
}

// ---------- Countries / form options (demo master data, not translated) ----------

export const COUNTRY_OPTIONS: { code: string; name: string }[] = [
  { code: 'DE', name: 'Germany' },
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'FR', name: 'France' },
  { code: 'IT', name: 'Italy' },
  { code: 'ES', name: 'Spain' },
  { code: 'PL', name: 'Poland' },
  { code: 'SE', name: 'Sweden' },
  { code: 'FI', name: 'Finland' },
  { code: 'AT', name: 'Austria' },
  { code: 'CH', name: 'Switzerland' },
  { code: 'CA', name: 'Canada' },
  { code: 'MX', name: 'Mexico' },
  { code: 'BR', name: 'Brazil' },
  { code: 'JP', name: 'Japan' },
  { code: 'KR', name: 'South Korea' },
  { code: 'SG', name: 'Singapore' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'TH', name: 'Thailand' },
  { code: 'VN', name: 'Vietnam' },
  { code: 'IN', name: 'India' },
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'TR', name: 'Turkey' },
  { code: 'IL', name: 'Israel' },
  { code: 'AU', name: 'Australia' },
  { code: 'CZ', name: 'Czech Republic' },
  { code: 'HU', name: 'Hungary' },
  { code: 'RO', name: 'Romania' },
  { code: 'PT', name: 'Portugal' }
]

export function countryName(code?: string | null): string {
  if (!code) return '—'
  return COUNTRY_OPTIONS.find((c) => c.code === code)?.name ?? code
}

export const INDUSTRY_OPTIONS = [
  'Electronics Manufacturing',
  'Automotive Electronics',
  'Industrial Automation',
  'Medical Devices',
  'Consumer Electronics',
  'Telecommunications',
  'Aerospace & Defense',
  'IoT & Smart Devices',
  'Energy & Power Electronics',
  'Electronic Components Distribution'
]

/** ui/TASKS.md #9: the spec default "Manufacturer" is not a PRD value → default is "PCB Manufacturer". */
export const COMPANY_TYPE_OPTIONS = [
  'PCB Manufacturer',
  'PCBA Manufacturer',
  'Electronics Manufacturer',
  'EMS Provider',
  'OEM',
  'ODM',
  'Electronics Distributor',
  'PCB Buyer',
  'Other'
]

export const PRODUCT_OPTIONS = ['PCB', 'PCBA', 'Rigid PCB', 'Flexible PCB', 'HDI PCB', 'Components', 'Other']
