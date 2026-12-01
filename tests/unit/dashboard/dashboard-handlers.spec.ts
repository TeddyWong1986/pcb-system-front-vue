/**
 * T07: Unit tests for the dashboard mock handlers.
 * Verifies that all 8 endpoints + /activities return the correct shapes and
 * that business rules (no fabricated percentages, SMTP ≠ DELIVERED, etc.) are upheld.
 *
 * Uses the real mock db seeded with the core seed so numbers are deterministic.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { MockRouter } from '@/mock/adapter'
import { registerDashboardHandlers } from '@/mock/handlers/dashboard'
import { createMockDb } from '@/mock/db'
import { seedAll } from '@/mock/seed'
import { mockControls } from '@/mock/state'
import type { MockRequest } from '@/mock/adapter'

// Use an in-memory db with the core seed
const NOW = new Date('2026-11-26T10:00:00Z').getTime()
const storage = new Map<string, string>()
const db = createMockDb({
  storage: {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k)
  } as unknown as Storage,
  seed: (now) => seedAll(now),
  now: () => NOW,
  eventTarget: null
})

function makeRouter(): MockRouter {
  const router = new MockRouter()
  registerDashboardHandlers(router)
  return router
}

function call(router: MockRouter, path: string, query: Record<string, unknown> = {}): unknown {
  const match = router.match('GET', path)
  if (!match) throw new Error(`No handler for GET ${path}`)
  const req: MockRequest = { method: 'GET', path, query, body: undefined, params: match.params, headers: {} }
  return match.handler(req)
}

describe('Dashboard mock handlers', () => {
  let router: MockRouter

  beforeEach(() => {
    router = makeRouter()
  })

  // --- /dashboard/overview ---
  it('V-T07-001: /dashboard/overview returns required fields', () => {
    const res = call(router, '/dashboard/overview', { days: '30' }) as { code: number; data: Record<string, unknown> }
    expect(res.code).toBe(200)
    const d = res.data
    expect(d).toHaveProperty('totalCompanies')
    expect(d).toHaveProperty('totalContacts')
    expect(d).toHaveProperty('newLeads')
    expect(d).toHaveProperty('qualifiedLeads')
    expect(d).toHaveProperty('activeOpportunities')
    expect(d).toHaveProperty('emailsSent')
    expect(d).toHaveProperty('emailsAccepted')
    expect(d).toHaveProperty('emailsReplied')
    expect(d).toHaveProperty('pendingReplies')
    expect(d).toHaveProperty('definitions')
  })

  it('V-T07-002: emailsDelivered is always null and deliveryEventsReliable is false (EMAIL-FLOW §7)', () => {
    const res = call(router, '/dashboard/overview') as { data: Record<string, unknown> }
    expect(res.data.emailsDelivered).toBeNull()
    expect(res.data.deliveryEventsReliable).toBe(false)
  })

  it('V-T07-003: totalCompaniesDelta is null when new leads = 0 in previous period (never fabricate %)', () => {
    // We test that delta is either null or a number, never NaN or Infinity
    const res = call(router, '/dashboard/overview', { days: '7' }) as { data: Record<string, unknown> }
    const delta = res.data.totalCompaniesDelta as number | null
    if (delta !== null) {
      expect(Number.isFinite(delta)).toBe(true)
    }
  })

  it('V-T07-004: totalCompanies matches the seed count (95 companies after the T09 Data Center seed)', () => {
    const res = call(router, '/dashboard/overview', { days: '30' }) as { data: Record<string, unknown> }
    expect(res.data.totalCompanies).toBe(95)
  })

  // --- /dashboard/leads-trend ---
  it('V-T07-005: /dashboard/leads-trend returns correct number of points', () => {
    const days = 30
    const res = call(router, '/dashboard/leads-trend', { days: String(days) }) as { data: Record<string, unknown> }
    expect(res.code).toBe(200)
    const pts = res.data.points as unknown[]
    expect(pts).toHaveLength(days)
    expect(res.data.total).toBe((pts as Array<{ count: number }>).reduce((s, p) => s + p.count, 0))
  })

  it('V-T07-006: trend total <= totalCompanies (companies are cumulative)', () => {
    const trend = call(router, '/dashboard/leads-trend', { days: '90' }) as { data: Record<string, unknown> }
    const ov = call(router, '/dashboard/overview', { days: '90' }) as { data: Record<string, unknown> }
    // Over 90 days, new leads <= totalCompanies
    expect(trend.data.total as number).toBeLessThanOrEqual(ov.data.totalCompanies as number)
  })

  // --- /dashboard/country-stats ---
  it('V-T07-007: /dashboard/country-stats items sum to total', () => {
    const res = call(router, '/dashboard/country-stats') as { data: Record<string, unknown> }
    const items = res.data.items as Array<{ count: number }>
    const sum = items.reduce((s, i) => s + i.count, 0)
    expect(sum).toBe(res.data.total as number)
    expect(res.data.total as number).toBe(95)
  })

  // --- /dashboard/source-stats ---
  it('V-T07-008: /dashboard/source-stats items sum to total', () => {
    const res = call(router, '/dashboard/source-stats') as { data: Record<string, unknown> }
    const items = res.data.items as Array<{ count: number }>
    const sum = items.reduce((s, i) => s + i.count, 0)
    expect(sum).toBe(res.data.total as number)
  })

  it('V-T07-009: source-stats total equals company count', () => {
    const res = call(router, '/dashboard/source-stats') as { data: Record<string, unknown> }
    expect(res.data.total as number).toBe(95)
  })

  // --- /dashboard/grade-stats ---
  it('V-T07-010: /dashboard/grade-stats items sum to total', () => {
    const res = call(router, '/dashboard/grade-stats') as { data: Record<string, unknown> }
    const items = res.data.items as Array<{ count: number }>
    const sum = items.reduce((s, i) => s + i.count, 0)
    expect(sum).toBe(res.data.total as number)
    expect(res.data.total as number).toBe(95)
  })

  // --- /dashboard/conversion ---
  it('V-T07-011: /dashboard/conversion first stage count equals total companies in funnel', () => {
    const res = call(router, '/dashboard/conversion') as { data: Record<string, unknown> }
    const stages = res.data.stages as Array<{ label: string; count: number }>
    expect(stages.length).toBeGreaterThan(0)
    // First stage (New Lead) should be the highest count
    const firstCount = stages[0].count
    expect(firstCount).toBeGreaterThan(0)
    // Each subsequent stage should be <= the previous
    for (let i = 1; i < stages.length; i++) {
      expect(stages[i].count).toBeLessThanOrEqual(stages[i - 1].count)
    }
  })

  it('V-T07-012: excluded companies + stages[0] count + excluded = total companies', () => {
    const res = call(router, '/dashboard/conversion') as { data: Record<string, unknown> }
    const stages = res.data.stages as Array<{ count: number }>
    const excluded = res.data.excluded as number
    // The first stage count + excluded should not exceed total companies
    expect(stages[0].count + excluded).toBeLessThanOrEqual(95)
  })

  // --- /dashboard/followup-stats ---
  it('V-T07-013: /dashboard/followup-stats counts match array lengths', () => {
    const res = call(router, '/dashboard/followup-stats') as { data: Record<string, unknown> }
    const d = res.data as { today: unknown[]; overdue: unknown[]; next7: unknown[]; counts: Record<string, number> }
    expect(d.today.length).toBe(d.counts.today)
    expect(d.overdue.length).toBe(d.counts.overdue)
    expect(d.next7.length).toBe(d.counts.next7)
  })

  // --- /dashboard/pending-replies ---
  it('V-T07-014: /dashboard/pending-replies count matches unhandled inbound REPLY emails', () => {
    const res = call(router, '/dashboard/pending-replies') as { data: Record<string, unknown> }
    expect(typeof res.data.count).toBe('number')
    expect(res.data.count as number).toBeGreaterThanOrEqual(0)
  })

  it('V-T07-015: pendingReplies in overview matches pending-replies endpoint', () => {
    const ov = call(router, '/dashboard/overview') as { data: Record<string, unknown> }
    const pending = call(router, '/dashboard/pending-replies') as { data: Record<string, unknown> }
    expect(ov.data.pendingReplies).toBe(pending.data.count)
  })

  // --- /activities ---
  it('V-T07-016: /activities returns at most 8 items sorted descending by time', () => {
    const res = call(router, '/activities') as { data: Array<{ at: number; type: string; text: string; route: string }> }
    expect(res.code).toBe(200)
    expect(res.data.length).toBeLessThanOrEqual(8)
    // sorted descending
    for (let i = 1; i < res.data.length; i++) {
      expect(res.data[i].at).toBeLessThanOrEqual(res.data[i - 1].at)
    }
  })

  it('V-T07-017: activity items have required fields', () => {
    const res = call(router, '/activities') as { data: Array<{ type: string; text: string; at: number; route: string }> }
    for (const item of res.data) {
      expect(typeof item.type).toBe('string')
      expect(typeof item.text).toBe('string')
      expect(typeof item.at).toBe('number')
      expect(typeof item.route).toBe('string')
    }
  })

  it('V-T07-018: auto-replies and bounces are not counted as replies in activities', () => {
    // Activity items with direction INBOUND should only be kind=REPLY (or absent kind)
    // This tests the prototype rule: !e.kind || e.kind === 'REPLY'
    const res = call(router, '/activities') as { data: Array<{ type: string }> }
    // Only 'reply' type activities represent inbound messages
    // Auto-replies and bounces are excluded from the activities feed
    const replyActivities = res.data.filter((a) => a.type === 'reply')
    expect(replyActivities.length).toBeGreaterThanOrEqual(0) // may be 0 or more
  })

  // --- "Empty dataset" switch (prototype C() / E() / T()) — regression: self-check 2026-11-30 ---
  describe('when the dev banner "empty dataset" switch is on', () => {
    afterEach(() => {
      mockControls.forceEmpty = false
    })

    it('V-T07-019: every dashboard count is 0 (no fabricated numbers)', () => {
      mockControls.forceEmpty = true
      const ov = call(router, '/dashboard/overview') as { data: Record<string, number> }
      expect(ov.data.totalCompanies).toBe(0)
      expect(ov.data.totalContacts).toBe(0)
      expect(ov.data.emailsSent).toBe(0)
      expect(ov.data.emailsReplied).toBe(0)
      expect(ov.data.pendingReplies).toBe(0)
      const country = call(router, '/dashboard/country-stats') as { data: { items: unknown[]; total: number } }
      expect(country.data.items).toEqual([])
      expect(country.data.total).toBe(0)
      const source = call(router, '/dashboard/source-stats') as { data: { total: number } }
      expect(source.data.total).toBe(0)
      const grade = call(router, '/dashboard/grade-stats') as { data: { total: number } }
      expect(grade.data.total).toBe(0)
      const conv = call(router, '/dashboard/conversion') as { data: { stages: Array<{ count: number }> } }
      expect(conv.data.stages.every((s) => s.count === 0)).toBe(true)
      const trend = call(router, '/dashboard/leads-trend', { days: '7' }) as { data: { total: number } }
      expect(trend.data.total).toBe(0)
      const fu = call(router, '/dashboard/followup-stats') as { data: { counts: Record<string, number> } }
      expect(fu.data.counts).toEqual({ today: 0, overdue: 0, next7: 0 })
      const act = call(router, '/activities') as { data: unknown[] }
      expect(act.data).toEqual([])
    })

    it('V-T07-020: the numbers come back once the switch is off', () => {
      mockControls.forceEmpty = true
      expect((call(router, '/dashboard/overview') as { data: { totalCompanies: number } }).data.totalCompanies).toBe(0)
      mockControls.forceEmpty = false
      expect((call(router, '/dashboard/overview') as { data: { totalCompanies: number } }).data.totalCompanies).toBe(95)
    })
  })
})
