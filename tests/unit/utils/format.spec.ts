import { describe, it, expect } from 'vitest'
import { DASH, fmtDate, fmtMoney, fmtNumber, fmtPercent, fmtRate } from '@/utils/format'

describe('utils/format (T01)', () => {
  it('fmtRate returns — when the denominator is 0 / null / undefined', () => {
    expect(fmtRate(0, 0)).toBe(DASH)
    expect(fmtRate(5, 0)).toBe(DASH)
    expect(fmtRate(5, null)).toBe(DASH)
    expect(fmtRate(5, undefined)).toBe(DASH)
    expect(fmtRate(null, 10)).toBe(DASH)
    expect(DASH).toBe('—')
  })

  it('fmtRate formats a real ratio with one decimal', () => {
    expect(fmtRate(1, 3)).toBe('33.3%')
    expect(fmtRate(0, 10)).toBe('0.0%')
    expect(fmtRate(3, 12, 0)).toBe('25%')
  })

  it('fmtMoney never invents a value and never converts currency', () => {
    expect(fmtMoney(null, 'EUR')).toBe('Not estimated')
    expect(fmtMoney(undefined, 'USD')).toBe('Not estimated')
    expect(fmtMoney(null, 'EUR', '未估算')).toBe('未估算')
    expect(fmtMoney(1234, 'EUR')).toBe('1,234.00 EUR')
    expect(fmtMoney(1234.5, 'usd')).toBe('1,234.50 USD')
    expect(fmtMoney(0, 'JPY')).toBe('0.00 JPY')
    expect(fmtMoney(1234.5, 'GBP')).not.toMatch(/[£$€¥]/)
  })

  it('unknown numbers and dates render as —', () => {
    expect(fmtNumber(null)).toBe(DASH)
    expect(fmtNumber(Number.NaN)).toBe(DASH)
    expect(fmtNumber(12345)).toBe('12,345')
    expect(fmtPercent(undefined)).toBe(DASH)
    expect(fmtDate(null)).toBe(DASH)
    expect(fmtDate('not a date')).toBe(DASH)
    expect(fmtDate('2026-11-25T10:00:00')).toBe('2026-11-25')
  })
})
