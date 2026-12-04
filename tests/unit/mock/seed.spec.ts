import { describe, it, expect } from 'vitest'
import { CORE_COMPANY_COUNT, seedCore } from '@/mock/seed/core'
import { seedAll } from '@/mock/seed'
import type { MockInboundEmail, MockOutboundEmail } from '@/mock/types'

const NOW = new Date(2026, 10, 25, 12, 0).getTime()

function countBy<T>(rows: T[], key: (r: T) => string): Record<string, number> {
  return rows.reduce<Record<string, number>>((m, r) => {
    const k = key(r)
    m[k] = (m[k] ?? 0) + 1
    return m
  }, {})
}

/**
 * Reference numbers: the prototype mock.js generator (seed 7) replayed independently.
 * Counts do not depend on `now` — only timestamps do.
 */
describe('mock/seed/core — prototype parity (T02)', () => {
  const s = seedCore(NOW)

  it('has 86 companies; the first is "[DEMO] Sample Electronics 01"', () => {
    expect(CORE_COMPANY_COUNT).toBe(86)
    expect(s.companies).toHaveLength(86)
    expect(s.companies[0]).toMatchObject({
      id: 1001,
      companyName: '[DEMO] Sample Electronics 01',
      domain: 'demo01.example',
      website: 'https://demo01.example',
      countryCode: 'DE',
      leadStatus: 'LOST',
      leadGrade: 'C',
      source: 'B2B',
      companyType: 'Electronics Distributor',
      contacts: 2
    })
    expect(s.companies[1]).toMatchObject({ countryCode: 'GB', leadStatus: 'REPLIED', leadGrade: 'D', source: 'LINKEDIN' })
    expect(s.companies[85]).toMatchObject({ id: 1086, countryCode: 'US', leadStatus: 'NEW', leadGrade: 'A', source: 'CUSTOMS' })
  })

  it('matches the prototype distributions', () => {
    expect(countBy(s.companies, (c) => c.leadStatus)).toEqual({
      NEW: 16, REPLIED: 14, CONTACTED: 13, INTERESTED: 9, LOST: 7, VERIFIED: 7, NEGOTIATION: 6,
      QUALIFIED: 5, SAMPLE: 4, WON: 2, QUOTATION: 1, NURTURE: 1, DO_NOT_CONTACT: 1
    })
    expect(countBy(s.companies, (c) => c.leadGrade ?? 'UNKNOWN')).toEqual({ A: 9, B: 13, C: 23, D: 18, UNKNOWN: 23 })
    expect(countBy(s.companies, (c) => c.countryCode)).toEqual({
      DE: 18, GB: 15, FR: 14, US: 13, IT: 6, NL: 6, SE: 5, CZ: 4, ES: 3, PL: 2
    })
    expect(countBy(s.companies, (c) => c.source)).toEqual({
      GOOGLE: 26, WEBSITE: 16, B2B: 13, LINKEDIN: 9, CSV_IMPORT: 9, CUSTOMS: 8, EXHIBITION: 5
    })
    expect(s.companies.reduce((n, c) => n + c.contacts, 0)).toBe(128)
  })

  it('derives the same emails and follow-up tasks', () => {
    const out = s.emails.filter((e): e is MockOutboundEmail => e.direction === 'OUTBOUND')
    const inb = s.emails.filter((e): e is MockInboundEmail => e.direction === 'INBOUND')
    expect(s.emails).toHaveLength(169)
    expect(out).toHaveLength(130)
    expect(out.filter((e) => e.smtpStatus === 'FAILED')).toHaveLength(18)
    expect(out.filter((e) => e.bounced)).toHaveLength(6)
    expect(out.some((e) => e.smtpStatus === 'FAILED' && e.bounced)).toBe(false)
    expect(inb).toHaveLength(39)
    expect(inb.filter((e) => !e.handled)).toHaveLength(7)

    expect(s.tasks).toHaveLength(38)
    expect(s.tasks[0]).toMatchObject({ id: 1, companyId: 1003, type: 'Day 3 · short follow-up', contact: 'demo-buyer@demo03.example' })
    const stopped = new Set(['WON', 'LOST', 'DO_NOT_CONTACT', 'REPLIED'])
    const statusOf = new Map(s.companies.map((c) => [c.id, c.leadStatus]))
    expect(s.tasks.every((t) => !stopped.has(statusOf.get(t.companyId) ?? 'NEW'))).toBe(true)
  })

  it('is deterministic and only uses [DEMO] names on *.example domains', () => {
    expect(seedCore(NOW)).toEqual(s)
    expect(s.companies.every((c) => c.companyName.startsWith('[DEMO] ') && c.domain.endsWith('.example'))).toBe(true)
    const ids = s.companies.map((c) => c.id)
    expect(new Set(ids).size).toBe(86)
  })

  it('keeps creation dates within the last 120 days', () => {
    const min = NOW - 120 * 86_400_000
    expect(s.companies.every((c) => Date.parse(c.createdAt) >= min && Date.parse(c.createdAt) <= NOW)).toBe(true)
  })

  it('seedAll sets id counters after the seed', () => {
    const all = seedAll(NOW)
    expect(all.archived).toEqual([])
    // T08: S/T/R/C are the leadgen counters (5 seeded searches, 6 tasks, 164 results, 146 new
    // candidates); R is shared with file imports. IMP counts import batches (starts at 0).
    // T10: CT/TR/AI/AC are the CRM counters (contacts, trade records, AI analyses, activities).
    // T12: JOB/TPL/CMP/SUP/SYNC are the email counters (send jobs, templates, campaigns,
    // suppressions, IMAP syncs). T15: GEN/RUN are the AI draft / run counters (start at 0).
    expect(all.seq).toEqual({
      company: 1086,
      email: 169,
      task: 98, // T14: completed demo tasks from accepted emails push the counter past 38
      S: 5,
      T: 6,
      R: 181,
      C: 146,
      IMP: 0,
      DR: 4,
      I: 4,
      CT: 128,
      TR: 114,
      AI: 14,
      AC: 0,
      JOB: 137,
      TPL: 0,
      CMP: 4,
      SUP: 19,
      SYNC: 0,
      GEN: 0,
      RUN: 0,
      BK: 9, // T18: backup counter (9 seeded demo backups)
      QT: 16, // T16: quotation counter (16 seeded quotations)
      RFQ: 25, // T16: RFQ counter (25 seeded RFQs)
      OPP: 41 // T16: opportunity counter (41 seeded opportunities)
    })
  })

  it('T08: seeds the demo search history like the prototype', () => {
    const all = seedAll(NOW)
    const lg = all.leadgen
    expect(lg.searches).toHaveLength(5)
    expect(lg.ctasks).toHaveLength(6)
    expect(lg.results).toHaveLength(164)
    expect(lg.raws).toHaveLength(181) // 164 search rows + 17 file-import rows (T09)
    expect(lg.sources).toHaveLength(6)
    expect(lg.searches.every((s) => s.id.startsWith('S-'))).toBe(true)
    expect(lg.ctasks.every((t) => t.id.startsWith('T-'))).toBe(true)
    // Demo triggers in the seeded history: GB search fails, PL search is cancelled, NL search finds nothing.
    const statusOf = Object.fromEntries(lg.ctasks.map((t) => [t.searchId, t.status]))
    expect(statusOf).toEqual({
      'S-0001': 'COMPLETED',
      'S-0002': 'PARTIAL_SUCCESS',
      'S-0003': 'FAILED',
      'S-0004': 'CANCELLED',
      'S-0005': 'COMPLETED'
    })
    expect(lg.ctasks.find((t) => t.searchId === 'S-0005')?.stored).toBe(0)
    // Every candidate is a demo fixture on an *.example domain.
    expect(lg.results.every((r) => r.companyName.startsWith('[DEMO] ') && r.domain.endsWith('.example'))).toBe(true)
  })
})
