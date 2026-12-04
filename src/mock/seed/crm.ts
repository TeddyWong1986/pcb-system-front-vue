/**
 * CRM demo seed (T10; port of prototype mock-crm.js seed block).
 *
 * Runs after the core / leadgen / data-center seeds:
 *   - contacts: one record per `contacts` slot of the core seed (never guessed emails: 28 % have none)
 *   - trade records: 30 core companies with 1–6 shipments, 5 name-only records, 1 unknown importer
 *   - AI analyses: first 14 A/B companies, 6 days ago (demo fixtures, no model output)
 *   - email subjects / recipients for the core seed emails (the email history tab needs them)
 *
 * Core companies only (id ≤ 1000 + CORE_COMPANY_COUNT): records imported by the T09 seed keep their
 * own history and must not shift the demo counts away from the prototype (T11: 128 contacts / 114
 * trade records).
 */
import type { ContactSource } from '@/types'
import type { MockCompany, MockData, MockTrade } from '../types'
import { DAY } from '../util'
import { CORE_COMPANY_COUNT } from './core'
import { CRM_SIZES, CRM_TITLES, decorateCrm, hrand, syncCompany } from '../crm'

const CORE_LAST_ID = 1000 + CORE_COMPANY_COUNT

const HS: { hs: string; desc: string; pcb: MockTrade['pcbRelevance']; unit: string }[] = [
  { hs: '853400', desc: 'Printed circuits — multilayer rigid PCB, bare', pcb: 'PCB_HS', unit: 'PCS' },
  { hs: '853400', desc: 'Printed circuit boards, double-sided, bare', pcb: 'PCB_HS', unit: 'PCS' },
  { hs: '847330', desc: 'Parts of computers — assembled boards', pcb: 'VERIFY', unit: 'PCS' },
  { hs: '854231', desc: 'Electronic integrated circuits — processors and controllers', pcb: 'NOT_PCB', unit: 'PCS' },
  { hs: '853690', desc: 'Electrical connectors and terminals', pcb: 'NOT_PCB', unit: 'KG' }
]

const EXPORTERS: [string, string][] = [
  ['[DEMO] Shenzhen Example Circuit Co., Ltd', 'CN'],
  ['[DEMO] Taoyuan Example PCB Corp.', 'TW'],
  ['[DEMO] Hanoi Example Electronics JSC', 'VN'],
  ['[DEMO] Penang Example EMS Sdn Bhd', 'MY']
]

const TRADE_PROVIDER = 'Demo customs sample file (CSV) — vendor TBD-14'

/** T15: the 8 scoring factor weights + labels, re-used by the AI workspace handlers. */
export const W8: Record<string, number> = {
  industryMatch: 20,
  purchasingEvidence: 20,
  purchaseFrequency: 15,
  companySize: 10,
  contactPosition: 10,
  emailQuality: 10,
  recentPurchase: 10,
  sourceReliability: 5
}

export const W_LABEL: Record<string, string> = {
  industryMatch: 'Industry Match',
  purchasingEvidence: 'Purchasing Evidence',
  purchaseFrequency: 'Purchase Frequency',
  companySize: 'Company Size',
  contactPosition: 'Contact Position',
  emailQuality: 'Email Quality',
  recentPurchase: 'Recent Purchase Activity',
  sourceReliability: 'Source Reliability'
}

const LEGAL: Record<string, string> = {
  DE: 'GmbH',
  GB: 'Ltd',
  US: 'Inc.',
  FR: 'SAS',
  IT: 'S.r.l.',
  NL: 'B.V.',
  PL: 'Sp. z o.o.',
  SE: 'AB',
  CZ: 's.r.o.',
  ES: 'S.L.'
}

const MAILBOX: Record<string, string> = {
  'Purchasing Manager': 'purchasing',
  'Procurement Manager': 'procurement',
  'Purchasing Director': 'purchasing',
  'Supply Chain Manager': 'supplychain',
  'Sourcing Manager': 'sourcing',
  'Hardware Engineer': 'engineering',
  'Engineering Manager': 'engineering',
  'CEO / Founder': 'office'
}

const DEPT: Record<string, string> = {
  'Purchasing Manager': 'Purchasing',
  'Procurement Manager': 'Purchasing',
  'Purchasing Director': 'Purchasing',
  'Supply Chain Manager': 'Supply Chain',
  'Sourcing Manager': 'Supply Chain',
  'Hardware Engineer': 'Engineering',
  'Engineering Manager': 'Engineering',
  'CEO / Founder': 'Management'
}

const padId = (n: number, w: number): string => String(n).padStart(w, '0')
const pick = <T>(r: () => number, items: readonly T[]): T => items[Math.floor(r() * items.length)]

function seedContacts(data: MockData): void {
  data.companies
    .filter((c) => c.id <= CORE_LAST_ID)
    .forEach((c) => {
      decorateCrm(c)
      const r = hrand(`ct${c.id}`)
      const n = c.contacts || 0
      const used = new Set<string>()
      for (let i = 0; i < n; i++) {
        const title = i === 0 ? pick(r, CRM_TITLES.slice(0, 5)) : pick(r, CRM_TITLES)
        let mail: string | null = null
        if (c.domain && r() < 0.72) {
          let lp = MAILBOX[title]
          let k = 2
          while (used.has(lp)) lp = MAILBOX[title] + k++
          used.add(lp)
          mail = `${lp}@${c.domain}`
        }
        const x = r()
        const st = !mail ? null : x < 0.5 ? 'VALID' : x < 0.82 ? 'UNVERIFIED' : x < 0.88 ? 'INVALID' : x < 0.94 ? 'BOUNCED' : 'UNSUBSCRIBED'
        const src = pick(r, ['WEBSITE', 'WEBSITE', 'CSV_IMPORT', 'MANUAL', 'EXHIBITION'] as ContactSource[])
        const letter = String.fromCharCode(65 + i)
        const at = Date.parse(c.createdAt) + (i + 1) * 3_600_000
        data.seq.CT = (data.seq.CT ?? 0) + 1
        data.crm.contacts.push({
          id: `CT-${padId(data.seq.CT, 5)}`,
          companyId: c.id,
          firstName: '[DEMO] Contact',
          lastName: `${c.id}-${letter}`,
          fullName: `[DEMO] Contact ${c.id}-${letter}`,
          jobTitle: title,
          department: DEPT[title] ?? null,
          email: mail,
          emailStatus: st as MockData['crm']['contacts'][number]['emailStatus'],
          phone: r() < 0.25 ? `+00 555 ${padId(Math.floor(r() * 9000) + 1000, 4)}` : null,
          linkedinUrl: null,
          country: c.countryCode,
          source: src,
          sourceUrl: src === 'WEBSITE' && c.website ? `${c.website}/contact` : null,
          createdAt: at,
          updatedAt: at,
          archived: false,
          version: 1,
          history: []
        })
      }
    })
}

function mkTrade(
  data: MockData,
  r: () => number,
  opts: { importer: string; dest: string; companyId?: number | null; linkedBy?: 'IMPORTER_DOMAIN'; at: number; hsPref?: MockTrade['pcbRelevance'] }
): MockTrade {
  const h = opts.hsPref ? pick(r, HS.filter((x) => x.pcb === opts.hsPref)) : pick(r, HS)
  const ex = pick(r, EXPORTERS)
  const qty = r() < 0.12 ? null : Math.round((h.unit === 'KG' ? 20 : 200) + r() * (h.unit === 'KG' ? 800 : 9000))
  const val = r() < 0.3 ? null : Math.round((qty || 1000) * (h.unit === 'KG' ? 18 : h.pcb === 'PCB_HS' ? 2.4 : 6) * (0.7 + r() * 0.6))
  data.seq.TR = (data.seq.TR ?? 0) + 1
  return {
    id: `TR-${padId(data.seq.TR, 6)}`,
    importer: opts.importer,
    exporter: ex[0],
    buyer: null,
    supplier: null,
    hsCode: h.hs,
    hsVersion: 'HS 2022 (country mapping TBD-15)',
    description: h.desc,
    pcbRelevance: h.pcb,
    shipmentDate: new Date(opts.at).toISOString().slice(0, 10),
    quantity: qty,
    quantityUnit: qty == null ? null : h.unit,
    weight: r() < 0.4 ? null : Math.round(50 + r() * 3000),
    weightUnit: 'KG',
    value: val,
    currency: val == null ? null : r() < 0.6 ? 'USD' : 'EUR',
    originCountry: ex[1],
    destinationCountry: opts.dest,
    provider: TRADE_PROVIDER,
    sourceRecordId: `CX-${700000 + (data.seq.TR ?? 0)}`,
    companyId: opts.companyId ?? null,
    linkedBy: opts.companyId ? (opts.linkedBy ?? 'IMPORTER_DOMAIN') : null,
    linkedAt: opts.companyId ? opts.at : null,
    importedAt: opts.at,
    importId: null,
    history: []
  }
}

function seedTrades(data: MockData): void {
  const now = Date.now()
  // Same pool as the prototype: the companies in `data.companies` order (the T08 lead-generation
  // companies sit in front of the 86 core ones), first 30 whose type can buy / make PCBs. Sorting by
  // id would swap six of them for core companies and change the demo counts (114 / 6 unlinked).
  const pool = data.companies.filter((c) =>
    ['PCB Manufacturer', 'PCBA Manufacturer', 'EMS Provider', 'OEM', 'ODM', 'PCB Buyer', 'Electronics Manufacturer'].includes(c.companyType)
  )
  pool.slice(0, 30).forEach((c, ix) => {
    const r = hrand(`tr${c.id}`)
    const n = 1 + Math.floor(r() * 6)
    for (let i = 0; i < n; i++) {
      const at = now - Math.floor(r() * 540) * DAY
      data.crm.trades.push(
        mkTrade(data, r, {
          importer: c.legalName || c.companyName,
          dest: c.countryCode,
          companyId: c.id,
          at,
          hsPref: ix % 4 === 3 ? 'NOT_PCB' : undefined
        })
      )
    }
  })
  const r = hrand('unlinked')
  ;[3, 7, 11, 15, 19].forEach((i) => {
    const c: MockCompany | undefined = data.companies[i]
    if (!c) return
    data.crm.trades.push(
      mkTrade(data, r, {
        importer: `${c.companyName.toUpperCase()} ${(LEGAL[c.countryCode] ?? 'LTD').toUpperCase()}`,
        dest: c.countryCode,
        at: now - Math.floor(r() * 200) * DAY
      })
    )
  })
  data.crm.trades.push(mkTrade(data, r, { importer: '[DEMO] UNKNOWN ELECTRONICS TRADING', dest: 'DE', at: now - 40 * DAY, hsPref: 'PCB_HS' }))
}

/** Prototype `analyze`: demo score breakdown, unknown factors score nothing. */
function analyze(data: MockData, c: MockCompany, at: number): void {
  decorateCrm(c)
  const tr = data.crm.trades.filter((t) => t.companyId === c.id)
  const pcb = tr.filter((t) => t.pcbRelevance === 'PCB_HS')
  const last = pcb.length ? Math.max(...pcb.map((t) => Date.parse(t.shipmentDate))) : null
  const cts = data.crm.contacts.filter((x) => x.companyId === c.id && !x.archived)
  const best = cts.length ? Math.min(...cts.map((x) => CRM_TITLES.indexOf(x.jobTitle as (typeof CRM_TITLES)[number])).filter((i) => i >= 0)) : null
  const yr = pcb.filter((t) => Date.parse(t.shipmentDate) > at - 365 * DAY).length
  const s: Record<string, number | null> = {
    industryMatch: c.pcbRelated === true ? (['PCB Manufacturer', 'PCB Buyer'].includes(c.companyType) ? 20 : 16) : c.pcbRelated === false ? 4 : null,
    purchasingEvidence: pcb.length ? Math.min(20, 8 + pcb.length * 3) : null,
    purchaseFrequency: pcb.length ? Math.min(15, yr * 4) : null,
    companySize: c.employeeSize ? Math.min(10, 2 + CRM_SIZES.indexOf(c.employeeSize as (typeof CRM_SIZES)[number]) * 2) : null,
    contactPosition: best != null && Number.isFinite(best) ? Math.max(2, 10 - best * 1.2) : null,
    emailQuality: cts.some((x) => x.emailStatus === 'VALID') ? 9 : cts.some((x) => x.emailStatus === 'UNVERIFIED') ? 5 : null,
    recentPurchase: last ? (at - last < 180 * DAY ? 10 : at - last < 365 * DAY ? 5 : 1) : null,
    sourceReliability: c.source === 'CUSTOMS' ? 5 : 4
  }
  Object.keys(s).forEach((k) => {
    if (s[k] != null) s[k] = Math.round(s[k] as number)
  })
  const known = Object.keys(s).filter((k) => s[k] != null)
  const knownW = known.reduce((a, k) => a + W8[k], 0)
  const total = known.reduce((a, k) => a + (s[k] as number), 0)
  const confidence = knownW >= 80 ? 'High' : knownW >= 55 ? 'Medium' : 'Low'
  const evid = [
    ...pcb.slice(0, 3).map((t) => ({ kind: 'TRADE' as const, id: t.id, text: `${t.shipmentDate} · HS ${t.hsCode} · ${t.description ?? ''} · from ${t.exporter ?? '—'}` })),
    ...(c.website ? [{ kind: 'URL' as const, id: c.website, text: 'Company website products page (fixture)' }] : [])
  ]
  const missing = Object.keys(s)
    .filter((k) => s[k] == null)
    .map((k) => W_LABEL[k])
    .concat(c.annualRevenue == null ? ['Annual revenue'] : [])
  data.seq.AI = (data.seq.AI ?? 0) + 1
  data.crm.analyses.push({
    id: `AI-${padId(data.seq.AI, 5)}`,
    companyId: c.id,
    createdAt: at,
    model: 'demo-fixture (no AI provider configured — Phase 8)',
    promptVersion: 'company-analysis v0 (TBD-16)',
    type: 'COMPANY_ANALYSIS',
    result: {
      businessOverview: `[DEMO] ${c.companyType || 'Company'} in ${c.city || c.countryName}; products: ${c.products || 'unknown'}.`,
      pcbRelevance: c.pcbRelated === true ? 'Likely — company type and products reference PCB / PCBA' : c.pcbRelated === false ? 'Unlikely from available data' : 'Unknown — not enough evidence',
      pcbaRelevance: ['PCBA Manufacturer', 'EMS Provider', 'ODM'].includes(c.companyType) ? 'Likely — assembly services listed' : 'Unknown',
      potentialProducts: pcb.length ? ['Multilayer rigid PCB', 'Quick-turn prototypes'] : ['Unknown — no purchasing evidence yet'],
      purchasingEvidence: evid.filter((e) => e.kind === 'TRADE'),
      outreachAngle: pcb.length ? 'Reference recent PCB imports; offer second-source quote for multilayer boards.' : 'Start with capability introduction; ask about current PCB sourcing.',
      missingInformation: missing,
      evidence: evid
    },
    score: {
      total,
      knownWeight: knownW,
      breakdown: Object.keys(W8).map((k) => ({ key: k, label: W_LABEL[k], weight: W8[k], score: s[k] }))
    },
    confidence: confidence as 'High' | 'Medium' | 'Low'
  })
}

function seedAnalyses(data: MockData): void {
  const at = Date.now() - 6 * DAY
  data.companies
    .filter((c) => c.id <= CORE_LAST_ID && (c.leadGrade === 'A' || c.leadGrade === 'B'))
    .sort((a, b) => a.id - b.id)
    .slice(0, 14)
    .forEach((c, i) => analyze(data, c, at - i * 3_600_000))
}

function seedEmailFields(data: MockData): void {
  data.emails.forEach((e) => {
    if (e.subject) return
    const c = data.companies.find((x) => x.id === e.companyId) ?? data.archived.find((x) => x.id === e.companyId)
    const nm = c ? c.companyName.replace('[DEMO] ', '') : 'your company'
    e.subject =
      e.direction === 'OUTBOUND'
        ? e.id % 3 === 0
          ? `Re: PCB manufacturing support for ${nm}`
          : `PCB manufacturing support for ${nm}`
        : `Re: PCB manufacturing support for ${nm}`
    if (e.direction === 'OUTBOUND' && !e.contactId) {
      const ct = data.crm.contacts.find((x) => x.companyId === e.companyId && x.email)
      e.contactId = ct ? ct.id : null
      e.to = ct ? ct.email : null
    }
    if (e.direction === 'INBOUND' && !e.from) {
      const ct = data.crm.contacts.find((x) => x.companyId === e.companyId && x.email)
      e.from = ct ? ct.email : `reply@${c?.domain || 'unknown.example'}`
      e.contactId = ct ? ct.id : null
    }
  })
}

export function seedCrm(data: MockData): void {
  data.crm = { contacts: [], trades: [], analyses: [], activities: [] }
  data.companies.forEach(decorateCrm)
  seedContacts(data)
  seedTrades(data)
  seedAnalyses(data)
  seedEmailFields(data)
  data.companies.forEach((c) => syncCompany(data, c))
}
