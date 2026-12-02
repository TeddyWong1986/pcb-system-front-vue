/** Prop types of the shared components (kept out of <script setup> so they can be imported anywhere). */
import type { TagTone } from '@/utils/constants'

export interface StatusBarItem {
  value: string
  label: string
  /** null / undefined = unknown → "—". */
  count?: number | null
}

export interface TimelineItem {
  id?: string | number
  text: string
  at: string | number | Date
  meta?: string
  tone?: 'success' | 'warning' | 'danger' | 'info'
}

export interface FilterOption {
  value: string
  label: string
}

export interface FilterField {
  key: string
  label: string
  type?: 'text' | 'select'
  options?: FilterOption[]
  placeholder?: string
}

export type FilterValues = Record<string, string>

export interface TableColumn {
  key: string
  label: string
  sortable?: boolean
  width?: string
  align?: 'left' | 'center' | 'right'
  /** Keep the cell on one line. */
  nowrap?: boolean
}

export interface ExportColumn {
  key: string
  label: string
}

/** Date range: a preset ('7' | '30' | '90' | '365' | 'all') or 'custom' with ISO dates (YYYY-MM-DD). */
export interface DateRangeValue {
  preset: string
  from?: string
  to?: string
}

export interface ContactOption {
  /** Contact ids are strings ("CT-00001") since T10; number kept for older callers. */
  id: string | number
  name: string
  email: string | null
  /** Set when the contact cannot be emailed / selected (reason shown). */
  disabledReason?: string
}

export interface ImportContext {
  fileName: string
  headers: string[]
  rows: Record<string, string>[]
  /** "," ";" or "TAB". */
  delimiter: string
  source: string
  license: string
  /** Idempotency key of this import attempt. */
  key: string
}

export interface ImportPreview {
  canImport: boolean
  /** Shown above the preview slot. */
  message?: string
  tone?: TagTone
}
