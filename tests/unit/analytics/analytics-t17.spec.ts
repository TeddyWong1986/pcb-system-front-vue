/**
 * T17: Unit tests for the analytics mock handlers (prototype mock-sales.js `/analytics/*`).
 *
 * Covers the task's three completion criteria plus the business rules that must never regress:
 * - source rows add up to the cohort size (primary-source attribution, TBD-17);
 * - an empty period yields null rates ("—"), never a fabricated 0%;
 * - the numbers equal an independent recomputation over the same seed (prototype formulas);
 * - "stage reached" is the highest of lead status, real email events and opportunity stage.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { MockRouter } from '@/mock/adapter'
import { registerAnalyticsHandlers } from '@/mock/handlers/analytics'
import { createMockDb } from '@/mock/db'
import { seedAll } from '@/mock/seed'
import { DAY, MockError } from '@/mock/util'
import type { MockRequest } from '@/mock/adapter'
import type {
  AnalyticsConversion,
  AnalyticsEmailPerformance,
  AnalyticsSourcePerformance
} from '@/types'

const NOW = new Date('2026-11-26T10:00:00Z').getTime()
const storage = new Map<string, string>()

function makeRouter(): MockRouter {
  const router = new MockRouter()
  registerAnalyticsHandlers(router)
  return router
}

function call<T>(router: MockRouter, path: string, query: Record<string, unknown> = {}): { code: number; data: T } {
  const match = router.match('GET', path)
  if (!match) throw new Error(`No handler for GET ${path}`)
  const req: MockRequest = { method: 'GET', path, query, body: undefined, params: match.params, headers: {} }
  return match.handler(req) as { code: number; data: T }
}

describe('Analytics mock handlers (T17)', () => {
  let router: MockRouter

  beforeEach(() => {
    storage.clear()
    // The handlers read the shared singleton, which is created on first use from the seed.
    createMockDb({
      storage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => storage.set(k, v),
        removeItem: (k: string) => storage.delete(k)
      } as unknown as Storage,
      seed: (now) => seedAll(now),
      now: () => NOW,
      eventTarget: null
    })
    router = makeRouter()
  })

  // --- /analytics/source-performance ---

  it('V-T17-001: source rows add up to the cohort size (one company, one source)', () => {
    const res = call<AnalyticsSourcePerformance>(router, '/analytics/source-performance', { days: '90' })
    expect(res.code).toBe(200)
    const sumLeads = res.data.rows.reduce((a, r) => a + r.leads, 0)
    expect(sumLeads).toBe(res.data.total)
    expect(res.data.attribution).toContain('Primary source only')
  })

  it('V-T17-002: a source without leads shows "—" (null), not 0%', () => {
    const res = call<AnalyticsSourcePerformance>(router, '/analytics/source-performance', { days: '90' })
    for (const row of res.data.rows) {
      if (row.leads === 0) expect(row.conversionRate).toBeNull()
      else expect(row.conversionRate).toBeGreaterThanOrEqual(0)
    }
  })

  it('V-T17-003: an empty period returns no leads and no rate at all', () => {
    const res = call<AnalyticsSourcePerformance>(router, '/analytics/source-performance', {
      from: '2000-01-01',
      to: '2000-01-31'
    })
    expect(res.data.total).toBe(0)
    expect(res.data.rows.every((r) => r.leads === 0 && r.conversionRate === null)).toBe(true)
  })

  it('V-T17-004: country / source / grade filters narrow the cohort consistently', () => {
    const all = call<AnalyticsSourcePerformance>(router, '/analytics/source-performance', { days: '365' })
    const de = call<AnalyticsSourcePerformance>(router, '/analytics/source-performance', {
      days: '365',
      country: 'DE'
    })
    expect(de.data.total).toBeLessThanOrEqual(all.data.total)
    expect(de.data.rows.reduce((a, r) => a + r.leads, 0)).toBe(de.data.total)

    const google = call<AnalyticsSourcePerformance>(router, '/analytics/source-performance', {
      days: '365',
      source: 'GOOGLE'
    })
    const googleRow = google.data.rows.find((r) => r.source === 'GOOGLE')
    expect(googleRow?.leads).toBe(google.data.total)
    // Other sources drop to zero leads but keep their row (prototype always shows the spec sources).
    expect(google.data.rows.filter((r) => r.source !== 'GOOGLE').every((r) => r.leads === 0)).toBe(true)
  })

  it('V-T17-005: capability comes from the data sources, null for user imports', () => {
    const res = call<AnalyticsSourcePerformance>(router, '/analytics/source-performance', { days: '90' })
    const bySource = new Map(res.data.rows.map((r) => [r.source, r]))
    expect(bySource.get('GOOGLE')?.capability).toBe('CONNECTED')
    expect(bySource.get('LINKEDIN')?.capability).toBe('BLOCKED')
    expect(bySource.get('CSV_IMPORT')?.capability).toBeNull()
    // MANUAL only gets a row when a company was created by hand; when present it is a user import.
    const manual = bySource.get('MANUAL')
    if (manual) expect(manual.capability).toBeNull()
  })

  it('V-T17-006: numbers match an independent recomputation over the same seed', async () => {
    const { getMockDb } = await import('@/mock/db')
    const db = getMockDb()
    // An explicit custom range keeps both sides on the same clock (the handler's period is
    // inclusive of the end day, exclusive upper bound — prototype `scope`).
    const from = new Date('2026-08-29T00:00:00').getTime()
    const to = new Date('2026-11-26T00:00:00').getTime() + DAY
    const companies = db.data.companies.filter((c) => {
      const t = Date.parse(c.createdAt)
      return t >= from && t < to
    })
    const google = companies.filter((c) => c.source === 'GOOGLE')
    const res = call<AnalyticsSourcePerformance>(router, '/analytics/source-performance', {
      from: '2026-08-29',
      to: '2026-11-26'
    })
    const row = res.data.rows.find((r) => r.source === 'GOOGLE')!

    const won = google.filter(
      (c) =>
        c.leadStatus === 'WON' ||
        db.data.sales.opps.some((o) => o.companyId === c.id && o.stage === 'WON')
    ).length
    expect(row.leads).toBe(google.length)
    expect(row.won).toBe(won)
    expect(row.conversionRate).toBe(google.length ? Math.round((won / google.length) * 1000) / 10 : null)
  })

  it('V-T17-007: an inverted custom range is rejected with 400', () => {
    expect(() =>
      call(router, '/analytics/source-performance', { from: '2026-05-10', to: '2026-05-01' })
    ).toThrow(MockError)
    try {
      call(router, '/analytics/source-performance', { from: '2026-05-10', to: '2026-05-01' })
    } catch (e) {
      expect((e as MockError).status).toBe(400)
      expect((e as MockError).message).toBe('Start date must be before end date')
    }
  })

  it('V-T17-008: days outside 1–3650 is rejected with 400', () => {
    try {
      call(router, '/analytics/source-performance', { days: '0' })
      throw new Error('should have thrown')
    } catch (e) {
      expect(e).toBeInstanceOf(MockError)
      expect((e as MockError).status).toBe(400)
    }
  })

  // --- /analytics/email-performance ---

  it('V-T17-009: reply rate is null when nothing was accepted in the period', () => {
    const res = call<AnalyticsEmailPerformance>(router, '/analytics/email-performance', {
      from: '2000-01-01',
      to: '2000-01-31'
    })
    expect(res.data.sent).toBe(0)
    expect(res.data.accepted).toBe(0)
    expect(res.data.replyRate).toBeNull()
  })

  it('V-T17-010: delivery / open / click stay N/A and the note explains why', () => {
    const res = call<AnalyticsEmailPerformance>(router, '/analytics/email-performance', { days: '90' })
    expect(res.data.delivered).toBeNull()
    expect(res.data.opened).toBeNull()
    expect(res.data.clicked).toBeNull()
    expect(res.data.tracking).toEqual(
      expect.objectContaining({ delivery: false, open: false, click: false })
    )
    expect(res.data.tracking.note).toContain('No reliable delivery')
  })

  it('V-T17-011: counts, trend buckets and per-template rows are internally consistent', () => {
    const res = call<AnalyticsEmailPerformance>(router, '/analytics/email-performance', { days: '90' })
    const d = res.data
    expect(d.accepted + d.failed).toBeLessThanOrEqual(d.sent)
    expect(d.trend.reduce((a, b) => a + b.sent, 0)).toBe(d.sent)
    expect(d.trend.reduce((a, b) => a + b.accepted, 0)).toBe(d.accepted)
    expect(['day', 'week', 'month']).toContain(d.step)
    // Template rows only list templates that actually sent, and reply rate never divides by zero.
    for (const t of d.byTemplate) {
      expect(t.sent).toBeGreaterThan(0)
      if (t.accepted === 0) expect(t.replyRate).toBeNull()
    }
    // Account rows: only the default account has outbound traffic; the other stays at 0 with "—".
    const idle = d.byAccount.filter((a) => a.accepted === 0)
    for (const a of idle) expect(a.replyRate).toBeNull()
  })

  it('V-T17-012: filtering by account keeps its own numbers and never fabricates others', () => {
    const all = call<AnalyticsEmailPerformance>(router, '/analytics/email-performance', { days: '90' })
    const first = all.data.byAccount[0]
    const one = call<AnalyticsEmailPerformance>(router, '/analytics/email-performance', {
      days: '90',
      accountId: String(first.id)
    })
    expect(one.data.sent).toBe(first.sent)
    expect(one.data.accepted).toBe(first.accepted)
  })

  // --- /analytics/conversion ---

  it('V-T17-013: funnel stages are monotonic and the first stage equals the cohort', () => {
    const src = call<AnalyticsSourcePerformance>(router, '/analytics/source-performance', { days: '90' })
    const res = call<AnalyticsConversion>(router, '/analytics/conversion', { days: '90' })
    expect(res.data.stages).toHaveLength(8)
    expect(res.data.stages[0].count).toBe(src.data.total)
    for (let i = 1; i < res.data.stages.length; i++) {
      expect(res.data.stages[i].count).toBeLessThanOrEqual(res.data.stages[i - 1].count)
    }
    expect(res.data.stages[0].fromPrev).toBeNull()
    expect(res.data.stages[0].fromTop).toBeNull()
  })

  it('V-T17-014: step rates are null when the previous stage is empty', () => {
    const res = call<AnalyticsConversion>(router, '/analytics/conversion', {
      from: '2000-01-01',
      to: '2000-01-31'
    })
    expect(res.data.stages[0].count).toBe(0)
    for (const s of res.data.stages) {
      expect(s.fromTop).toBeNull()
      if (s.fromPrev !== null) expect(s.fromPrev).toBe(0)
    }
  })

  it('V-T17-015: off-funnel counts and grade buckets cover every company once', () => {
    const src = call<AnalyticsSourcePerformance>(router, '/analytics/source-performance', { days: '90' })
    const res = call<AnalyticsConversion>(router, '/analytics/conversion', { days: '90' })
    expect(res.data.off.map((o) => o.status)).toEqual(['LOST', 'NURTURE', 'DO_NOT_CONTACT'])
    expect(res.data.byGrade.map((g) => g.grade)).toEqual(['A', 'B', 'C', 'D', 'Unknown'])
    const gradeLeads = res.data.byGrade.reduce((a, g) => a + g.leads, 0)
    expect(gradeLeads).toBe(src.data.total)
    // Won can never exceed the lead count of its bucket.
    for (const g of res.data.byGrade) expect(g.won).toBeLessThanOrEqual(g.leads)
  })

  it('V-T17-016: stage reached uses real email events and opportunity stage, not lead status alone', () => {
    const res = call<AnalyticsConversion>(router, '/analytics/conversion', { days: '365' })
    const contacted = res.data.stages[1].count
    const replied = res.data.stages[2].count
    const won = res.data.stages[7].count
    expect(contacted).toBeGreaterThan(0)
    expect(replied).toBeGreaterThan(0)
    expect(won).toBeGreaterThan(0)
    expect(res.data.mapping).toContain('highest of lead status')
  })
})
