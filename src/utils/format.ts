import dayjs from 'dayjs'

/** Placeholder for unknown values — never fabricate a number (VUE-IMPLEMENTATION-TASKS §1.4). */
export const DASH = '—'

export function fmtDateTime(value?: string | number | Date | null): string {
  if (value === null || value === undefined || value === '') return DASH
  const d = dayjs(value)
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm') : DASH
}

export function fmtDate(value?: string | number | Date | null): string {
  if (value === null || value === undefined || value === '') return DASH
  const d = dayjs(value)
  return d.isValid() ? d.format('YYYY-MM-DD') : DASH
}

export function fmtTimeOnly(value?: string | number | Date | null): string {
  if (value === null || value === undefined || value === '') return DASH
  const d = dayjs(value)
  return d.isValid() ? d.format('HH:mm') : DASH
}

/** "Monday, November 30, 2026" / "2026年11月30日星期一" — dates follow the UI language. */
export function fmtLongDate(value: string | number | Date, locale: string): string {
  const d = dayjs(value)
  if (!d.isValid()) return DASH
  return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-CN' : 'en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }).format(d.toDate())
}

export function fmtNumber(value?: number | null): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return DASH
  return value.toLocaleString('en-US')
}

/** Format an already-computed percentage value (e.g. 12.5 → "12.5%"). Unknown → "—". */
export function fmtPercent(value?: number | null, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return DASH
  return `${value.toFixed(digits)}%`
}

/**
 * Ratio as a percentage (prototype components.js `UI.fmtRate`).
 * Denominator 0 / null / unknown → "—", never a fabricated 0%.
 */
export function fmtRate(num?: number | null, den?: number | null, digits = 1): string {
  if (den === null || den === undefined || den === 0 || !Number.isFinite(den)) return DASH
  if (num === null || num === undefined || !Number.isFinite(num)) return DASH
  return `${((num / den) * 100).toFixed(digits)}%`
}

/**
 * Money as "1,234.00 EUR" — the ISO code is printed as-is, no symbol and no conversion.
 * null / undefined → "Not estimated" (prototype pages-sales.js `money`), never 0.
 * Pass a translated label from the caller for zh-CN.
 */
export function fmtMoney(
  amount?: number | null,
  currency?: string | null,
  notEstimatedLabel = 'Not estimated'
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return notEstimatedLabel
  const n = amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return currency ? `${n} ${currency.toUpperCase()}` : n
}

export function fmtDuration(startedAt?: string | null, finishedAt?: string | null): string {
  if (!startedAt) return DASH
  const end = finishedAt ? dayjs(finishedAt) : dayjs()
  const ms = end.diff(dayjs(startedAt))
  if (!Number.isFinite(ms) || ms < 0) return DASH
  const totalSec = Math.floor(ms / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

export function truncate(text?: string | null, max = 60): string {
  if (!text) return ''
  return text.length > max ? `${text.slice(0, max)}…` : text
}

/** "+4.2%" / "-3%"; null / undefined → "" (StatCard renders "— vs prev. period" for null). */
export function deltaText(delta?: number | null): string {
  if (delta === null || delta === undefined) return ''
  const sign = delta > 0 ? '+' : ''
  return `${sign}${delta}%`
}

/** Deterministic pseudo-random helper for demo data (NOT cryptographically safe, demo only). */
export function seededRandom(seed: number): () => number {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}
