/**
 * CSV import helpers (VUE-IMPLEMENTATION-TASKS T05; prototype components.js `UI.parseCsv` + the
 * client-side pre-check of `UI.importDialog`). Export lives in ./export.ts.
 *
 * - RFC 4180-ish parser: quoted fields (embedded quotes, delimiters and line breaks), CRLF / LF,
 *   leading UTF-8 BOM removed, blank lines skipped.
 * - Delimiter detected from the header line: `;` / TAB / `,` (Excel in DE / FR saves `;`).
 * - Header names normalised to snake_case (`Company Name` → `company_name`), then mapped through
 *   column aliases (`company` → `company_name`).
 * - Non-UTF-8 detection: a decoded file containing U+FFFD (the replacement character) was not UTF-8.
 */
import { buildCsvFile, type CsvColumn } from './export'

export type CsvDelimiter = ',' | ';' | '\t'

export interface ParsedCsv {
  headers: string[]
  delimiter: CsvDelimiter
  rows: Record<string, string>[]
}

/** Prototype header normalisation: trim, lower-case, spaces / dashes → underscore. */
export function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[\s-]+/g, '_')
}

export function detectDelimiter(firstLine: string): CsvDelimiter {
  const count = (c: string): number => firstLine.split(c).length
  if (count(';') > count(',') && count(';') >= count('\t')) return ';'
  if (count('\t') > count(',')) return '\t'
  return ','
}

export function parseCsv(input: string): ParsedCsv {
  const text = String(input ?? '').replace(/^\uFEFF/, '')
  const delimiter = detectDelimiter(text.split(/\r?\n/, 1)[0] ?? '')
  const records: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  const endRow = (): void => {
    row.push(field)
    field = ''
    if (row.some((v) => v.trim() !== '')) records.push(row)
    row = []
  }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += ch
      continue
    }
    if (ch === '"' && field === '') {
      quoted = true
      continue
    }
    if (ch === delimiter) {
      row.push(field)
      field = ''
      continue
    }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      endRow()
      continue
    }
    field += ch
  }
  endRow()

  const headers = (records.shift() ?? []).map(normalizeHeader)
  const rows = records.map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])))
  return { headers, delimiter, rows }
}

/** Rename columns through aliases (`{ alias: column }`, both sides normalised). */
export function applyAliases(parsed: ParsedCsv, aliases: Record<string, string>): ParsedCsv {
  const map = new Map(Object.entries(aliases).map(([a, c]) => [normalizeHeader(a), normalizeHeader(c)]))
  const rename = (h: string): string => map.get(h) ?? h
  return {
    delimiter: parsed.delimiter,
    headers: parsed.headers.map(rename),
    rows: parsed.rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [rename(k), v])))
  }
}

/** True when the decoded text contains U+FFFD, i.e. the bytes were not valid UTF-8. */
export function looksLikeNonUtf8(text: string): boolean {
  return text.includes('\uFFFD')
}

/** Prototype heuristic for formula-like cells (= @ or + / - followed by a non-digit). */
export function isFormulaLike(value: string): boolean {
  return /^[=@]|^[+-][^\d\s]/.test(value.trim())
}

export interface CsvPrecheckOptions {
  requiredColumns: string[]
  headerAliases?: Record<string, string>
  maxRows: number
}

export type CsvPrecheckError =
  | { code: 'notUtf8' }
  | { code: 'missingColumns'; missing: string[]; found: string[] }
  | { code: 'noRows' }
  | { code: 'tooManyRows'; rows: number; limit: number }

export interface CsvPrecheckOk {
  code: 'ok'
  parsed: ParsedCsv
  /** Delimiter label for display ("," ";" "TAB"). */
  delimiterLabel: string
  formulaRows: number
}

export type CsvPrecheckResult = CsvPrecheckOk | CsvPrecheckError

/** Client-side pre-check of an import file (prototype `precheck`). Nothing is imported here. */
export function precheckCsv(text: string, options: CsvPrecheckOptions): CsvPrecheckResult {
  if (looksLikeNonUtf8(text)) return { code: 'notUtf8' }
  const parsed = applyAliases(parseCsv(text), options.headerAliases ?? {})
  const required = options.requiredColumns.map(normalizeHeader)
  const missing = required.filter((c) => !parsed.headers.includes(c))
  if (missing.length) return { code: 'missingColumns', missing, found: parsed.headers }
  if (!parsed.rows.length) return { code: 'noRows' }
  if (parsed.rows.length > options.maxRows) return { code: 'tooManyRows', rows: parsed.rows.length, limit: options.maxRows }
  const formulaRows = parsed.rows.filter((r) => Object.values(r).some(isFormulaLike)).length
  return { code: 'ok', parsed, delimiterLabel: parsed.delimiter === '\t' ? 'TAB' : parsed.delimiter, formulaRows }
}

/** Import template file content (BOM + header + example rows), downloaded from the dialog. */
export function buildTemplateCsv(columns: string[], rows: Record<string, string>[] = []): string {
  const cols: CsvColumn<Record<string, string>>[] = columns.map((k) => ({ key: k, label: k }))
  return buildCsvFile(cols, rows)
}
