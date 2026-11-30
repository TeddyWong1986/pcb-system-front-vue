/**
 * Core demo seed — exact port of prototype ui/prototype/assets/mock.js (lines 11–67):
 * 86 companies, emails derived from status, open follow-up tasks.
 *
 * The random-number calls happen in the SAME ORDER as the prototype (including `&&` / `||`
 * short-circuits), so with seed 7 every value matches the prototype. Only the timestamps depend on
 * `now` (prototype: page-load time).
 *
 * All names use the "[DEMO]" prefix and RFC 2606 `*.example` domains.
 */
import type { LeadStatus, SourceType } from '@/types'
import type { MockCompany, MockEmail, MockTask, StoredGrade } from '../types'
import { DAY, createRng, sod } from '../util'

export const CORE_SEED = 7
export const CORE_COMPANY_COUNT = 86

export const DEMO_COUNTRIES: readonly (readonly [string, string])[] = [
  ['DE', 'Germany'],
  ['US', 'United States'],
  ['GB', 'United Kingdom'],
  ['FR', 'France'],
  ['IT', 'Italy'],
  ['NL', 'Netherlands'],
  ['PL', 'Poland'],
  ['SE', 'Sweden'],
  ['CZ', 'Czechia'],
  ['ES', 'Spain']
]
const COUNTRY_W = [22, 16, 10, 8, 7, 6, 5, 4, 3, 3]

export const DEMO_COMPANY_TYPES = [
  'PCB Manufacturer',
  'PCBA Manufacturer',
  'Electronics Manufacturer',
  'EMS Provider',
  'OEM',
  'ODM',
  'Electronics Distributor',
  'PCB Buyer',
  'Other'
] as const

const SOURCES: readonly SourceType[] = ['GOOGLE', 'CUSTOMS', 'WEBSITE', 'LINKEDIN', 'B2B', 'EXHIBITION', 'CSV_IMPORT']
const SOURCE_W = [30, 14, 18, 8, 10, 9, 11]

/** Prototype `SOURCE_LABEL` (used by dashboard / activity texts, T07). */
export const SOURCE_LABEL: Record<SourceType, string> = {
  GOOGLE: 'Google',
  CUSTOMS: 'Customs Data',
  WEBSITE: 'Company Website',
  LINKEDIN: 'LinkedIn',
  B2B: 'B2B Platforms',
  EXHIBITION: 'Exhibition',
  CSV_IMPORT: 'CSV Import',
  MANUAL: 'Manual'
}
/** The 6 sources named in the spec (prototype `SPEC_SOURCES`). */
export const SPEC_SOURCES: readonly SourceType[] = ['GOOGLE', 'CUSTOMS', 'WEBSITE', 'LINKEDIN', 'B2B', 'EXHIBITION']

const GRADES: readonly StoredGrade[] = ['A', 'B', 'C', 'D', null]
const GRADE_W = [8, 16, 24, 14, 20]

const STATUSES: readonly LeadStatus[] = [
  'NEW', 'VERIFIED', 'QUALIFIED', 'CONTACTED', 'REPLIED', 'INTERESTED', 'QUOTATION',
  'SAMPLE', 'NEGOTIATION', 'WON', 'LOST', 'NURTURE', 'DO_NOT_CONTACT'
]
const STATUS_W = [18, 7, 7, 16, 8, 5, 3, 3, 2, 2, 4, 3, 2]

/** Demo funnel (TBD-18). LOST / NURTURE / DO_NOT_CONTACT are not placed in the funnel. */
export const FUNNEL = ['New Lead', 'Contacted', 'Replied', 'Qualified', 'RFQ', 'Quotation', 'Sample', 'Won'] as const
export const STAGE_OF: Partial<Record<LeadStatus, number>> = {
  NEW: 0, VERIFIED: 0, CONTACTED: 1, REPLIED: 2, QUALIFIED: 3, INTERESTED: 4, QUOTATION: 5, SAMPLE: 6, NEGOTIATION: 6, WON: 7
}
/** Follow-up stop conditions (EMAIL-FLOW §12). */
const STOPPED = new Set<LeadStatus>(['WON', 'LOST', 'DO_NOT_CONTACT', 'REPLIED'])
const TASK_TYPES = ['Day 3 · short follow-up', 'Day 7 · PCB capability', 'Day 14 · case study', 'Day 30 · final follow-up'] as const

export interface CoreSeed {
  companies: MockCompany[]
  emails: MockEmail[]
  tasks: MockTask[]
}

export function seedCore(now: number = Date.now()): CoreSeed {
  const rng = createRng(CORE_SEED)
  const rnd = rng.next
  const today0 = sod(now)

  const companies: MockCompany[] = []
  for (let i = 1; i <= CORE_COMPANY_COUNT; i++) {
    const n = String(i).padStart(2, '0')
    const c = rng.wpick(DEMO_COUNTRIES, COUNTRY_W)
    const status = rng.wpick(STATUSES, STATUS_W)
    const createdAt = now - Math.floor(Math.pow(rnd(), 0.85) * 120 * DAY) - Math.floor(rnd() * DAY)
    // Object-literal evaluation order of the prototype: type, contacts, grade, source, completeness.
    const companyType = rng.pick(DEMO_COMPANY_TYPES)
    const contacts = Math.floor(rnd() * 4)
    const leadGrade = rng.wpick(GRADES, GRADE_W)
    const source = rng.wpick(SOURCES, SOURCE_W)
    const completeness = Math.round(rnd() * 100)
    companies.push({
      id: 1000 + i,
      companyName: `[DEMO] Sample Electronics ${n}`,
      countryCode: c[0],
      countryName: c[1],
      website: `https://demo${n}.example`,
      domain: `demo${n}.example`,
      companyType,
      contacts,
      leadGrade,
      leadStatus: status,
      source,
      createdAt: new Date(Math.max(createdAt, now - 120 * DAY)).toISOString(),
      lastContactAt: null,
      nextFollowupAt: null,
      completeness
    })
  }

  // Emails derived from status (contacted or later).
  const emails: MockEmail[] = []
  let eid = 1
  for (const c of companies) {
    const st = STAGE_OF[c.leadStatus]
    const contacted = (st !== undefined && st >= 1) || ['LOST', 'NURTURE', 'DO_NOT_CONTACT'].includes(c.leadStatus)
    if (!contacted) continue
    const created = Date.parse(c.createdAt)
    let last = 0
    const k = 1 + Math.floor(rnd() * 3)
    for (let j = 0; j < k; j++) {
      const sentAt = created + rnd() * (now - created)
      const failed = rnd() < 0.07
      const bounced = !failed && rnd() < 0.05 // short-circuit kept: no draw when failed
      emails.push({ id: eid++, companyId: c.id, direction: 'OUTBOUND', smtpStatus: failed ? 'FAILED' : 'ACCEPTED', bounced, at: sentAt })
      if (!failed) last = Math.max(last, sentAt)
    }
    if (last) c.lastContactAt = new Date(last).toISOString()
    if (st !== undefined && st >= 2 && last) {
      const handled = rnd() > 0.25
      const at = last + rnd() * Math.min(7 * DAY, now - last)
      emails.push({ id: eid++, companyId: c.id, direction: 'INBOUND', handled, at })
    }
  }

  // Follow-up tasks (stopped statuses produce no open task).
  const tasks: MockTask[] = []
  let tid = 1
  for (const c of companies) {
    if (STOPPED.has(c.leadStatus) || rnd() < 0.35) continue // short-circuit kept
    const off = Math.floor(rnd() * 17) - 6
    const due = today0 + off * DAY + 10 * 3600e3
    c.nextFollowupAt = new Date(due).toISOString()
    tasks.push({
      id: tid++,
      companyId: c.id,
      companyName: c.companyName,
      contact: `demo-buyer@${c.domain}`,
      type: rng.pick(TASK_TYPES),
      dueAt: due,
      grade: c.leadGrade,
      countryCode: c.countryCode
    })
  }

  return { companies, emails, tasks }
}
