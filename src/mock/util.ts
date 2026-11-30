/**
 * Shared helpers for mock handlers (ported from prototype mock.js `util`, `ok`, and the per-module
 * `fail(code, msg, details)` helpers). DEV mock mode only.
 */
import type { ApiResponse, PageResult } from '@/types'

export const DAY = 86_400_000

/** Error a handler throws; the adapter turns it into an HTTP error response with an error envelope. */
export class MockError extends Error {
  readonly status: number
  readonly details?: unknown

  constructor(status: number, message: string, details?: unknown) {
    super(message)
    this.name = 'MockError'
    this.status = status
    this.details = details
  }
}

/** Prototype `ok(data)`. */
export function ok<T>(data: T, message = 'success'): ApiResponse<T> {
  return { code: 200, message, data, timestamp: new Date().toISOString() }
}

/** Prototype `fail(code, msg, details)` — returns the error so callers write `throw fail(...)`. */
export function fail(status: number, message: string, details?: unknown): MockError {
  return new MockError(status, message, details)
}

/** Start of the local calendar day (prototype `sod`). */
export function sod(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** % change rounded to 0.1; null when the base is 0 — never fabricate a percentage (prototype `pct`). */
export function pct(cur: number, base: number): number | null {
  return base ? Math.round(((cur - base) / base) * 1000) / 10 : null
}

export function pad(n: number, width: number): string {
  return String(n).padStart(width, '0')
}

/** Trim a free-text value; non-strings become ''. */
export function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function toInt(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
  return Number.isFinite(n) ? Math.trunc(n) : fallback
}

/** Server-side style pagination `{ records, total, page, size }`. */
export function paginate<T>(rows: readonly T[], pageValue: unknown, sizeValue: unknown, defaultSize = 10): PageResult<T> {
  const page = Math.max(1, toInt(pageValue, 1))
  const size = Math.max(1, toInt(sizeValue, defaultSize))
  return { records: rows.slice((page - 1) * size, page * size), total: rows.length, page, size }
}

export interface Rng {
  /** Uniform [0, 1). */
  next(): number
  pick<T>(items: readonly T[]): T
  /** Weighted pick (prototype `wpick`). */
  wpick<T>(items: readonly T[], weights: readonly number[]): T
}

/**
 * Deterministic Park–Miller generator, identical to prototype mock.js
 * (`seed = seed * 16807 % 2147483647; return (seed - 1) / 2147483646`). Not for security use.
 */
export function createRng(seed: number): Rng {
  let s = seed
  const next = (): number => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
  return {
    next,
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)],
    wpick: <T>(items: readonly T[], weights: readonly number[]): T => {
      const total = weights.reduce((a, b) => a + b, 0)
      let r = next() * total
      for (let i = 0; i < items.length; i++) {
        r -= weights[i]
        if (r < 0) return items[i]
      }
      return items[items.length - 1]
    }
  }
}
