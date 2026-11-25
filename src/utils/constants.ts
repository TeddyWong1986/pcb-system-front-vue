import type {
  ActivityType,
  BounceStatus,
  CampaignStatus,
  CrawlStatus,
  EmailVerificationStatus,
  FollowupTaskType,
  LeadGrade,
  LeadStatus,
  OpportunityStage,
  ProcessingStatus,
  QuotationStatus,
  RfqStatus,
  SmtpStatus,
  SourceStatus,
  SourceType,
  SuppressionType,
  TemplateCategory,
  TemplateCategory as TemplateCategoryAlias
} from '@/types'

export type TagType = 'primary' | 'success' | 'warning' | 'danger' | 'info'

// ---------- Countries (subset relevant to PCB/electronics trade) ----------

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

// ---------- Options ----------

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

export const SOURCE_TYPE_OPTIONS: { value: SourceType; label: string }[] = [
  { value: 'GOOGLE', label: 'Google' },
  { value: 'CUSTOMS', label: 'Customs Data' },
  { value: 'LINKEDIN', label: 'LinkedIn' },
  { value: 'WEBSITE', label: 'Company Website' },
  { value: 'B2B', label: 'B2B Platforms' },
  { value: 'EXHIBITION', label: 'Exhibition Websites' },
  { value: 'CSV_IMPORT', label: 'CSV / Excel Import' }
]

export function sourceLabel(type?: SourceType | null): string {
  if (!type) return '—'
  return SOURCE_TYPE_OPTIONS.find((s) => s.value === type)?.label ?? type
}

export const LEAD_STATUS_OPTIONS: LeadStatus[] = [
  'NEW',
  'CONTACTED',
  'REPLIED',
  'QUALIFIED',
  'DISQUALIFIED',
  'WON',
  'LOST'
]

export const STATUS_TYPE_MAPS: Record<string, Record<string, TagType>> = {
  leadStatus: {
    NEW: 'info',
    VERIFIED: 'success',
    CONTACTED: 'primary',
    REPLIED: 'success',
    QUALIFIED: 'success',
    DISQUALIFIED: 'danger',
    INTERESTED: 'warning',
    QUOTATION: 'primary',
    SAMPLE: 'primary',
    NEGOTIATION: 'warning',
    WON: 'success',
    LOST: 'danger',
    NURTURE: 'info',
    DO_NOT_CONTACT: 'danger'
  },
  crawlStatus: {
    PENDING: 'info',
    RUNNING: 'primary',
    COMPLETED: 'success',
    PARTIAL_SUCCESS: 'warning',
    FAILED: 'danger',
    CANCELLED: 'info'
  },
  taskStatus: {
    PENDING: 'info',
    DUE: 'warning',
    COMPLETED: 'success',
    PAUSED: 'info',
    CANCELLED: 'info',
    OVERDUE: 'danger'
  },
  sourceStatus: {
    CONNECTED: 'success',
    NOT_CONFIGURED: 'warning',
    ERROR: 'danger',
    DISABLED: 'info'
  },
  smtpStatus: {
    ACCEPTED: 'success',
    FAILED: 'danger',
    PENDING: 'warning',
    UNKNOWN: 'info'
  },
  replyStatus: {
    REPLIED: 'success',
    NO_REPLY: 'info'
  },
  bounceStatus: {
    NONE: 'info',
    BOUNCED: 'danger',
    UNKNOWN: 'warning'
  },
  campaignStatus: {
    DRAFT: 'info',
    SCHEDULED: 'primary',
    RUNNING: 'success',
    COMPLETED: 'success',
    PAUSED: 'warning',
    CANCELLED: 'info'
  },
  emailVerification: {
    VERIFIED: 'success',
    UNVERIFIED: 'warning',
    RISKY: 'warning',
    INVALID: 'danger'
  },
  suppressionType: {
    UNSUBSCRIBED: 'warning',
    BOUNCED: 'danger',
    INVALID: 'info',
    MANUAL: 'info'
  },
  processingStatus: {
    PENDING: 'warning',
    CLEANED: 'success',
    FAILED: 'danger',
    IMPORTED: 'primary'
  },
  rfqStatus: {
    NEW: 'primary',
    REVIEWING: 'warning',
    QUOTED: 'info',
    WON: 'success',
    LOST: 'danger',
    ON_HOLD: 'info'
  },
  quotationStatus: {
    DRAFT: 'info',
    SENT: 'primary',
    ACCEPTED: 'success',
    REJECTED: 'danger',
    EXPIRED: 'warning'
  },
  searchStatus: {
    RUNNING: 'primary',
    COMPLETED: 'success',
    FAILED: 'danger',
    NOT_CONFIGURED: 'warning'
  },
  aiRelevance: {
    HIGH: 'success',
    MEDIUM: 'warning',
    LOW: 'info',
    UNKNOWN: 'info'
  },
  sentiment: {
    POSITIVE: 'success',
    NEUTRAL: 'info',
    NEGATIVE: 'danger'
  },
  inboxCategory: {
    REPLY: 'success',
    AUTOREPLY: 'info',
    BOUNCE: 'danger',
    UNMATCHED: 'warning',
    OTHER: 'info'
  }
}

export const GRADE_COLORS: Record<LeadGrade, string> = {
  A: '#16A34A',
  B: '#2563EB',
  C: '#F59E0B',
  D: '#6B7280',
  UNKNOWN: '#9CA3AF'
}

// ---------- Follow-up task types ----------

export const TASK_TYPE_OPTIONS: { value: FollowupTaskType; label: string }[] = [
  { value: 'FIRST_OUTREACH', label: 'First Outreach' },
  { value: 'FOLLOW_UP', label: 'Short Follow-up' },
  { value: 'PRODUCT_INTRO', label: 'PCB Product & Capability Intro' },
  { value: 'CASE_STUDY', label: 'Customer Case / Technical Advantage' },
  { value: 'FINAL_FOLLOWUP', label: 'Final Follow-up' },
  { value: 'MANUAL', label: 'Manual Task' }
]

export const ACTIVITY_TYPE_META: Record<ActivityType, { color: string; icon: string }> = {
  COMPANY_ADDED: { color: '#2563EB', icon: 'building' },
  EMAIL_SENT: { color: '#3B82F6', icon: 'send' },
  EMAIL_REPLY: { color: '#16A34A', icon: 'reply' },
  GRADE_CHANGED: { color: '#F59E0B', icon: 'star' },
  STATUS_CHANGED: { color: '#F59E0B', icon: 'refresh' },
  TASK_COMPLETED: { color: '#16A34A', icon: 'check' },
  NOTE_ADDED: { color: '#6B7280', icon: 'note' },
  DATA_IMPORTED: { color: '#7C3AED', icon: 'upload' },
  AI_ANALYSIS: { color: '#7C3AED', icon: 'sparkles' }
}

// ---------- Templates ----------

export const TEMPLATE_CATEGORY_OPTIONS: { value: TemplateCategoryAlias; label: string }[] = [
  { value: 'FIRST_OUTREACH', label: 'First Outreach' },
  { value: 'FOLLOW_UP', label: 'Follow-up' },
  { value: 'PRODUCT_INTRODUCTION', label: 'Product Introduction' },
  { value: 'PCB_CAPABILITY', label: 'PCB Capability Introduction' },
  { value: 'QUOTATION', label: 'Quotation' },
  { value: 'CUSTOMER_REPLY', label: 'Customer Reply' }
]

export const TEMPLATE_VARIABLES = [
  '{{company_name}}',
  '{{contact_name}}',
  '{{product_name}}',
  '{{sender_name}}',
  '{{company_website}}'
]

export const EMAIL_TYPE_OPTIONS = TEMPLATE_CATEGORY_OPTIONS
export const TONE_OPTIONS: { value: 'PROFESSIONAL' | 'FRIENDLY' | 'DIRECT'; label: string }[] = [
  { value: 'PROFESSIONAL', label: 'Professional' },
  { value: 'FRIENDLY', label: 'Friendly' },
  { value: 'DIRECT', label: 'Direct' }
]

// ---------- Sales ----------

export const OPPORTUNITY_STAGES: OpportunityStage[] = [
  'NEW_LEAD',
  'CONTACTED',
  'REPLIED',
  'QUALIFIED',
  'RFQ_RECEIVED',
  'QUOTATION_SENT',
  'SAMPLE_REQUESTED',
  'SAMPLE_SENT',
  'NEGOTIATION',
  'WON',
  'LOST'
]

export const RFQ_STATUS_OPTIONS: RfqStatus[] = ['NEW', 'REVIEWING', 'QUOTED', 'WON', 'LOST', 'ON_HOLD']
export const QUOTATION_STATUS_OPTIONS: QuotationStatus[] = ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED']
export const CURRENCY_OPTIONS = ['USD', 'EUR', 'GBP', 'CNY', 'JPY']

// ---------- Misc ----------

export const SMTP_STATUS_OPTIONS: SmtpStatus[] = ['ACCEPTED', 'FAILED', 'PENDING', 'UNKNOWN']
export const BOUNCE_STATUS_OPTIONS: BounceStatus[] = ['NONE', 'BOUNCED', 'UNKNOWN']
export const CAMPAIGN_STATUS_OPTIONS: CampaignStatus[] = ['DRAFT', 'SCHEDULED', 'RUNNING', 'COMPLETED', 'PAUSED', 'CANCELLED']
export const EMAIL_VERIFICATION_OPTIONS: EmailVerificationStatus[] = ['VERIFIED', 'UNVERIFIED', 'RISKY', 'INVALID']
export const SUPPRESSION_TYPE_OPTIONS: SuppressionType[] = ['UNSUBSCRIBED', 'BOUNCED', 'INVALID', 'MANUAL']
export const PROCESSING_STATUS_OPTIONS: ProcessingStatus[] = ['PENDING', 'CLEANED', 'FAILED', 'IMPORTED']
export const CRAWL_STATUS_OPTIONS: CrawlStatus[] = ['PENDING', 'RUNNING', 'COMPLETED', 'PARTIAL_SUCCESS', 'FAILED', 'CANCELLED']
export const SOURCE_STATUS_OPTIONS: SourceStatus[] = ['CONNECTED', 'NOT_CONFIGURED', 'ERROR', 'DISABLED']

export const PIPELINE_STAGES: LeadStatus[] = ['NEW', 'CONTACTED', 'REPLIED', 'QUALIFIED', 'DISQUALIFIED']

export const SOURCE_LABELS: Record<SourceType, string> = {
  GOOGLE: 'Google',
  CUSTOMS: 'Customs Data',
  LINKEDIN: 'LinkedIn',
  WEBSITE: 'Company Website',
  B2B: 'B2B Platforms',
  EXHIBITION: 'Exhibition Websites',
  CSV_IMPORT: 'CSV / Excel Import'
}
