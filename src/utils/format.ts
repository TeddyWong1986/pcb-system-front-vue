import dayjs from 'dayjs'

export function fmtDateTime(value?: string | Date | null): string {
  if (!value) return '—'
  return dayjs(value).format('YYYY-MM-DD HH:mm')
}

export function fmtDate(value?: string | Date | null): string {
  if (!value) return '—'
  return dayjs(value).format('YYYY-MM-DD')
}

export function fmtTimeOnly(value?: string | Date | null): string {
  if (!value) return '—'
  return dayjs(value).format('HH:mm')
}

export function fmtNumber(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return value.toLocaleString('en-US')
}

export function fmtPercent(value?: number | null, digits = 1): string {
  if (value === null || value === undefined) return '—'
  return `${value.toFixed(digits)}%`
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  CNY: '¥',
  JPY: '¥',
  CAD: 'C$',
  AUD: 'A$'
}

export function currencySymbol(currency?: string | null): string {
  if (!currency) return ''
  return CURRENCY_SYMBOLS[currency.toUpperCase()] ?? `${currency} `
}

export function fmtMoney(amount?: number | null, currency?: string | null): string {
  if (amount === null || amount === undefined) return 'Unknown'
  const sym = currencySymbol(currency)
  return `${sym}${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function fmtDuration(startedAt?: string | null, finishedAt?: string | null): string {
  if (!startedAt) return '—'
  const end = finishedAt ? dayjs(finishedAt) : dayjs()
  const ms = end.diff(dayjs(startedAt))
  if (ms < 0) return '—'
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
