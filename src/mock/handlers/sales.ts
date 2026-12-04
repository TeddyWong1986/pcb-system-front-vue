/**
 * T16 Sales handlers (port of prototype mock-sales.js — opportunities, RFQs, quotations).
 * DEV mock mode only.
 *
 * Business rules carried over (PRD R-15/R-16, ui/TASKS.md #45–#48):
 * - Opportunity / RFQ / quotation states are prototype candidates (TBD-18).
 * - Quotations are record keeping only: unit price × quantity, no PCB cost formula (P2).
 * - Amounts in different currencies are never added together (`byCur` groups per currency).
 * - EXPIRED is derived from validUntil at read time, never stored (TBD-18).
 * - One RFQ per source email; creating an RFQ marks the email handled and advances the
 *   opportunity stage; sending a quotation advances RFQ → QUOTED and the opportunity;
 *   accepting one suggests marking the opportunity won.
 *
 * Real backend: the same routes on the server.
 */
import type { MockRouter, MockRequest } from '../adapter'
import type {
  Currency,
  OpportunityStage,
  QuotationStatus,
  RfqStatus,
  SalesStageStat
} from '@/types'
import type { MockCompany, MockData, MockOpportunity, MockQuotation, MockRfq, MockSalesEvent } from '../types'
import { getMockDb } from '../db'
import { DAY, fail, ok, paginate, pad, sod, toInt } from '../util'
import { addActivity, anyCompany } from '../crm'
import { analyzeText } from './email'
import { currencyOf, seedSales, specText } from '../seed/sales'
import { visible } from '../state'

type Db = MockData

export const SALES_STAGES: OpportunityStage[] = [
  'NEW_LEAD',
  'CONTACTED',
  'REPLIED',
  'QUALIFIED',
  'RFQ_RECEIVED',
  'QUOTATION_SENT',
  'SAMPLE_REQUESTED',
  'SAMPLE_SENT',
  'NEGOTIATION',
  'WON',
  'LOST'
]

export const STAGE_LABEL: Record<OpportunityStage, string> = {
  NEW_LEAD: 'New Lead',
  CONTACTED: 'Contacted',
  REPLIED: 'Replied',
  QUALIFIED: 'Qualified',
  RFQ_RECEIVED: 'RFQ Received',
  QUOTATION_SENT: 'Quotation Sent',
  SAMPLE_REQUESTED: 'Sample Requested',
  SAMPLE_SENT: 'Sample Sent',
  NEGOTIATION: 'Negotiation',
  WON: 'Won',
  LOST: 'Lost'
}

const CURRENCIES: Currency[] = ['USD', 'EUR', 'GBP', 'CNY', 'JPY']
const RFQ_STATUSES: RfqStatus[] = ['NEW', 'REVIEWING', 'QUOTED', 'WON', 'LOST', 'CANCELLED']
const QT_STATUSES: QuotationStatus[] = ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED']

const db = (): MockData => getMockDb().data
const bump = (): void => getMockDb().bump()

/** Merge query + body (prototype sends everything in params; the Vue client sends a body). */
function payload(req: MockRequest): Record<string, unknown> {
  const body = req.body !== null && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {}
  return { ...req.query, ...body }
}

function one(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim() : ''
}

function sortRows<T>(rows: T[], sort: string, fallback: string): T[] {
  const spec = sort || fallback
  if (!spec) return rows
  const [key, dir] = spec.split(',')
  const sign = dir === 'desc' ? -1 : 1
  return rows.slice().sort((a, b) => {
    const x = (a as unknown as Record<string, unknown>)[key]
    const y = (b as unknown as Record<string, unknown>)[key]
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    const xs = typeof x === 'string' ? x.toLowerCase() : x
    const ys = typeof y === 'string' ? y.toLowerCase() : y
    return (xs > ys ? 1 : xs < ys ? -1 : 0) * sign
  })
}

const isStr = (v: unknown): v is string => typeof v === 'string'

function hasKeyword(q: Record<string, unknown>, ...values: (string | null | undefined)[]): boolean {
  const kw = one(q.keyword).toLowerCase()
  if (!kw) return true
  return values.some((v) => !!v && v.toLowerCase().includes(kw))
}

/** Sum values per currency — different currencies are never added together (prototype `byCur`). */
export function byCurrency(rows: { value?: number | null; totalAmount?: number | null; currency?: string | null }[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of rows) {
    if (r.value == null && r.totalAmount == null) continue
    const k = r.currency ?? 'USD'
    out[k] = Math.round(((out[k] ?? 0) + (r.value ?? r.totalAmount ?? 0)) * 100) / 100
  }
  return out
}

// ------------------------------------------------------------------ validation helpers

function dateField(value: unknown, label: string, optional: boolean): string | null {
  if (value == null || value === '') {
    if (optional) return null
    throw fail(400, `${label} is required`)
  }
  if (!isStr(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(new Date(`${value}T00:00:00`).getTime())) {
    throw fail(400, `${label} must be a date (YYYY-MM-DD)`)
  }
  return value
}

function moneyField(value: unknown, label: string, optional: boolean): number | null {
  if (value == null || value === '') {
    if (optional) return null
    throw fail(400, `${label} is required`)
  }
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n < 0) throw fail(400, `${label} must be a positive number`)
  if (n > 1e10) throw fail(400, `${label} is too large`)
  return Math.round(n * 100) / 100
}

function intField(value: unknown, label: string, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(n) || n < min || n > max) {
    throw fail(400, `${label} must be a whole number ${min}–${max.toLocaleString('en-US')}`)
  }
  return n
}

function currencyField(value: unknown): Currency {
  if (!isStr(value) || !CURRENCIES.includes(value as Currency)) throw fail(400, 'Select a currency')
  return value as Currency
}

function contactOf(data: Db, id: unknown, companyId: number): string | null {
  if (id === null || id === undefined || id === '') return null
  const x = data.crm.contacts.find((c) => c.id === String(id))
  if (!x || x.companyId !== companyId) throw fail(400, 'The contact does not belong to this company')
  return x.id
}

function hist(o: { history?: MockSalesEvent[] }, event: string, detail?: string | null, by = 'Owner'): void {
  ;(o.history ??= []).push({ at: Date.now(), event, detail: detail ?? null, by })
}

// ------------------------------------------------------------------ views

/** EXPIRED is derived when validUntil has passed — never stored (TBD-18). */
export function quotationStatus(q: MockQuotation): QuotationStatus {
  return q.status === 'SENT' && q.validUntil && new Date(`${q.validUntil}T23:59:59`).getTime() < Date.now()
    ? 'EXPIRED'
    : q.status
}

function oppView(data: Db, o: MockOpportunity): Omit<MockOpportunity, 'history'> & {
  history?: never
  companyName: string
  companyArchived: boolean
  grade: MockCompany['leadGrade']
  countryCode: string | null
  leadStatus: string | null
  contactName: string | null
  stageLabel: string
  lastActivityAt: number | null
  rfqs: number
  quotes: number
} {
  const c = anyCompany(data, o.companyId)
  const x = o.contactId ? data.crm.contacts.find((k) => k.id === o.contactId) : undefined
  const acts = data.crm.activities.filter((a) => a.companyId === o.companyId).map((a) => a.at)
  const ems = data.emails.filter((e) => e.companyId === o.companyId).map((e) => e.at)
  return {
    id: o.id,
    companyId: o.companyId,
    contactId: o.contactId,
    name: o.name,
    value: o.value,
    currency: o.currency,
    stage: o.stage,
    expectedCloseDate: o.expectedCloseDate,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    closedAt: o.closedAt,
    lostReason: o.lostReason,
    version: o.version,
    companyName: c ? c.companyName : `#${o.companyId}`,
    companyArchived: !data.companies.some((k) => k.id === o.companyId),
    grade: c ? c.leadGrade : null,
    countryCode: c ? c.countryCode : null,
    leadStatus: c ? c.leadStatus : null,
    contactName: x ? x.fullName : null,
    stageLabel: STAGE_LABEL[o.stage],
    lastActivityAt: Math.max(o.updatedAt, ...acts, ...ems) || null,
    rfqs: data.sales.rfqs.filter((r) => r.opportunityId === o.id).length,
    quotes: data.sales.quotes.filter((q) => q.opportunityId === o.id).length
  }
}

function rfqView(data: Db, r: MockRfq): Omit<MockRfq, 'history'> & {
  history?: never
  companyName: string
  contactName: string | null
  specText: string
  opportunityName: string | null
  quotes: string[]
} {
  const c = anyCompany(data, r.companyId)
  const x = r.contactId ? data.crm.contacts.find((k) => k.id === r.contactId) : undefined
  const o = data.sales.opps.find((y) => y.id === r.opportunityId)
  return {
    id: r.id,
    companyId: r.companyId,
    contactId: r.contactId,
    opportunityId: r.opportunityId,
    product: r.product,
    spec: r.spec,
    quantity: r.quantity,
    deliveryDate: r.deliveryDate,
    status: r.status,
    receivedAt: r.receivedAt,
    sourceEmailId: r.sourceEmailId,
    note: r.note,
    companyName: c ? c.companyName : `#${r.companyId}`,
    contactName: x ? x.fullName : null,
    specText: specText(r.spec),
    opportunityName: o ? o.name : null,
    quotes: data.sales.quotes.filter((q) => q.rfqId === r.id).map((q) => q.id)
  }
}

function qtView(data: Db, q: MockQuotation): Omit<MockQuotation, 'history'> & {
  history?: never
  status: QuotationStatus
  storedStatus: QuotationStatus
  customer: string
} {
  const c = anyCompany(data, q.companyId)
  return {
    id: q.id,
    rfqId: q.rfqId,
    companyId: q.companyId,
    opportunityId: q.opportunityId,
    product: q.product,
    quantity: q.quantity,
    unitPrice: q.unitPrice,
    currency: q.currency,
    totalAmount: q.totalAmount,
    validUntil: q.validUntil,
    status: quotationStatus(q),
    sentAt: q.sentAt,
    jobId: q.jobId,
    createdAt: q.createdAt,
    note: q.note,
    version: q.version,
    storedStatus: q.status,
    customer: c ? c.companyName : `#${q.companyId}`
  }
}

// ------------------------------------------------------------------ opportunities

const getOpp = (data: Db, id: string): MockOpportunity => {
  const o = data.sales.opps.find((x) => x.id === id)
  if (!o) throw fail(404, `Opportunity ${id} not found`)
  return o
}

function oppFields(data: Db, q: Record<string, unknown>, o: MockOpportunity | null): Partial<MockOpportunity> {
  const f: Partial<MockOpportunity> = {}
  if (!o || q.name !== undefined) {
    f.name = one(q.name)
    if (!f.name) throw fail(400, 'Opportunity name is required')
    if (f.name.length > 150) throw fail(400, 'Name is limited to 150 characters')
  }
  if (!o || q.value !== undefined) f.value = moneyField(q.value, 'Estimated value', true)
  if (!o || q.currency !== undefined) f.currency = currencyField(q.currency)
  if (!o || q.expectedCloseDate !== undefined) f.expectedCloseDate = dateField(q.expectedCloseDate, 'Expected close date', true)
  if (q.contactId !== undefined) f.contactId = contactOf(data, q.contactId, o ? o.companyId : toInt(q.companyId, 0))
  return f
}

export function registerSalesHandlers(router: MockRouter): void {
  // ---- opportunities -------------------------------------------------

  router.register('GET', /^\/opportunities$/, (req) => {
    const data = db()
    const q = req.query
    let all = visible(data.sales.opps).map((o) => oppView(data, o))
    if (one(q.includeArchived) !== '1') all = all.filter((o) => !o.companyArchived)
    let rows = all.filter((o) => hasKeyword(q, o.id, o.name, o.companyName, o.contactName))
    if (q.stage) rows = rows.filter((o) => o.stage === q.stage)
    if (q.currency) rows = rows.filter((o) => o.currency === q.currency)
    if (q.companyId) rows = rows.filter((o) => o.companyId === toInt(q.companyId, -1))
    const stats: SalesStageStat[] = SALES_STAGES.map((s) => {
      const rs = rows.filter((o) => o.stage === s)
      return { stage: s, label: STAGE_LABEL[s], count: rs.length, valueByCurrency: byCurrency(rs), unvalued: rs.filter((o) => o.value == null).length }
    })
    const open = rows.filter((o) => o.stage !== 'WON' && o.stage !== 'LOST')
    return ok({
      ...paginate(sortRows(rows, one(q.sort), 'lastActivityAt,desc'), q.page, q.size),
      stats,
      stages: SALES_STAGES.map((s) => ({ key: s, label: STAGE_LABEL[s] })),
      pipelineByCurrency: byCurrency(open),
      wonByCurrency: byCurrency(rows.filter((o) => o.stage === 'WON')),
      currencies: CURRENCIES
    })
  })

  router.register('GET', /^\/opportunities\/(OPP-\d+)$/, (req) => {
    const data = db()
    const o = getOpp(data, req.params[0])
    return ok({
      ...oppView(data, o),
      history: o.history.slice(),
      rfqList: data.sales.rfqs.filter((r) => r.opportunityId === o.id).map((r) => rfqView(data, r)),
      quoteList: data.sales.quotes.filter((x) => x.opportunityId === o.id).map((x) => qtView(data, x))
    })
  })

  router.register('POST', /^\/opportunities$/, (req) => {
    const data = db()
    const q = payload(req)
    const c = data.companies.find((k) => k.id === toInt(q.companyId, 0))
    if (!c) throw fail(400, 'Select an active company')
    if (c.leadStatus === 'DO_NOT_CONTACT') throw fail(409, 'Company is DO_NOT_CONTACT')
    const f = oppFields(data, q, null)
    const st = SALES_STAGES.includes(q.stage as OpportunityStage) ? (q.stage as OpportunityStage) : 'NEW_LEAD'
    if (st === 'WON' || st === 'LOST') throw fail(400, 'New opportunities start in an open stage')
    const o: MockOpportunity = {
      id: `OPP-${pad(++data.seq.OPP, 4)}`,
      companyId: c.id,
      contactId: f.contactId ?? null,
      name: f.name ?? '',
      value: f.value ?? null,
      currency: f.currency ?? 'USD',
      stage: st,
      expectedCloseDate: f.expectedCloseDate ?? null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      closedAt: null,
      lostReason: null,
      version: 1,
      history: []
    }
    hist(o, 'Created', `Stage ${STAGE_LABEL[st]}`)
    data.sales.opps.push(o)
    addActivity(data, c.id, 'SALES', 'Opportunity created', o.name)
    bump()
    return ok(oppView(data, o))
  })

  router.register('PUT', /^\/opportunities\/(OPP-\d+)$/, (req) => {
    const data = db()
    const q = payload(req)
    const o = getOpp(data, req.params[0])
    if (q.version != null && toInt(q.version, -1) !== o.version) {
      throw fail(409, `Opportunity was changed (now v${o.version}) — reload and try again`)
    }
    if (!data.companies.some((k) => k.id === o.companyId)) {
      throw fail(409, 'Company is archived — opportunity is read-only')
    }
    const f = oppFields(data, q, o)
    const changes: string[] = []
    for (const k of Object.keys(f) as (keyof MockOpportunity)[]) {
      if (String(o[k] ?? '') !== String(f[k] ?? '')) {
        changes.push(`${k}: ${String(o[k] ?? '—')} → ${String(f[k] ?? '—')}`)
        ;(o as unknown as Record<string, unknown>)[k] = f[k]
      }
    }
    if (q.stage && q.stage !== o.stage) {
      if (!SALES_STAGES.includes(q.stage as OpportunityStage)) throw fail(400, 'Unknown stage')
      const to = q.stage as OpportunityStage
      const from = o.stage
      const reason = one(q.reason)
      if (to === 'LOST') {
        if (reason.length < 3) throw fail(400, 'A reason is required to mark an opportunity as lost')
        o.lostReason = reason
      }
      if ((from === 'WON' || from === 'LOST') && to !== 'WON' && to !== 'LOST' && reason.length < 3) {
        throw fail(400, 'Re-opening a closed opportunity needs a reason')
      }
      if (to === 'WON' && o.value == null) throw fail(400, 'Enter the won value before marking the opportunity as won')
      o.stage = to
      o.closedAt = to === 'WON' || to === 'LOST' ? Date.now() : null
      if (to !== 'LOST') o.lostReason = null
      changes.push(`stage: ${STAGE_LABEL[from]} → ${STAGE_LABEL[to]}`)
      addActivity(
        data,
        o.companyId,
        'SALES',
        `Opportunity ${STAGE_LABEL[from]} → ${STAGE_LABEL[to]}`,
        `${o.name}${o.lostReason && to === 'LOST' ? ` — ${o.lostReason}` : ''}`
      )
    }
    if (!changes.length) return ok({ ...oppView(data, o), changed: [] })
    o.version++
    o.updatedAt = Date.now()
    hist(o, 'Updated', `${changes.join('; ')}${one(q.reason) ? ` — ${one(q.reason)}` : ''}`)
    bump()
    return ok({ ...oppView(data, o), changed: changes })
  })

  // ---- RFQ -----------------------------------------------------------

  const getRfq = (data: Db, id: string): MockRfq => {
    const r = data.sales.rfqs.find((x) => x.id === id)
    if (!r) throw fail(404, `RFQ ${id} not found`)
    return r
  }

  function rfqFields(q: Record<string, unknown>, r: MockRfq | null): Partial<MockRfq> {
    const f: Partial<MockRfq> = {}
    if (!r || q.product !== undefined) {
      if (q.product !== 'PCB' && q.product !== 'PCBA' && q.product !== 'PCB + PCBA') {
        throw fail(400, 'Product must be PCB, PCBA or PCB + PCBA')
      }
      f.product = q.product
    }
    if (!r || q.quantity !== undefined) f.quantity = intField(q.quantity, 'Quantity', 1, 10_000_000)
    if (!r || q.deliveryDate !== undefined) f.deliveryDate = dateField(q.deliveryDate, 'Delivery date', true)
    if (!r || q.spec !== undefined) {
      const s = (q.spec ?? {}) as Record<string, unknown>
      const layers = s.layers === '' || s.layers == null ? null : intField(s.layers, 'Layers', 1, 64)
      const cut = (v: unknown, n: number): string | null => one(v).slice(0, n) || null
      f.spec = {
        layers,
        material: cut(s.material, 40),
        thickness: cut(s.thickness, 20),
        copper: cut(s.copper, 20),
        finish: cut(s.finish, 40),
        size: cut(s.size, 40),
        minTrace: cut(s.minTrace, 20)
      }
    }
    if (q.note !== undefined) f.note = one(q.note).slice(0, 500) || null
    return f
  }

  router.register('GET', /^\/rfqs$/, (req) => {
    const data = db()
    const q = req.query
    let rows = visible(data.sales.rfqs)
      .map((r) => rfqView(data, r))
      .filter((r) => hasKeyword(q, r.id, r.companyName, r.contactName, r.specText))
    if (q.status) rows = rows.filter((r) => r.status === q.status)
    if (q.companyId) rows = rows.filter((r) => r.companyId === toInt(q.companyId, -1))
    const all = visible(data.sales.rfqs)
    const stats: Record<string, number> = { total: all.length }
    for (const s of RFQ_STATUSES) stats[s] = all.filter((r) => r.status === s).length
    return ok({
      ...paginate(sortRows(rows, one(q.sort), 'receivedAt,desc'), q.page, q.size),
      stats,
      statuses: RFQ_STATUSES
    })
  })

  router.register('GET', /^\/rfqs\/prefill$/, (req) => {
    const data = db()
    const e = data.emails.find((x) => x.id === toInt(req.query.fromEmail, 0))
    if (!e) throw fail(404, `Email #${String(req.query.fromEmail)} not found`)
    if (e.direction !== 'INBOUND') throw fail(400, 'Only inbound emails can prefill an RFQ')
    if (!e.companyId) throw fail(409, 'The email is not linked to a company — resolve the association in Inbox first')
    const a = analyzeText(e.body ?? '')
    const p = a.productRequirements ?? {}
    const qty = p.quantity ? Number(String(p.quantity).replace(/[^\d]/g, '')) || null : null
    const existing = data.sales.rfqs.find((r) => r.sourceEmailId === e.id)
    const op = data.sales.opps.find(
      (o) => o.companyId === e.companyId && o.stage !== 'WON' && o.stage !== 'LOST'
    )
    return ok({
      companyId: e.companyId,
      companyName: anyCompany(data, e.companyId)?.companyName ?? null,
      contactId: e.contactId ?? null,
      sourceEmailId: e.id,
      subject: e.subject ?? '',
      existing: existing ? existing.id : null,
      opportunityId: op ? op.id : null,
      product: /pcba|assembly/i.test(e.body ?? '') ? 'PCBA' : 'PCB',
      quantity: qty,
      spec: {
        layers: p.layers ? Number(String(p.layers).replace(/[^\d]/g, '')) || null : null,
        material: p.material ? String(p.material).toUpperCase() : null,
        thickness: p.thickness ?? null,
        finish: p.finish ?? null,
        size: p.size ?? null
      },
      deliveryText: p.delivery ?? null,
      rfqDetected: a.rfqDetected,
      note: `From email #${e.id}: “${(e.body ?? '').replace(/^\[DEMO\]\s*/, '').slice(0, 160)}”`,
      extractedBy: 'Rule-based keyword extraction (demo) — check every value'
    })
  })

  router.register('GET', /^\/rfqs\/(RFQ-\d+-\d+)$/, (req) => {
    const data = db()
    const r = getRfq(data, req.params[0])
    return ok({
      ...rfqView(data, r),
      history: r.history.slice(),
      quoteList: data.sales.quotes.filter((x) => x.rfqId === r.id).map((x) => qtView(data, x))
    })
  })

  router.register('POST', /^\/rfqs$/, (req) => {
    const data = db()
    const q = payload(req)
    const c = data.companies.find((k) => k.id === toInt(q.companyId, 0))
    if (!c) throw fail(400, 'Select an active company')
    const f = rfqFields(q, null)
    if (q.sourceEmailId) {
      const ex = data.sales.rfqs.find((r) => r.sourceEmailId === toInt(q.sourceEmailId, -1))
      if (ex) throw fail(409, `Email #${String(q.sourceEmailId)} already has ${ex.id}`)
    }
    const contactId = contactOf(data, q.contactId, c.id)
    let o = q.opportunityId ? getOpp(data, String(q.opportunityId)) : null
    if (o && o.companyId !== c.id) throw fail(400, 'The opportunity belongs to another company')
    if (!o && q.createOpportunity !== false) {
      o = {
        id: `OPP-${pad(++data.seq.OPP, 4)}`,
        companyId: c.id,
        contactId,
        name: `${f.product} RFQ · ${c.companyName.replace('[DEMO] ', '')}`,
        value: null,
        currency: 'USD',
        stage: 'RFQ_RECEIVED',
        expectedCloseDate: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        closedAt: null,
        lostReason: null,
        version: 1,
        history: []
      }
      hist(o, 'Created', 'From RFQ')
      data.sales.opps.push(o)
    }
    const srcEmail = q.sourceEmailId ? data.emails.find((e) => e.id === toInt(q.sourceEmailId, -1)) : undefined
    const r: MockRfq = {
      id: `RFQ-${new Date().getFullYear()}-${pad(++data.seq.RFQ, 4)}`,
      companyId: c.id,
      contactId,
      opportunityId: o ? o.id : null,
      product: f.product ?? 'PCB',
      spec: f.spec ?? { layers: null, material: null, thickness: null, copper: null, finish: null, size: null, minTrace: null },
      quantity: f.quantity ?? 0,
      deliveryDate: f.deliveryDate ?? null,
      status: 'NEW',
      receivedAt: srcEmail?.at ?? Date.now(),
      sourceEmailId: q.sourceEmailId ? toInt(q.sourceEmailId, 0) : null,
      note: f.note ?? null,
      history: []
    }
    hist(r, 'Received', q.sourceEmailId ? `Created from email #${q.sourceEmailId}` : 'Created manually')
    data.sales.rfqs.push(r)
    if (o && SALES_STAGES.indexOf(o.stage) < SALES_STAGES.indexOf('RFQ_RECEIVED') && o.stage !== 'WON' && o.stage !== 'LOST') {
      const from = o.stage
      o.stage = 'RFQ_RECEIVED'
      o.version++
      o.updatedAt = Date.now()
      hist(o, 'Stage changed', `${STAGE_LABEL[from]} → RFQ Received (${r.id})`, 'System')
    }
    if (r.sourceEmailId && srcEmail && srcEmail.direction === 'INBOUND') {
      srcEmail.rfqId = r.id
      if (!srcEmail.handled) {
        srcEmail.handled = true
        srcEmail.handledAt = Date.now()
        srcEmail.handledNote = `RFQ ${r.id} created`
      }
    }
    addActivity(data, c.id, 'SALES', `RFQ received ${r.id}`, `${r.product} · ${r.quantity} pcs`)
    bump()
    return ok(rfqView(data, r))
  })

  router.register('PUT', /^\/rfqs\/(RFQ-\d+-\d+)$/, (req) => {
    const data = db()
    const q = payload(req)
    const r = getRfq(data, req.params[0])
    if ((r.status === 'WON' || r.status === 'LOST' || r.status === 'CANCELLED') && q.status === undefined) {
      throw fail(409, 'Closed RFQs are read-only')
    }
    const f = rfqFields(q, r)
    const changes: string[] = []
    for (const k of Object.keys(f) as (keyof MockRfq)[]) {
      if (JSON.stringify(r[k]) !== JSON.stringify(f[k])) {
        changes.push(`status ${String(r.status)} → ${String(q.status)}`)
        ;(r as unknown as Record<string, unknown>)[k] = f[k]
      }
    }
    if (q.status && q.status !== r.status) {
      if (!RFQ_STATUSES.includes(q.status as RfqStatus)) throw fail(400, 'Unknown status')
      if ((q.status === 'LOST' || q.status === 'CANCELLED') && one(q.reason).length < 3) {
        throw fail(400, 'A reason is required')
      }
      changes.push(`status ${r.status} → ${String(q.status)}`)
      r.status = q.status as RfqStatus
    }
    if (changes.length) {
      hist(r, 'Updated', `${changes.join(', ')}${one(q.reason) ? ` — ${one(q.reason)}` : ''}`)
      bump()
    }
    return ok({ ...rfqView(data, r), changed: changes })
  })

  // ---- quotations ----------------------------------------------------

  const getQt = (data: Db, id: string): MockQuotation => {
    const x = data.sales.quotes.find((y) => y.id === id)
    if (!x) throw fail(404, `Quotation ${id} not found`)
    return x
  }

  function qtFields(q: Record<string, unknown>, x: MockQuotation | null): Partial<MockQuotation> {
    const f: Partial<MockQuotation> = {}
    if (!x || q.product !== undefined) {
      f.product = one(q.product)
      if (!f.product) throw fail(400, 'Product is required')
    }
    if (!x || q.quantity !== undefined) f.quantity = intField(q.quantity, 'Quantity', 1, 10_000_000)
    if (!x || q.unitPrice !== undefined) f.unitPrice = moneyField(q.unitPrice, 'Unit price', false) as number
    if (!x || q.currency !== undefined) f.currency = currencyField(q.currency)
    if (!x || q.validUntil !== undefined) {
      f.validUntil = dateField(q.validUntil, 'Valid until', false) as string
      if (sod(new Date(`${f.validUntil}T00:00:00`).getTime()) < sod(Date.now())) {
        throw fail(400, 'Valid until cannot be in the past')
      }
    }
    if (q.note !== undefined) f.note = one(q.note).slice(0, 500) || null
    return f
  }

  router.register('GET', /^\/quotations$/, (req) => {
    const data = db()
    const q = req.query
    let rows = visible(data.sales.quotes)
      .map((x) => qtView(data, x))
      .filter((x) => hasKeyword(q, x.id, x.customer, x.product, x.rfqId))
    if (q.status) rows = rows.filter((x) => x.status === q.status)
    if (q.currency) rows = rows.filter((x) => x.currency === q.currency)
    const all = visible(data.sales.quotes).map((x) => qtView(data, x))
    const stats: Record<string, number> = { total: all.length }
    for (const s of QT_STATUSES) stats[s] = all.filter((x) => x.status === s).length
    return ok({
      ...paginate(sortRows(rows, one(q.sort), 'createdAt,desc'), q.page, q.size),
      stats,
      statuses: QT_STATUSES,
      openByCurrency: byCurrency(all.filter((x) => x.status === 'SENT')),
      acceptedByCurrency: byCurrency(all.filter((x) => x.status === 'ACCEPTED')),
      currencies: CURRENCIES
    })
  })

  router.register('GET', /^\/quotations\/(QT-\d+-\d+)$/, (req) => {
    const data = db()
    const x = getQt(data, req.params[0])
    return ok({ ...qtView(data, x), history: x.history.slice() })
  })

  router.register('POST', /^\/quotations$/, (req) => {
    const data = db()
    const q = payload(req)
    const r = q.rfqId ? getRfq(data, String(q.rfqId)) : null
    const c = data.companies.find((k) => k.id === toInt(q.companyId, r ? r.companyId : 0))
    if (!c) throw fail(400, 'Select an active company or RFQ')
    if (r && (r.status === 'LOST' || r.status === 'CANCELLED' || r.status === 'WON')) {
      throw fail(409, `RFQ ${r.id} is ${r.status.toLowerCase()}`)
    }
    const f = qtFields(q, null)
    const x: MockQuotation = {
      id: `QT-${new Date().getFullYear()}-${pad(++data.seq.QT, 4)}`,
      rfqId: r ? r.id : null,
      companyId: c.id,
      opportunityId: r ? r.opportunityId : ((q.opportunityId as string) ?? null),
      product: f.product ?? '',
      quantity: f.quantity ?? 1,
      unitPrice: f.unitPrice ?? 0,
      currency: f.currency ?? 'USD',
      totalAmount: Math.round((f.unitPrice ?? 0) * (f.quantity ?? 0) * 100) / 100,
      validUntil: f.validUntil ?? '',
      status: 'DRAFT',
      sentAt: null,
      jobId: null,
      createdAt: Date.now(),
      note: f.note ?? null,
      version: 1,
      history: []
    }
    hist(x, 'Created', `${x.quantity} × ${x.unitPrice} ${x.currency} = ${x.totalAmount} ${x.currency}`)
    data.sales.quotes.push(x)
    bump()
    return ok(qtView(data, x))
  })

  router.register('PUT', /^\/quotations\/(QT-\d+-\d+)$/, (req) => {
    const data = db()
    const q = payload(req)
    const x = getQt(data, req.params[0])
    if (x.status !== 'DRAFT') throw fail(409, 'Only draft quotations can be edited — create a new revision instead')
    if (q.version != null && toInt(q.version, -1) !== x.version) throw fail(409, 'Quotation was changed — reload')
    const f = qtFields(q, x)
    Object.assign(x, f)
    x.totalAmount = Math.round(x.unitPrice * x.quantity * 100) / 100
    x.version++
    hist(x, 'Edited', `${x.quantity} × ${x.unitPrice} ${x.currency} = ${x.totalAmount}`)
    bump()
    return ok(qtView(data, x))
  })

  router.register('POST', /^\/quotations\/(QT-\d+-\d+)\/status$/, (req) => {
    const data = db()
    const q = payload(req)
    const x = getQt(data, req.params[0])
    const to = q.status as QuotationStatus
    const cur = quotationStatus(x)
    const allowed: Record<string, QuotationStatus[]> = {
      DRAFT: ['SENT', 'CANCELLED'],
      SENT: ['ACCEPTED', 'REJECTED', 'CANCELLED'],
      EXPIRED: ['ACCEPTED', 'REJECTED', 'CANCELLED']
    }
    if (!(allowed[cur] ?? []).includes(to)) {
      throw fail(409, `Cannot change a ${cur.toLowerCase()} quotation to ${String(to).toLowerCase()}`)
    }
    if (to === 'SENT') {
      if (q.jobId) {
        const j = data.email.jobs.find((y) => y.id === toInt(q.jobId, -1))
        if (!j || j.companyId !== x.companyId) throw fail(400, 'Send job does not belong to this customer')
        x.jobId = j.id
      } else if (one(q.note).length < 3) {
        throw fail(400, 'Describe how the quotation was sent (or send it by email from the system)')
      }
      x.sentAt = Date.now()
    }
    if ((to === 'REJECTED' || to === 'CANCELLED') && one(q.note).length < 3) throw fail(400, 'A reason is required')
    if (cur === 'EXPIRED' && to === 'ACCEPTED' && one(q.note).length < 3) {
      throw fail(400, 'The quotation has expired — record why it is accepted anyway')
    }
    x.status = to
    hist(
      x,
      ({ SENT: 'Marked sent', ACCEPTED: 'Accepted', REJECTED: 'Rejected', CANCELLED: 'Cancelled' } as Record<string, string>)[to] ?? 'Updated',
      `${x.jobId && to === 'SENT' ? `Email ${x.jobId} (queued — not proof of delivery)` : ''}${one(q.note) ? ` ${one(q.note)}` : ''}`
    )
    const o = x.opportunityId ? data.sales.opps.find((y) => y.id === x.opportunityId) : undefined
    let suggest: { opportunityId: string; stage: OpportunityStage; value: number; currency: Currency } | null = null
    if (o && to === 'SENT' && SALES_STAGES.indexOf(o.stage) < SALES_STAGES.indexOf('QUOTATION_SENT')) {
      const from = o.stage
      o.stage = 'QUOTATION_SENT'
      o.version++
      o.updatedAt = Date.now()
      hist(o, 'Stage changed', `${STAGE_LABEL[from]} → Quotation Sent (${x.id})`, 'System')
    }
    if (o && to === 'ACCEPTED' && o.stage !== 'WON') {
      suggest = { opportunityId: o.id, stage: 'WON', value: x.totalAmount, currency: x.currency }
    }
    const r = x.rfqId ? data.sales.rfqs.find((y) => y.id === x.rfqId) : undefined
    if (r && to === 'SENT' && (r.status === 'NEW' || r.status === 'REVIEWING')) {
      r.status = 'QUOTED'
      hist(r, 'Status changed', `→ QUOTED (${x.id})`, 'System')
    }
    addActivity(data, x.companyId, 'SALES', `Quotation ${x.id} ${to.toLowerCase()}`, `${x.totalAmount} ${x.currency}`)
    bump()
    return ok({ ...qtView(data, x), suggest })
  })
}

// Re-exported for tests / future pages; seedSales is applied by seed/index.ts.
export { currencyOf, seedSales }
