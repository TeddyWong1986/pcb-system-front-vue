/**
 * T10: CRM engine — port of prototype mock-crm.js.
 *
 * Business rules carried over:
 * - Lead status: REPLIED is never set by hand; LOST / NURTURE / DO_NOT_CONTACT need a reason;
 *   leaving DO_NOT_CONTACT needs a reason too (TBD-12/13); WON / LOST / DO_NOT_CONTACT cancel open
 *   follow-up tasks, NURTURE pauses them (EMAIL-FLOW §12).
 * - Archive is a soft delete: contacts, emails, sources, trade records and the timeline are kept.
 * - A company's contact count, next follow-up and last contact are derived from records.
 * - Contactability is computed here (suppression list arrives with T13).
 * - Unknown stays unknown: no fabricated revenue, score or contact data.
 *
 * Demo fixture only: `[DEMO]` names, RFC 2606 `*.example` domains, no personal data.
 */
import type {
  CompanyAnalysis,
  CompanyDetail,
  CompanyEmailHistory,
  CompanyEmailRow,
  CompanyRow,
  CompanySourceRow,
  CompanySources,
  CompanyStage,
  CompanyTimeline,
  CompanyTimelineEvent,
  CompanyTradePage,
  ContactRow,
  Contactability,
  LeadStatus,
  SourceType,
  TimelineCategory
} from '@/types'
import type { MockActivity, MockAnalysis, MockCompany, MockContact, MockData, MockTask, MockTrade } from './types'
import { clean, fail, pad, sod } from './util'

// ---------------------------------------------------------------- demo dictionaries (prototype)

export const CRM_TITLES = [
  'Purchasing Manager',
  'Procurement Manager',
  'Purchasing Director',
  'Supply Chain Manager',
  'Sourcing Manager',
  'Hardware Engineer',
  'Engineering Manager',
  'CEO / Founder'
] as const

export const CRM_INDUSTRIES = [
  'Electronics Manufacturing',
  'PCB / PCBA Manufacturing',
  'EMS / Contract Manufacturing',
  'Automotive Electronics',
  'Industrial Electronics',
  'Medical Electronics',
  'Consumer Electronics',
  'Telecom / Networking',
  'Electronics Distribution'
] as const

export const CRM_SIZES = ['1–10', '11–50', '51–200', '201–500', '501–1,000', '1,000+'] as const

/** Prototype `CONTACT_SOURCES`. */
export const CONTACT_SOURCE_LABEL: Record<string, string> = {
  WEBSITE: 'Company website contact page',
  CSV_IMPORT: 'File import',
  MANUAL: 'Manual entry',
  EXHIBITION: 'Trade show (business card)'
}

/** Manual email verification values; BOUNCED / UNSUBSCRIBED come from real events only (EMAIL-FLOW §10). */
export const MANUAL_EMAIL_STATUS = ['VALID', 'UNVERIFIED', 'INVALID'] as const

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

const REGIONS: Record<string, [string, string][]> = {
  DE: [['Bavaria', 'Munich'], ['Baden-Württemberg', 'Stuttgart'], ['North Rhine-Westphalia', 'Düsseldorf'], ['Saxony', 'Dresden']],
  US: [['California', 'San Jose'], ['Texas', 'Austin'], ['Massachusetts', 'Boston'], ['Illinois', 'Chicago']],
  GB: [['England', 'Cambridge'], ['Scotland', 'Edinburgh'], ['England', 'Manchester']],
  FR: [['Île-de-France', 'Paris'], ['Auvergne-Rhône-Alpes', 'Grenoble'], ['Occitanie', 'Toulouse']],
  IT: [['Lombardy', 'Milan'], ['Emilia-Romagna', 'Bologna'], ['Piedmont', 'Turin']],
  NL: [['North Brabant', 'Eindhoven'], ['South Holland', 'Delft']],
  PL: [['Lower Silesia', 'Wrocław'], ['Lesser Poland', 'Kraków']],
  SE: [['Stockholm County', 'Stockholm'], ['Västra Götaland', 'Gothenburg']],
  CZ: [['South Moravia', 'Brno'], ['Prague', 'Prague']],
  ES: [['Catalonia', 'Barcelona'], ['Madrid', 'Madrid']]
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

const PRODUCTS: Record<string, string> = {
  'PCB Manufacturer': 'Rigid multilayer PCB, HDI, quick-turn prototypes',
  'PCBA Manufacturer': 'SMT / THT assembly, box build, functional test',
  'Electronics Manufacturer': 'Industrial control units, power electronics',
  'EMS Provider': 'Full EMS: NPI, PCBA, cable harness, system integration',
  OEM: 'Own-brand industrial devices',
  ODM: 'Design and manufacturing of IoT modules',
  'Electronics Distributor': 'Passive / active components, PCB brokerage',
  'PCB Buyer': 'Sources bare PCBs for in-house assembly',
  Other: '—'
}

/** Prototype `SOURCE_LABEL` + CRM additions. */
const SOURCE_LABEL: Record<string, string> = {
  GOOGLE: 'Google',
  CUSTOMS: 'Customs Data',
  WEBSITE: 'Company Website',
  LINKEDIN: 'LinkedIn',
  B2B: 'B2B Platforms',
  EXHIBITION: 'Exhibition Websites',
  CSV_IMPORT: 'File import',
  MANUAL: 'Manual entry'
}

/** Follow-up effect of a lead status (prototype `STOP`). */
const STOP: Partial<Record<LeadStatus, 'CANCELLED' | 'PAUSED'>> = {
  WON: 'CANCELLED',
  LOST: 'CANCELLED',
  DO_NOT_CONTACT: 'CANCELLED',
  NURTURE: 'PAUSED'
}

export const NEED_REASON: LeadStatus[] = ['LOST', 'NURTURE', 'DO_NOT_CONTACT']

export const CRM_STATUSES: LeadStatus[] = [
  'NEW', 'VERIFIED', 'QUALIFIED', 'CONTACTED', 'REPLIED', 'INTERESTED', 'QUOTATION',
  'SAMPLE', 'NEGOTIATION', 'WON', 'LOST', 'NURTURE', 'DO_NOT_CONTACT'
]

// ---------------------------------------------------------------- helpers

/** FNV-1a + xorshift, identical to prototype mock-crm.js `hrand`. */
export function hrand(str: string): () => number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  let x = h || 1234567
  return () => {
    x ^= x << 13
    x >>>= 0
    x ^= x >>> 17
    x ^= x << 5
    x >>>= 0
    return (x % 1000003) / 1000003
  }
}

const pick = <T>(r: () => number, items: readonly T[]): T => items[Math.floor(r() * items.length)]

export function nextSeqId(data: MockData, prefix: string, width: number): string {
  data.seq[prefix] = (data.seq[prefix] ?? 0) + 1
  return `${prefix}-${pad(data.seq[prefix], width)}`
}

export const openTasks = (data: MockData, c: MockCompany): MockTask[] =>
  data.tasks.filter((t) => t.companyId === c.id && (!t.state || t.state === 'PENDING'))

export function addActivity(
  data: MockData,
  companyId: number,
  type: MockActivity['type'],
  title: string,
  detail?: string | null,
  ref?: MockActivity['ref'],
  at?: number
): void {
  data.crm.activities.push({
    id: nextSeqId(data, 'AC', 5),
    companyId,
    type,
    title,
    detail: detail ?? null,
    ref: ref ?? null,
    at: at ?? Date.now(),
    by: 'Owner'
  })
}

/** Prototype `decorate`: demo detail fields, computed once per record. */
export function decorateCrm(c: MockCompany): MockCompany {
  if (c.version) {
    c.extraSources = c.extraSources ?? []
    c.history = c.history ?? []
    return c
  }
  const r = hrand(`crm${c.id}`)
  if (!c.industry) {
    c.industry = c.companyType === 'Electronics Distributor' ? 'Electronics Distribution' : pick(r, CRM_INDUSTRIES.slice(0, 8))
  }
  if (c.legalName === undefined || c.legalName === null) {
    c.legalName = `${c.companyName} ${LEGAL[c.countryCode] ?? 'Ltd'}`
  }
  const rg = REGIONS[c.countryCode] ? pick(r, REGIONS[c.countryCode]) : [null, null]
  if (c.region === undefined) c.region = rg[0]
  if (c.city === undefined) c.city = rg[1]
  if (c.address === undefined) c.address = rg[1] ? `${10 + Math.floor(r() * 80)} Demo Industrial Park, ${rg[1]}` : null
  if (c.employeeSize === undefined) c.employeeSize = r() < 0.3 ? null : pick(r, CRM_SIZES)
  if (c.annualRevenue === undefined) {
    if (r() < 0.18) {
      c.annualRevenue = Math.round((2 + r() * 60)) * 1e6
      c.revenueCurrency = c.countryCode === 'US' ? 'USD' : c.countryCode === 'GB' ? 'GBP' : 'EUR'
      c.revenuePeriod = 'FY2025'
      c.revenueSource = 'Company website (demo)'
    } else {
      c.annualRevenue = null
      c.revenueCurrency = null
      c.revenuePeriod = null
      c.revenueSource = null
    }
  }
  if (c.products === undefined) c.products = PRODUCTS[c.companyType] ?? null
  if (c.description === undefined) {
    c.description = `[DEMO] Fixture description. ${c.companyType || 'Company'} based in ${c.city || c.countryName}. Text would come from the company website “About us” page with its source URL.`
  }
  if (c.pcbRelated === undefined) {
    c.pcbRelated = ['PCB Manufacturer', 'PCBA Manufacturer', 'EMS Provider', 'PCB Buyer'].includes(c.companyType)
      ? true
      : c.companyType === 'Other'
        ? null
        : r() < 0.5
          ? null
          : false
  }
  c.version = 1
  c.updatedAt = c.createdAt
  c.history = c.history ?? []
  c.extraSources = c.extraSources ?? []
  return c
}

/** Prototype `syncCompany`: derived counters, never stored by hand. */
export function syncCompany(data: MockData, c: MockCompany): void {
  c.contacts = data.crm.contacts.filter((x) => x.companyId === c.id && !x.archived).length
  const ot = openTasks(data, c)
  c.nextFollowupAt = ot.length ? new Date(Math.min(...ot.map((t) => t.dueAt))).toISOString() : null
  const sent = data.emails
    .filter((e) => e.companyId === c.id && e.direction === 'OUTBOUND' && e.smtpStatus === 'ACCEPTED')
    .map((e) => e.at)
  if (sent.length) {
    const mx = Math.max(...sent)
    if (!c.lastContactAt || Date.parse(c.lastContactAt) < mx) c.lastContactAt = new Date(mx).toISOString()
  }
  const latest = data.crm.analyses
    .filter((a) => a.companyId === c.id)
    .sort((a, b) => b.createdAt - a.createdAt)[0]
  c.leadScore = latest ? latest.score.total : null
}

/** Active company or archived one (prototype `anyCompany`). */
export function anyCompany(data: MockData, id: number | string): MockCompany | undefined {
  const n = Number(id)
  return data.companies.find((c) => c.id === n) ?? data.archived.find((c) => c.id === n)
}

export function getCompany(data: MockData, id: number | string): MockCompany {
  const c = anyCompany(data, id)
  if (!c) throw fail(404, `Company #${id} not found`)
  return c
}

/** Active company only — a contact / edit always needs a live record. */
export function activeCompany(data: MockData, id: number | string): MockCompany {
  const c = data.companies.find((x) => x.id === Number(id))
  if (!c) throw fail(404, `Company #${id} not found`)
  return c
}

export const sourceLabel = (s: string | null | undefined): string => SOURCE_LABEL[s ?? ''] ?? s ?? '—'

/** Prototype `normSite`: normalise a website, reject IPs and private hosts. */
export function normSite(value: unknown): { website: string | null; domain: string | null } {
  const raw = clean(value)
  if (!raw) return { website: null, domain: null }
  let s = raw
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`
  let url: URL
  try {
    url = new URL(s)
  } catch {
    throw fail(400, `Website “${raw}” is not a valid URL`)
  }
  if (!/^https?:$/.test(url.protocol)) throw fail(400, 'Website must be http(s)')
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host === 'localhost' || /\.(local|internal|lan)$/.test(host)) {
    throw fail(400, 'IP addresses and private hosts are not accepted')
  }
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) throw fail(400, `Website “${raw}” has no valid domain`)
  return { website: `https://${host}`, domain: host }
}

export const isEmail = (v: string): boolean => /^[^\s@]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(v)

// ---------------------------------------------------------------- views

export function companyView(data: MockData, c: MockCompany): CompanyRow {
  decorateCrm(c)
  const archived = !data.companies.includes(c)
  return {
    id: c.id,
    companyName: c.companyName,
    legalName: c.legalName ?? null,
    website: c.website || '',
    domain: c.domain || '',
    countryCode: c.countryCode,
    countryName: c.countryName || c.countryCode,
    region: c.region ?? null,
    city: c.city ?? null,
    address: c.address ?? null,
    industry: c.industry ?? null,
    companyType: c.companyType || 'Other',
    employeeSize: c.employeeSize ?? null,
    annualRevenue: c.annualRevenue ?? null,
    revenueCurrency: (c.revenueCurrency as CompanyRow['revenueCurrency']) ?? null,
    revenuePeriod: c.revenuePeriod ?? null,
    revenueSource: c.revenueSource ?? null,
    products: c.products ?? null,
    description: c.description ?? null,
    pcbRelated: c.pcbRelated ?? null,
    leadScore: c.leadScore ?? null,
    leadGrade: c.leadGrade ?? null,
    leadStatus: c.leadStatus,
    source: c.source,
    sourceLabel: sourceLabel(c.source),
    contacts: c.contacts,
    lastContactAt: c.lastContactAt,
    nextFollowupAt: c.nextFollowupAt,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt ?? c.createdAt,
    completeness: c.completeness,
    version: c.version ?? 1,
    archived,
    archivedAt: c.archivedAt ?? null,
    archivedBy: c.archivedBy ?? null,
    mergedInto: c.mergedInto ?? null,
    archiveReason: c.archiveReason ?? null,
    openFollowups: archived ? 0 : openTasks(data, c).length,
    email: c.email ?? null
  }
}

/** Prototype `contactability` — the UI never re-derives this itself. */
export function contactability(data: MockData, x: MockContact): Contactability {
  const c = anyCompany(data, x.companyId)
  if (x.archived) return { state: 'ARCHIVED', label: 'Archived', reason: 'Contact archived' }
  if (c && c.leadStatus === 'DO_NOT_CONTACT') return { state: 'BLOCKED', label: 'Blocked', reason: 'Company is DO_NOT_CONTACT' }
  if (!x.email) return { state: 'NO_EMAIL', label: 'No email', reason: 'No business email on record — emails are never guessed' }
  if (x.emailStatus === 'UNSUBSCRIBED') return { state: 'BLOCKED', label: 'Blocked', reason: 'Unsubscribed — future marketing suppressed' }
  if (x.emailStatus === 'BOUNCED') return { state: 'BLOCKED', label: 'Blocked', reason: 'Bounced — address suppressed (hard/soft TBD-11)' }
  if (x.emailStatus === 'INVALID') return { state: 'BLOCKED', label: 'Blocked', reason: 'Email marked invalid' }
  if (x.emailStatus === 'UNVERIFIED') {
    return { state: 'UNVERIFIED', label: 'Unverified', reason: 'Sending policy for unverified addresses is TBD-06/11' }
  }
  // T13: the suppression list adds its own BLOCKED reason here.
  return {
    state: 'OK',
    label: 'Contactable',
    reason: 'Passes stored checks. A contact existing does not mean consent — every send is re-checked (PRD §10)'
  }
}

export function contactView(data: MockData, x: MockContact): ContactRow {
  const c = anyCompany(data, x.companyId)
  const cross = x.email
    ? data.crm.contacts.filter((y) => y.id !== x.id && !y.archived && y.email === x.email && y.companyId !== x.companyId).map((y) => y.companyId)
    : []
  return {
    id: x.id,
    companyId: x.companyId,
    companyName: c ? c.companyName : `#${x.companyId}`,
    companyArchived: !data.companies.some((y) => y.id === x.companyId),
    firstName: x.firstName,
    lastName: x.lastName,
    fullName: x.fullName,
    jobTitle: x.jobTitle,
    department: x.department,
    email: x.email,
    emailStatus: x.emailStatus,
    phone: x.phone,
    linkedinUrl: x.linkedinUrl,
    country: x.country,
    source: x.source,
    sourceLabel: CONTACT_SOURCE_LABEL[x.source] ?? x.source,
    createdAt: x.createdAt,
    updatedAt: x.updatedAt,
    archived: x.archived,
    version: x.version,
    contactability: contactability(data, x),
    crossCompanyEmail: cross
  }
}

function tradeView(data: MockData, t: MockTrade): CompanyTradePage['records'][number] {
  const c = t.companyId ? anyCompany(data, t.companyId) : null
  return {
    id: t.id,
    importer: t.importer,
    exporter: t.exporter,
    hsCode: t.hsCode,
    hsVersion: t.hsVersion,
    description: t.description,
    pcbRelevance: t.pcbRelevance,
    shipmentDate: t.shipmentDate,
    quantity: t.quantity,
    quantityUnit: t.quantityUnit,
    weight: t.weight,
    weightUnit: t.weightUnit,
    value: t.value,
    currency: (t.currency as CompanyTradePage['records'][number]['currency']) ?? null,
    originCountry: t.originCountry,
    destinationCountry: t.destinationCountry,
    provider: t.provider,
    sourceRecordId: t.sourceRecordId,
    companyId: t.companyId,
    companyName: c ? c.companyName : null,
    companyArchived: c ? !data.companies.includes(c) : false,
    linkedBy: t.linkedBy,
    linkedAt: t.linkedAt,
    importedAt: t.importedAt,
    importId: t.importId
  }
}

export { tradeView }

// ---------------------------------------------------------------- status rules

export interface StatusChangeResult {
  stopped: number
  stopState: 'CANCELLED' | 'PAUSED' | null
}

/**
 * Change a lead status and apply the follow-up stop rules.
 * `by = 'EMAIL_EVENT'` is the only path that may set REPLIED (EMAIL-FLOW §9).
 */
export function applyStatus(
  data: MockData,
  c: MockCompany,
  to: LeadStatus,
  reason: string | null,
  by: 'Owner' | 'EMAIL_EVENT' = 'Owner'
): StatusChangeResult {
  const from = c.leadStatus
  if (from === to) return { stopped: 0, stopState: null }
  if (!CRM_STATUSES.includes(to)) throw fail(400, `Unknown lead status ${to}`)
  if (to === 'REPLIED' && by !== 'EMAIL_EVENT') {
    throw fail(422, 'REPLIED is set automatically when a real customer reply is matched (EMAIL-FLOW §9) — it cannot be set manually')
  }
  if (NEED_REASON.includes(to) && !clean(reason)) throw fail(400, `A reason is required to set ${to}`)
  if (from === 'DO_NOT_CONTACT' && !clean(reason)) {
    throw fail(400, 'Leaving DO_NOT_CONTACT requires a reason / evidence (TBD-12/13)')
  }
  c.leadStatus = to
  let stopped = 0
  const effect = STOP[to]
  if (effect) {
    openTasks(data, c).forEach((t) => {
      t.state = effect
      t.stopReason = `Lead status → ${to}`
      t.stoppedAt = Date.now()
      stopped++
    })
  }
  c.history = c.history ?? []
  c.history.push({ at: Date.now(), event: 'Status changed', changes: [{ field: 'leadStatus', before: from, after: to }] })
  addActivity(
    data,
    c.id,
    'STATUS',
    `Lead status ${from} → ${to}`,
    `${clean(reason) ? `Reason: ${clean(reason)}` : ''}${stopped ? ` · ${stopped} follow-up task(s) ${effect?.toLowerCase()}` : ''}`,
    null
  )
  return { stopped, stopState: effect ?? null }
}

/** Cancel open tasks when a company is archived (prototype DELETE /companies/{id}). */
export function cancelTasksOnArchive(data: MockData, c: MockCompany): number {
  let stopped = 0
  openTasks(data, c).forEach((t) => {
    t.state = 'CANCELLED'
    t.stopReason = 'Company archived'
    t.stoppedAt = Date.now()
    stopped++
  })
  return stopped
}

/** Duplicate-review merge: contacts and trade records move to the survivor (TBD-08/28). */
export function transferCrmOnMerge(data: MockData, loseId: number, keepId: number, at: number): void {
  const keep = data.companies.find((c) => c.id === keepId)
  data.crm.contacts
    .filter((x) => x.companyId === loseId && !x.archived)
    .forEach((x) => {
      x.companyId = keepId
      x.history.push({ at, event: `Moved from #${loseId} (merged into #${keepId})` })
    })
  data.crm.trades
    .filter((t) => t.companyId === loseId)
    .forEach((t) => {
      t.companyId = keepId
      t.history.push({ at, event: `Re-linked from #${loseId} (merge)` })
    })
  addActivity(
    data,
    keepId,
    'MERGE',
    `Company #${loseId} merged into this company`,
    'Contacts and trade records moved; emails and follow-ups stay on the archived record (TBD-08/28)',
    { kind: 'COMPANY', id: loseId },
    at
  )
  if (keep) syncCompany(data, keep)
  const lose = data.archived.find((c) => c.id === loseId)
  if (lose) syncCompany(data, lose)
}

// ---------------------------------------------------------------- stage + timeline

const STAGES = ['Discovered', 'In CRM', 'Contacted', 'Replied', 'Qualified', 'RFQ', 'Quotation', 'Sample', 'Won']
const STAGE_IDX: Partial<Record<LeadStatus, number>> = {
  NEW: 1,
  VERIFIED: 1,
  CONTACTED: 2,
  REPLIED: 3,
  QUALIFIED: 4,
  INTERESTED: 5,
  QUOTATION: 6,
  SAMPLE: 7,
  NEGOTIATION: 7,
  WON: 8
}

export function stageOf(c: MockCompany): CompanyStage {
  const offPath = ['LOST', 'NURTURE', 'DO_NOT_CONTACT'].includes(c.leadStatus) ? c.leadStatus : null
  return {
    stages: STAGES,
    reached: STAGE_IDX[c.leadStatus] ?? (offPath ? null : 1),
    offPath,
    mapping: 'demo mapping TBD-18'
  }
}

const CATEGORY_LABEL: Record<TimelineCategory, string> = {
  DISCOVERY: 'Data & discovery',
  CRM: 'CRM changes',
  EMAIL: 'Email',
  FOLLOWUP: 'Follow-up',
  TRADE: 'Trade evidence',
  AI: 'AI analysis',
  SALES: 'Sales'
}

export const TIMELINE_CATEGORIES = Object.keys(CATEGORY_LABEL) as TimelineCategory[]

/** Prototype `timeline`: every event of one company, newest first. */
export function timelineOf(data: MockData, c: MockCompany): CompanyTimelineEvent[] {
  const events: CompanyTimelineEvent[] = []
  const push = (
    at: number | string | null | undefined,
    category: TimelineCategory,
    type: string,
    title: string,
    detail?: string | null,
    ref?: CompanyTimelineEvent['ref'],
    tone?: CompanyTimelineEvent['tone']
  ): void => {
    if (!at) return
    const ts = typeof at === 'string' ? Date.parse(at) : at
    if (!Number.isFinite(ts)) return
    events.push({ at: ts, category, type, title, detail: detail ?? null, ref: ref ?? null, tone: tone ?? '' })
  }

  const raws = data.leadgen.raws.filter(
    (r) => r.companyId === c.id || (c.rawIds ?? []).includes(r.id) || (c.extraSources ?? []).some((s) => s.rawId === r.id)
  )
  raws.forEach((r) => {
    const route = `/data-center/raw?raw=${r.id}`
    push(
      r.collectedAt,
      'DISCOVERY',
      'COLLECTED',
      `Collected from ${sourceLabel(r.sourceType)}`,
      `${r.id}${r.taskId ? ` · task ${r.taskId}` : ''}${r.importId ? ` · batch ${r.importId}` : ''}`,
      { kind: 'RAW', id: r.id, route }
    )
    ;(r.history ?? [])
      .filter((h) => /Imported|Linked|review/i.test(h.event))
      .forEach((h) => push(h.at, 'DISCOVERY', 'PIPELINE', h.event, null, { kind: 'RAW', id: r.id, route }, /review/i.test(h.event) ? 'warning' : 'success'))
  })
  if (!raws.length) {
    push(c.createdAt, 'DISCOVERY', 'CREATED', `Company record created (${sourceLabel(c.source)})`, 'Demo seed record — created before raw-data tracking, no raw record available', null, 'success')
  } else {
    push(c.createdAt, 'CRM', 'CREATED', 'Company created in CRM', `Source: ${sourceLabel(c.source)}`, null, 'success')
  }

  data.datacenter.cases
    .filter(
      (x) =>
        x.aCompanyId === c.id ||
        (x.b.kind === 'COMPANY' && x.b.companyId === c.id) ||
        (x.decision?.result && (x.decision.result.companyId === c.id || x.decision.result.createdCompanyId === c.id))
    )
    .forEach((x) => {
      const route = `/data-center/duplicates?case=${x.id}`
      push(x.createdAt, 'DISCOVERY', 'REVIEW_OPEN', `Duplicate review ${x.id} opened`, x.evidence.filter((e) => e.level !== 'differs').map((e) => e.label).join(' · '), { kind: 'CASE', id: x.id, route }, 'warning')
      if (x.decision) {
        push(x.decision.at, 'DISCOVERY', 'REVIEW_DONE', `Duplicate review ${x.id}: ${x.decision.action.replace('_', ' ').toLowerCase()}`, x.decision.note, { kind: 'CASE', id: x.id, route }, 'success')
      }
    })

  ;(c.history ?? []).forEach((h) => {
    if (/^Created from/.test(h.event) || h.event === 'Status changed') return
    push(
      h.at,
      'CRM',
      'EDIT',
      h.event,
      (h.changes ?? []).map((x) => `${x.field}: ${x.before ?? '—'} → ${x.after ?? '—'}`).join(' · '),
      null,
      /DO_NOT_CONTACT|LOST/.test(JSON.stringify(h.changes ?? '')) ? 'danger' : ''
    )
  })

  data.crm.activities
    .filter((a) => a.companyId === c.id && a.type !== 'STATUS')
    .forEach((a) => {
      const category: TimelineCategory = a.type === 'CONTACT' ? 'CRM' : a.type === 'TRADE' ? 'TRADE' : a.type === 'AI' ? 'AI' : 'CRM'
      const ref = a.ref
        ? a.ref.kind === 'CONTACT'
          ? { kind: 'CONTACT', id: a.ref.id, route: `/crm/contacts?keyword=${encodeURIComponent(String(a.ref.id))}` }
          : a.ref.kind === 'COMPANY'
            ? { kind: 'COMPANY', id: a.ref.id, route: `/crm/companies/${a.ref.id}` }
            : null
        : null
      push(a.at, category, a.type, a.title, a.detail, ref)
    })

  data.crm.contacts
    .filter((x) => x.companyId === c.id)
    .forEach((x) => {
      if (data.crm.activities.some((a) => a.ref?.id === x.id && a.type === 'CONTACT')) return
      push(x.createdAt, 'CRM', 'CONTACT', `Contact added: ${x.fullName}`, `${x.jobTitle ?? '—'} · ${CONTACT_SOURCE_LABEL[x.source] ?? x.source}`, { kind: 'CONTACT', id: x.id, route: `/crm/contacts?keyword=${encodeURIComponent(x.id)}` })
    })

  data.emails
    .filter((e) => e.companyId === c.id)
    .forEach((e) => {
      if (e.direction === 'OUTBOUND') {
        push(
          e.at,
          'EMAIL',
          e.smtpStatus === 'ACCEPTED' ? 'ACCEPTED' : 'FAILED',
          e.smtpStatus === 'ACCEPTED' ? 'Email accepted by SMTP (not proof of delivery)' : 'Email send failed',
          `${e.subject ?? '(no subject)'}${e.to ? ` · to ${e.to}` : ''}`,
          { kind: 'EMAIL', id: e.id, route: e.jobId ? `/email/sent?job=${e.jobId}` : '/email/sent' },
          e.smtpStatus === 'ACCEPTED' ? '' : 'danger'
        )
        if (e.bounced) push(e.at + 3_600_000, 'EMAIL', 'BOUNCED', 'Bounce received', e.to, { kind: 'EMAIL', id: e.id, route: '/email/sent' }, 'danger')
      } else if (e.kind === 'AUTO_REPLY') {
        push(e.at, 'EMAIL', 'AUTO_REPLY', 'Auto-reply received (not counted as a reply)', e.subject, { kind: 'EMAIL', id: e.id, route: `/email/inbox?id=${e.id}` })
      } else if (e.kind === 'BOUNCE') {
        push(e.at, 'EMAIL', 'BOUNCED', 'Bounce notification received', e.bouncedAddress ?? e.subject, { kind: 'EMAIL', id: e.id, route: `/email/inbox?id=${e.id}` }, 'danger')
      } else {
        push(e.at, 'EMAIL', 'REPLIED', `Customer reply received${e.handled ? '' : ' — pending manual handling'}`, `${e.subject ?? ''}${e.from ? ` · from ${e.from}` : ''}`, { kind: 'EMAIL', id: e.id, route: `/email/inbox?id=${e.id}` }, 'warning')
      }
    })

  data.tasks
    .filter((t) => t.companyId === c.id)
    .forEach((t) => {
      push(
        t.dueAt,
        'FOLLOWUP',
        'TASK',
        `Follow-up ${t.state && t.state !== 'PENDING' ? t.state.toLowerCase() : 'due'}: ${t.type}`,
        t.stopReason ?? t.contact,
        { kind: 'TASK', id: t.id, route: '/followup/today' },
        t.state === 'CANCELLED' ? 'danger' : t.state === 'PAUSED' ? 'warning' : ''
      )
    })

  data.crm.trades
    .filter((t) => t.companyId === c.id)
    .forEach((t) =>
      push(
        Date.parse(t.shipmentDate),
        'TRADE',
        'SHIPMENT',
        `Import shipment · HS ${t.hsCode}`,
        `${t.description ?? ''} · from ${t.exporter ?? '—'}${t.value != null ? ` · ${t.value.toLocaleString('en-US')} ${t.currency ?? ''}` : ' · value unknown'}`,
        { kind: 'TRADE', id: t.id, route: `/crm/trade-records?keyword=${t.id}` },
        t.pcbRelevance === 'PCB_HS' ? 'success' : ''
      )
    )

  data.crm.analyses
    .filter((a) => a.companyId === c.id)
    .forEach((a) =>
      push(
        a.createdAt,
        'AI',
        'ANALYSIS',
        `AI analysis ${a.id} · score ${a.score.total} (${a.confidence} confidence)`,
        `${a.score.knownWeight}/100 weight known · demo fixture`,
        { kind: 'AI', id: a.id, route: `/crm/companies/${c.id}?tab=ai-analysis` }
      )
    )

  data.crm.activities
    .filter((a) => a.companyId === c.id && a.type === 'STATUS')
    .forEach((a) => push(a.at, 'SALES', 'STATUS', a.title, a.detail, null, /WON/.test(a.title) ? 'success' : /LOST|DO_NOT/.test(a.title) ? 'danger' : ''))

  if (c.archivedAt) {
    push(c.archivedAt, 'CRM', 'ARCHIVED', c.mergedInto ? `Archived — merged into #${c.mergedInto}` : 'Company archived', c.archiveReason ?? c.archivedBy ?? null, c.mergedInto ? { kind: 'COMPANY', id: c.mergedInto, route: `/crm/companies/${c.mergedInto}` } : null, 'danger')
  }

  return events.sort((a, b) => b.at - a.at)
}

export function timelineView(data: MockData, c: MockCompany, category?: string): CompanyTimeline {
  const all = timelineOf(data, c)
  const counts = new Map<TimelineCategory, number>()
  all.forEach((e) => counts.set(e.category, (counts.get(e.category) ?? 0) + 1))
  const records = category ? all.filter((e) => e.category === category) : all
  return {
    records,
    categories: TIMELINE_CATEGORIES.map((key) => ({ key, label: CATEGORY_LABEL[key], count: counts.get(key) ?? 0 })),
    stage: stageOf(c)
  }
}

// ---------------------------------------------------------------- company emails / sources

export function emailHistoryOf(data: MockData, c: MockCompany): CompanyEmailHistory {
  const rows: CompanyEmailRow[] = data.emails
    .filter((e) => e.companyId === c.id)
    .map((e) =>
      e.direction === 'OUTBOUND'
        ? { id: e.id, companyId: e.companyId, direction: 'OUTBOUND' as const, subject: e.subject ?? null, to: e.to ?? null, from: null, at: e.at, smtpStatus: e.smtpStatus, bounced: e.bounced, jobId: e.jobId ?? null }
        : { id: e.id, companyId: e.companyId, direction: 'INBOUND' as const, subject: e.subject ?? null, to: null, from: e.from ?? null, at: e.at, kind: e.kind ?? 'REPLY', handled: e.handled }
    )
    .sort((a, b) => b.at - a.at)
  const out = rows.filter((e) => e.direction === 'OUTBOUND')
  const replies = rows.filter((e) => e.direction === 'INBOUND' && (!e.kind || e.kind === 'REPLY'))
  return {
    records: rows,
    summary: {
      sent: out.length,
      accepted: out.filter((e) => e.smtpStatus === 'ACCEPTED').length,
      failed: out.filter((e) => e.smtpStatus !== 'ACCEPTED').length,
      bounced: out.filter((e) => e.bounced).length,
      replies: replies.length,
      pendingReplies: replies.filter((e) => !e.handled).length,
      delivered: null
    }
  }
}

export function sourcesOf(data: MockData, c: MockCompany): CompanySources {
  const raws = data.leadgen.raws.filter(
    (r) => r.companyId === c.id || (c.rawIds ?? []).includes(r.id) || (c.extraSources ?? []).some((s) => s.rawId === r.id)
  )
  const rows: CompanySourceRow[] = raws.map((r) => {
    const how = (c.extraSources ?? []).find((s) => s.rawId === r.id)
    return {
      rawId: r.id,
      sourceType: r.sourceType as SourceType,
      sourceLabel: sourceLabel(r.sourceType),
      provider: r.provider,
      sourceUrl: r.sourceUrl,
      providerRecordId: r.providerRecordId,
      collectedAt: r.collectedAt,
      licenseBasis: r.licenseBasis,
      link: how ? how.how : (c.rawIds ?? []).includes(r.id) ? 'created this company' : 'imported',
      taskId: r.taskId,
      importId: r.importId ?? null,
      status: r.processingStatus
    }
  })
  ;(c.extraSources ?? [])
    .filter((s) => s.companyId)
    .forEach((s) =>
      rows.push({
        rawId: null,
        sourceType: s.source as SourceType,
        sourceLabel: sourceLabel(s.source),
        provider: null,
        sourceUrl: null,
        providerRecordId: null,
        collectedAt: s.at,
        licenseBasis: null,
        link: `merged from company #${s.companyId}`,
        taskId: null,
        importId: null,
        status: null,
        mergedCompanyId: s.companyId
      })
    )
  return { records: rows, seedOnly: !raws.length, primary: { source: c.source, label: sourceLabel(c.source) } }
}

export function tradeSummaryOf(rows: CompanyTradePage['records']): CompanyTradePage['summary'] {
  const byCur: Record<string, number> = {}
  rows.filter((t) => t.value != null).forEach((t) => {
    const cur = t.currency ?? '—'
    byCur[cur] = (byCur[cur] ?? 0) + (t.value ?? 0)
  })
  const pcb = rows.filter((t) => t.pcbRelevance === 'PCB_HS')
  return {
    total: rows.length,
    pcbHs: pcb.length,
    lastPcb: pcb.length ? pcb.map((t) => t.shipmentDate).sort().pop() ?? null : null,
    valueByCurrency: byCur,
    unknownValue: rows.filter((t) => t.value == null).length
  }
}

export function tradeRowsOf(data: MockData, companyId: number): CompanyTradePage['records'] {
  return data.crm.trades.filter((t) => t.companyId === companyId).map((t) => tradeView(data, t))
}

export function detailOf(data: MockData, c: MockCompany): CompanyDetail {
  return { ...companyView(data, c), stage: stageOf(c) }
}

export function analysesOf(data: MockData, companyId: number): CompanyAnalysis[] {
  return data.crm.analyses
    .filter((a) => a.companyId === companyId)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((a) => ({ ...a }) as CompanyAnalysis)
}

/** Newest analysis of a company (used by the Overview / AI tabs). */
export function latestAnalysis(data: MockData, companyId: number): MockAnalysis | undefined {
  return data.crm.analyses.filter((a) => a.companyId === companyId).sort((a, b) => b.createdAt - a.createdAt)[0]
}

/** Contactability of one contact id, for the company contacts tab badges. */
export function contactabilityById(data: MockData, contactId: string): Contactability | null {
  const x = data.crm.contacts.find((y) => y.id === contactId)
  return x ? contactability(data, x) : null
}

/** Task rows of a company (prototype GET /followups?companyId=). */
export function followupsOf(data: MockData, companyId: number): (MockTask & { state: string })[] {
  return data.tasks
    .filter((t) => t.companyId === companyId)
    .map((t) => ({ ...t, state: t.state ?? 'PENDING' }))
    .sort((a, b) => a.dueAt - b.dueAt)
}

/** Demo "today" helper re-used by the pages (start of day). */
export const todayStart = (now: number = Date.now()): number => sod(now)
