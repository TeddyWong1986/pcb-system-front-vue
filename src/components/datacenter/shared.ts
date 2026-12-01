/**
 * Data Center shared bits (T09): enum option lists for StatusTag, source icons/labels and the
 * raw-record helper constants used by the four pages and their drawers.
 * Tones mirror prototype pages-datacenter.js (`PROC` / `NORMS` / `EMAILS` / `BSTAT` / `OUTC` / `LV`).
 */
import type { Component } from 'vue'
import { Building2, CalendarDays, FileText, Link, Pencil, Search, Upload, Users } from 'lucide-vue-next'
import { downloadCsv, type CsvColumn } from '@/utils/export'
import type { EnumOption, TagTone } from '@/utils/constants'
import type {
  DuplicateAction,
  DuplicateCaseStatus,
  DuplicateCaseType,
  EmailCheckStatus,
  EvidenceLevel,
  ImportBatchDetail,
  ImportBatchStatus,
  ImportBatchType,
  ImportRowOutcome,
  ImportRowView,
  NormalizeRules,
  NormalizeStatus,
  ProcessingStatus
} from '@/types'

const E = 'datacenter.enum'

function mk<T extends string>(group: string, entries: readonly (readonly [T, TagTone])[]): EnumOption<T>[] {
  return entries.map(([value, tagType]) => ({ value, labelKey: `${E}.${group}.${value}`, tagType }))
}

/** Normalized layer status (prototype `NORMS`). */
export const NORM_STATUS_OPTIONS = mk<NormalizeStatus>('normStatus', [
  ['PENDING', 'outline'],
  ['CLEANED', 'success'],
  ['FAILED', 'danger']
])

/** Email check result (prototype `EMAILS`). */
export const EMAIL_CHECK_OPTIONS = mk<EmailCheckStatus>('emailCheck', [
  ['VALID', 'success'],
  ['INVALID', 'danger'],
  ['FREEMAIL', 'warning'],
  ['DOMAIN_MISMATCH', 'warning'],
  ['UNCHECKED', 'neutral']
])

/** Import batch status (prototype `BSTAT`). */
export const BATCH_STATUS_OPTIONS = mk<ImportBatchStatus>('batchStatus', [
  ['COMPLETED', 'success'],
  ['PARTIAL_SUCCESS', 'warning'],
  ['FAILED', 'danger'],
  ['PROCESSING', 'info']
])

/** Per-row import outcome (prototype `OUTC`). */
export const ROW_OUTCOME_OPTIONS = mk<ImportRowOutcome>('outcome', [
  ['CREATED', 'success'],
  ['LINKED', 'info'],
  ['REVIEW', 'warning'],
  ['SKIPPED', 'neutral'],
  ['FAILED', 'danger']
])

/** Duplicate decision (prototype `DEC`). */
export const DECISION_OPTIONS = mk<DuplicateAction>('decision', [
  ['KEEP_A', 'neutral'],
  ['KEEP_B', 'neutral'],
  ['MERGE', 'success'],
  ['DIFFERENT', 'info'],
  ['AUTO_CLOSED', 'neutral']
])

/** Match evidence strength (prototype `LV`). */
export const EVIDENCE_OPTIONS = mk<EvidenceLevel>('evidence', [
  ['strong', 'success'],
  ['medium', 'info'],
  ['differs', 'warning']
])

export const ISSUE_LEVEL_OPTIONS = mk<'error' | 'warning'>('issueLevel', [
  ['error', 'danger'],
  ['warning', 'warning']
])

export const IMPORT_TYPE_OPTIONS = mk<ImportBatchType>('importType', [
  ['FILE_CSV', 'neutral'],
  ['SEARCH_RESULTS', 'neutral'],
  ['DATA_CENTER', 'neutral']
])

export const CASE_TYPE_OPTIONS = mk<DuplicateCaseType>('caseType', [
  ['INCOMING', 'neutral'],
  ['CRM_PAIR', 'neutral']
])

export const CASE_TYPE_SHORT_OPTIONS = mk<DuplicateCaseType>('caseTypeShort', [
  ['INCOMING', 'outline'],
  ['CRM_PAIR', 'outline']
])

/** Duplicate case status (prototype `case.status`); OPEN / RESOLVED are the page filters. */
export const CASE_STATUS_OPTIONS = mk<DuplicateCaseStatus>('caseStatus', [
  ['OPEN', 'warning'],
  ['RESOLVED', 'success'],
  ['CLOSED', 'neutral']
])

/** Cleaning rules default (prototype `RULES_DEFAULT`); the page keeps the user's toggles. */
export const DEFAULT_RULES: NormalizeRules = { name: true, country: true, url: true, email: true, completeness: true }

/** Raw records that can still be cleaned / imported / rejected (prototype `EDITABLE`). */
export const EDITABLE_STATUSES: readonly ProcessingStatus[] = ['RAW', 'NORMALIZED', 'FAILED']

export function isEditableStatus(status: string): boolean {
  return (EDITABLE_STATUSES as readonly string[]).includes(status)
}

/** Source type → icon (prototype `SRC_IC`). */
export const SOURCE_ICONS: Record<string, Component> = {
  GOOGLE: Search,
  CUSTOMS: FileText,
  WEBSITE: Link,
  LINKEDIN: Users,
  B2B: Building2,
  EXHIBITION: CalendarDays,
  CSV_IMPORT: Upload,
  MANUAL: Pencil
}

/** Source types offered in the Data Center filters (prototype `SRC_OPTS`, MANUAL excluded). */
export const DC_SOURCE_TYPES: string[] = Object.keys(SOURCE_ICONS).filter((s) => s !== 'MANUAL')

export function sourceIcon(id: string): Component {
  return SOURCE_ICONS[id] ?? FileText
}

/** Fields a manual correction may override (prototype `openCorrect`). */
export const CORRECTABLE_FIELDS = [
  'companyName',
  'legalForm',
  'country',
  'website',
  'email',
  'phone',
  'industry',
  'companyType'
] as const

/** Failed rows of an import batch (the only rows an error report contains). */
export function failedRows(batch: ImportBatchDetail): ImportRowView[] {
  return batch.rows.filter((r) => r.outcome === 'FAILED')
}

/**
 * Download the failed rows of a batch (prototype `downloadErrors`): the row number, its original
 * columns, the raw record and the error. Returns the number of rows written.
 */
export function downloadBatchErrors(batch: ImportBatchDetail): number {
  const rows = failedRows(batch)
  if (!rows.length) return 0
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r.values ?? {})))]
  const columns: CsvColumn<Record<string, string>>[] = [
    { key: 'row', label: 'row' },
    ...keys.map((k) => ({ key: `v_${k}`, label: k })),
    { key: 'rawId', label: 'raw_id' },
    { key: 'message', label: 'error' }
  ]
  const flat = rows.map((r) => {
    const out: Record<string, string> = { row: String(r.row), rawId: r.rawId, message: r.message }
    for (const k of keys) out[`v_${k}`] = r.values?.[k] ?? ''
    return out
  })
  downloadCsv(`${batch.id}-errors.csv`, columns, flat)
  return rows.length
}
