/**
 * Sales formatting helpers (T16). Money is never summed across currencies — totals are shown
 * per currency; null value = "Not estimated", never 0 (PRD R-15/R-16, TBD-23).
 */
import { fmtNumber } from './format'

export function fmtMoneyValue(value: number | null | undefined, currency?: string | null, locale = 'en'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return locale === 'zh-CN' ? '未估价' : 'Not estimated'
  const n = value.toLocaleString('en-US', {
    minimumFractionDigits: value % 1 ? 2 : 0,
    maximumFractionDigits: 2
  })
  return currency ? `${n} ${currency}` : n
}

/** "1,000.00 EUR · 500 USD" — one entry per currency, in insertion order. Empty → "—". */
export function currencyList(map: Record<string, number> | null | undefined): string {
  if (!map) return '—'
  const entries = Object.entries(map)
  if (!entries.length) return '—'
  return entries.map(([c, v]) => fmtMoneyValue(v, c)).join(' · ')
}

/** Sum helper used by tests: asserts grouping by currency (never one combined number). */
export function sumByCurrency(
  rows: { value?: number | null; totalAmount?: number | null; currency?: string | null }[]
): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of rows) {
    if (r.value == null && r.totalAmount == null) continue
    const k = r.currency ?? 'USD'
    out[k] = Math.round(((out[k] ?? 0) + (r.value ?? r.totalAmount ?? 0)) * 100) / 100
  }
  return out
}

export const salesCount = (n: number | null | undefined): string => (n == null ? '—' : fmtNumber(n))
