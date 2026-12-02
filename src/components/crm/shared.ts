/**
 * Shared CRM helpers for the company pages (T10): tone maps, option lists and relative dates.
 * Kept out of <script setup> so several components can use them.
 */
import { Briefcase, Building2, CalendarCheck, Database, FileText, Mail, Sparkles, type LucideIcon } from 'lucide-vue-next'
import type { ContactabilityState, ContactSource, PcbRelevance, TimelineCategory } from '@/types'
import type { EnumOption, TagTone } from '@/utils/constants'
import { DASH } from '@/utils/format'

/** Milliseconds in a day (local calendar differences are rounded away in `dayDiff`). */
const DAY = 86_400_000

/** Prototype `CT_TONE`. */
export const CONTACTABILITY_TONE: Record<ContactabilityState, TagTone> = {
  OK: 'success',
  UNVERIFIED: 'warning',
  BLOCKED: 'danger',
  NO_EMAIL: 'neutral',
  ARCHIVED: 'neutral'
}

/** Prototype `REL` — PCB evidence of a customs record. */
export const RELEVANCE_OPTIONS: EnumOption<PcbRelevance>[] = [
  { value: 'PCB_HS', labelKey: 'crm.enum.relevance.PCB_HS', tagType: 'success' },
  { value: 'VERIFY', labelKey: 'crm.enum.relevance.VERIFY', tagType: 'warning' },
  { value: 'NOT_PCB', labelKey: 'crm.enum.relevance.NOT_PCB', tagType: 'neutral' }
]

export const CONTACT_SOURCE_OPTIONS: EnumOption<ContactSource>[] = [
  { value: 'WEBSITE', labelKey: 'crm.enum.contactSource.WEBSITE', tagType: 'info' },
  { value: 'CSV_IMPORT', labelKey: 'crm.enum.contactSource.CSV_IMPORT', tagType: 'neutral' },
  { value: 'MANUAL', labelKey: 'crm.enum.contactSource.MANUAL', tagType: 'neutral' },
  { value: 'EXHIBITION', labelKey: 'crm.enum.contactSource.EXHIBITION', tagType: 'info' }
]

/** Prototype `CAT_IC`. */
export const TIMELINE_ICONS: Record<TimelineCategory, LucideIcon> = {
  DISCOVERY: Database,
  CRM: Building2,
  EMAIL: Mail,
  FOLLOWUP: CalendarCheck,
  TRADE: FileText,
  AI: Sparkles,
  SALES: Briefcase
}

/** Prototype `CRM().INDUSTRIES` — the values the demo records actually carry. */
export const CRM_INDUSTRIES = [
  'Electronics Manufacturing',
  'PCB / PCBA Manufacturing',
  'EMS / Contract Manufacturing',
  'Automotive Electronics',
  'Industrial Electronics',
  'Medical Electronics',
  'Consumer Electronics',
  'Telecom / Networking',
  'Electronics Distribution'
] as const

/** Prototype `CRM().SIZES`. */
export const CRM_SIZES = ['1–10', '11–50', '51–200', '201–500', '501–1,000', '1,000+'] as const

/** Prototype `CRM().TITLES` — the job titles the demo contacts actually carry (highest priority first). */
export const CRM_TITLES = [
  'Purchasing Manager',
  'Procurement Manager',
  'Purchasing Director',
  'Supply Chain Manager',
  'Sourcing Manager',
  'Hardware Engineer',
  'Engineering Manager',
  'CEO / Founder'
] as const

/** Revenue currencies offered by the prototype form (no default is assumed). */
export const REVENUE_CURRENCIES = ['EUR', 'USD', 'GBP', 'PLN', 'SEK', 'CZK'] as const

/** Whole-day difference between a timestamp and today (negative = in the past). */
export function dayDiff(at: string | number, now: number = Date.now()): number {
  const a = new Date(at)
  a.setHours(0, 0, 0, 0)
  const b = new Date(now)
  b.setHours(0, 0, 0, 0)
  return Math.round((a.getTime() - b.getTime()) / DAY)
}

/** Localised "today / tomorrow / N days ago" label (prototype `relDay`). */
export function relDay(t: (key: string, args?: Record<string, unknown>) => string, at: string | number | null): string {
  if (!at) return DASH
  const d = dayDiff(at)
  if (d === 0) return t('crm.common.today')
  if (d === 1) return t('crm.common.tomorrow')
  if (d === -1) return t('crm.common.yesterday')
  return d < 0 ? t('crm.common.daysAgo', { n: -d }) : t('crm.common.inDays', { n: d })
}

/** Split "1,234 USD" style amounts without converting currencies. */
export function moneyText(value: number | null, currency: string | null, unknown: string): string {
  if (value === null || value === undefined) return unknown
  return `${value.toLocaleString('en-US')}${currency ? ` ${currency}` : ''}`
}
