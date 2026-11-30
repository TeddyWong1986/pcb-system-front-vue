/**
 * Client-side CSV export (Excel-compatible, UTF-8 BOM). Real backend export endpoints replace this later
 * (GET /companies/export is a candidate endpoint, TBD-24).
 *
 * Rules (VUE-IMPLEMENTATION-TASKS §1.4, prototype components.js `UI.downloadCsv`):
 * - UTF-8 BOM at the start of the file.
 * - Every cell is wrapped in double quotes; embedded quotes are doubled.
 * - Formula-injection guard: a cell starting with = + - @ TAB CR gets a leading apostrophe.
 */

export interface CsvColumn<T> {
  key: string
  label: string
  value?: (row: T) => string | number | boolean | null | undefined
}

export const CSV_BOM = '\uFEFF'

const FORMULA_START = /^[=+\-@\t\r]/

/** Neutralise spreadsheet formulas: prefix `'` when the text starts with = + - @ TAB or CR. */
export function guardFormula(text: string): string {
  return FORMULA_START.test(text) ? `'${text}` : text
}

/** Serialise one cell: null/undefined → empty, formula guard, always quoted. */
export function csvCell(value: unknown): string {
  let s: string
  if (value === null || value === undefined) s = ''
  else if (value instanceof Date) s = value.toISOString()
  else if (typeof value === 'object') s = JSON.stringify(value)
  else s = String(value)
  return `"${guardFormula(s).replace(/"/g, '""')}"`
}

function readCell<T>(row: T, column: CsvColumn<T>): unknown {
  if (column.value) return column.value(row)
  if (row !== null && typeof row === 'object') return (row as Record<string, unknown>)[column.key]
  return undefined
}

/** Build CSV text (without BOM). Lines are separated by CRLF for Excel. */
export function toCsv<T>(columns: CsvColumn<T>[], rows: T[]): string {
  const header = columns.map((c) => csvCell(c.label)).join(',')
  const lines = rows.map((row) => columns.map((c) => csvCell(readCell(row, c))).join(','))
  return [header, ...lines].join('\r\n')
}

/** Build the full file content (BOM + CSV). */
export function buildCsvFile<T>(columns: CsvColumn<T>[], rows: T[]): string {
  return CSV_BOM + toCsv(columns, rows)
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function downloadCsv<T>(filename: string, columns: CsvColumn<T>[], rows: T[]): void {
  const blob = new Blob([buildCsvFile(columns, rows)], { type: 'text/csv;charset=utf-8;' })
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`)
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([CSV_BOM + content], { type: mime })
  triggerDownload(blob, filename)
}
