/**
 * T10: CRM mock handlers — companies, company detail and the company-scoped tabs.
 *
 * Port of prototype mock-crm.js endpoints. Registered BEFORE the core handlers so the full
 * `GET /companies` (filters, stats, archived switch) replaces the T03 search-only version.
 *
 * Business rules:
 * - REPLIED cannot be set by hand; LOST / NURTURE / DO_NOT_CONTACT need a reason (422 / 400).
 * - WON / LOST / DO_NOT_CONTACT cancel open follow-ups, NURTURE pauses them.
 * - Optimistic lock: a stale `version` answers 409 (two tabs editing the same company).
 * - Archive is a soft delete; merged companies cannot be restored (TBD-08).
 * - Contacts are never created without an active company, and emails are never guessed.
 */
import type { MockRequest, MockRouter } from '../adapter'
import type { CompanyRow, ContactPayload, LeadStatus } from '@/types'
import type { MockCompany, MockContact, MockData } from '../types'
import { getMockDb } from '../db'
import { visible } from '../state'
import { clean, fail, ok, paginate } from '../util'
import {
  CONTACT_SOURCE_LABEL,
  CRM_TITLES,
  MANUAL_EMAIL_STATUS,
  activeCompany,
  addActivity,
  analysesOf,
  applyStatus,
  cancelTasksOnArchive,
  companyView,
  contactView,
  decorateCrm,
  detailOf,
  emailHistoryOf,
  getCompany,
  isEmail,
  normSite,
  sourcesOf,
  syncCompany,
  timelineView,
  tradeRowsOf,
  tradeSummaryOf
} from '../crm'

const db = (): MockData => getMockDb().data
const bump = (): void => getMockDb().bump()

/** Query + JSON body merged (prototype sends everything in params; the Vue client sends a body). */
function payload(req: MockRequest): Record<string, unknown> {
  const body = req.body !== null && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {}
  return { ...req.query, ...body }
}

const flag = (v: unknown): boolean => v === true || v === '1' || v === 'true'

function nextCompanyId(data: MockData): number {
  return Math.max(2000, ...data.companies.map((c) => c.id), ...data.archived.map((c) => c.id)) + 1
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

// ---------------------------------------------------------------- companies

function listRows(data: MockData, q: Record<string, unknown>): CompanyRow[] {
  const archived = flag(q.archived)
  const base = visible(archived ? data.archived : data.companies)
  base.forEach((c) => {
    decorateCrm(c)
    if (!archived) syncCompany(data, c)
  })
  let rows = base.map((c) => companyView(data, c))
  const keyword = clean(q.keyword).toLowerCase()
  if (keyword) {
    rows = rows.filter(
      (r) =>
        r.companyName.toLowerCase().includes(keyword) ||
        (r.domain ?? '').toLowerCase().includes(keyword) ||
        (r.legalName ?? '').toLowerCase().includes(keyword) ||
        String(r.id).includes(keyword)
    )
  }
  const country = clean(q.country)
  if (country) rows = rows.filter((r) => r.countryCode === country)
  const industry = clean(q.industry)
  if (industry) rows = rows.filter((r) => r.industry === industry)
  const companyType = clean(q.companyType)
  if (companyType) rows = rows.filter((r) => r.companyType === companyType)
  const grade = clean(q.grade)
  if (grade) rows = rows.filter((r) => (grade === 'UNKNOWN' ? !r.leadGrade : r.leadGrade === grade))
  const status = clean(q.status)
  if (status) rows = rows.filter((r) => r.leadStatus === status)
  const source = clean(q.source)
  if (source) rows = rows.filter((r) => r.source === source)
  return rows
}

export function registerCrmHandlers(router: MockRouter): void {
  router.register('GET', /^\/companies$/, (req) => {
    const data = db()
    const rows = sortRows(listRows(data, req.query), clean(req.query.sort), 'companyName,asc')
    const active = visible(data.companies)
    const stats = {
      total: active.length,
      A: active.filter((c) => c.leadGrade === 'A').length,
      B: active.filter((c) => c.leadGrade === 'B').length,
      C: active.filter((c) => c.leadGrade === 'C').length,
      D: active.filter((c) => c.leadGrade === 'D').length,
      unknown: active.filter((c) => !c.leadGrade).length,
      archived: data.archived.length
    }
    return ok({ ...paginate(rows, req.query.page, req.query.size, 10), stats })
  })

  router.register('POST', /^\/companies$/, (req) => {
    const data = db()
    const q = payload(req)
    const name = clean(q.companyName)
    if (!name) throw fail(400, 'Company name is required')
    const countryCode = clean(q.countryCode)
    const known = data.companies.some((c) => c.countryCode === countryCode) || data.archived.some((c) => c.countryCode === countryCode)
    if (!countryCode || !known) throw fail(400, 'country must be a supported ISO code')
    if (!clean(q.sourceNote)) throw fail(400, 'A source / evidence note is required — facts must have a source')
    const site = normSite(q.website)
    if (!site.domain) throw fail(400, 'Website is required')
    const dup = data.companies.find((c) => c.domain === site.domain) ?? data.archived.find((c) => c.domain === site.domain)
    if (dup) throw fail(409, `Duplicate domain: ${site.domain} already belongs to #${dup.id} ${dup.companyName}`)

    const id = nextCompanyId(data)
    const nowIso = new Date().toISOString()
    const revenue = q.annualRevenue === '' || q.annualRevenue == null ? null : Number(q.annualRevenue)
    if (revenue != null && (!Number.isFinite(revenue) || revenue < 0)) throw fail(400, 'Annual revenue must be a positive number')
    if (revenue != null && !clean(q.revenueCurrency)) throw fail(400, 'Currency is required when annual revenue is set (no default currency)')
    const company: MockCompany = {
      id,
      companyName: name.startsWith('[DEMO]') ? name : `[DEMO] ${name}`,
      legalName: clean(q.legalName) || null,
      website: site.website ?? '',
      domain: site.domain,
      countryCode,
      countryName: data.companies.find((c) => c.countryCode === countryCode)?.countryName ?? countryCode,
      region: clean(q.region) || null,
      city: clean(q.city) || null,
      address: clean(q.address) || null,
      industry: clean(q.industry) || null,
      companyType: clean(q.companyType) || 'Other',
      employeeSize: clean(q.employeeSize) || null,
      annualRevenue: revenue,
      revenueCurrency: revenue == null ? null : clean(q.revenueCurrency),
      revenuePeriod: clean(q.revenuePeriod) || null,
      revenueSource: clean(q.sourceNote),
      products: clean(q.products) || null,
      description: clean(q.description) || null,
      pcbRelated: q.pcbRelated === true || q.pcbRelated === 'true' ? true : q.pcbRelated === false || q.pcbRelated === 'false' ? false : null,
      email: clean(q.email).toLowerCase() || null,
      phone: null,
      contacts: 0,
      leadGrade: null,
      leadStatus: 'NEW',
      source: 'MANUAL',
      createdAt: nowIso,
      updatedAt: nowIso,
      lastContactAt: null,
      nextFollowupAt: null,
      completeness: 60,
      version: 1,
      history: [{ at: Date.now(), event: 'Created manually' }],
      extraSources: []
    }
    decorateCrm(company)
    data.companies.unshift(company)
    addActivity(data, company.id, 'CRM', 'Company created manually', `Source note: ${clean(q.sourceNote)}`)
    bump()
    return ok(detailOf(data, company))
  })

  router.register('GET', /^\/companies\/(\d+)$/, (req) => {
    const data = db()
    const c = getCompany(data, req.params[0])
    if (data.companies.includes(c)) syncCompany(data, c)
    return ok(detailOf(data, c))
  })

  router.register('PUT', /^\/companies\/(\d+)$/, (req) => {
    const data = db()
    const q = payload(req)
    const id = req.params[0]
    const c = data.companies.find((x) => x.id === Number(id))
    if (!c) {
      if (data.archived.some((x) => x.id === Number(id))) throw fail(409, 'Company is archived — restore it before editing')
      throw fail(404, `Company #${id} not found`)
    }
    decorateCrm(c)
    if (q.version != null && Number(q.version) !== (c.version ?? 1)) {
      throw fail(409, `Version conflict — company #${id} was changed (now v${c.version}). Reload and try again.`)
    }
    const changes: { field: string; before: unknown; after: unknown }[] = []
    const set = (k: keyof MockCompany, v: unknown): void => {
      const before = (c as unknown as Record<string, unknown>)[k as string] ?? null
      if (String(before ?? '') !== String(v ?? '')) {
        changes.push({ field: k as string, before, after: v ?? null })
        ;(c as unknown as Record<string, unknown>)[k as string] = v ?? null
      }
    }
    const f = (q.fields !== null && typeof q.fields === 'object' ? q.fields : {}) as Record<string, unknown>
    let result: { stopped: number; stopState: 'CANCELLED' | 'PAUSED' | null } = { stopped: 0, stopState: null }

    if ('companyName' in f) {
      const n = clean(f.companyName)
      if (!n) throw fail(400, 'Company name is required')
      set('companyName', n)
    }
    if ('website' in f) {
      const s = normSite(f.website)
      if (s.domain && data.companies.some((x) => x.id !== c.id && x.domain === s.domain)) {
        throw fail(409, `Domain ${s.domain} already belongs to another company`)
      }
      set('website', s.website ?? '')
      set('domain', s.domain ?? '')
    }
    if ('countryCode' in f) {
      const code = clean(f.countryCode)
      const known = data.companies.some((x) => x.countryCode === code) || data.archived.some((x) => x.countryCode === code)
      if (!code || !known) throw fail(400, 'country must be a supported ISO code')
      set('countryCode', code)
      set('countryName', data.companies.find((x) => x.countryCode === code)?.countryName ?? code)
    }
    ;['legalName', 'region', 'city', 'address', 'industry', 'products', 'description', 'revenuePeriod'].forEach((k) => {
      if (k in f) set(k as keyof MockCompany, clean(f[k]) || null)
    })
    if ('companyType' in f) {
      const type = clean(f.companyType)
      const allowed = data.companies.map((x) => x.companyType)
      if (type && !allowed.includes(type)) throw fail(400, 'Unknown company type')
      set('companyType', type || null)
    }
    if ('employeeSize' in f) set('employeeSize', clean(f.employeeSize) || null)
    if ('pcbRelated' in f) {
      set('pcbRelated', f.pcbRelated === true || f.pcbRelated === 'true' ? true : f.pcbRelated === false || f.pcbRelated === 'false' ? false : null)
    }
    if ('annualRevenue' in f) {
      const raw = f.annualRevenue
      const v = raw === '' || raw == null ? null : Number(raw)
      if (v != null && (!Number.isFinite(v) || v < 0)) throw fail(400, 'Annual revenue must be a positive number')
      const cur = v == null ? null : clean(f.revenueCurrency) || c.revenueCurrency || null
      if (v != null && !cur) throw fail(400, 'Currency is required when annual revenue is set (no default currency)')
      set('annualRevenue', v)
      set('revenueCurrency', cur)
    }
    if ('leadGrade' in f) {
      const g = clean(f.leadGrade) || null
      if (g && !['A', 'B', 'C', 'D'].includes(g)) throw fail(400, 'Grade must be A, B, C, D or empty')
      if (String(c.leadGrade ?? '') !== String(g ?? '')) {
        if (!clean(q.reason)) throw fail(400, 'A reason is required for a manual grade override (scores come from Lead Scoring, TBD-16)')
        set('leadGrade', g)
      }
    }
    if (changes.length) {
      c.history = c.history ?? []
      c.history.push({ at: Date.now(), event: 'Edited by Owner', changes: changes.slice() })
    }
    const status = clean(q.leadStatus) as LeadStatus
    if (status && status !== c.leadStatus) result = applyStatus(data, c, status, clean(q.reason) || null, 'Owner')
    if (!changes.length && !status) {
      return ok({ ...detailOf(data, c), changes: [], stopped: 0, stopState: null })
    }
    c.version = (c.version ?? 1) + 1
    c.updatedAt = new Date().toISOString()
    syncCompany(data, c)
    bump()
    return ok({ ...detailOf(data, c), changes, stopped: result.stopped, stopState: result.stopState })
  })

  router.register('DELETE', /^\/companies\/(\d+)$/, (req) => {
    const data = db()
    const id = req.params[0]
    const c = data.companies.find((x) => x.id === Number(id))
    if (!c) {
      const archived = data.archived.some((x) => x.id === Number(id))
      throw fail(archived ? 409 : 404, archived ? 'Company is already archived' : 'Company not found')
    }
    decorateCrm(c)
    const stoppedTasks = cancelTasksOnArchive(data, c)
    data.companies.splice(data.companies.indexOf(c), 1)
    c.archivedAt = new Date().toISOString()
    c.archivedBy = 'Owner'
    c.archiveReason = clean(payload(req).reason) || null
    c.nextFollowupAt = null
    c.history = c.history ?? []
    c.history.push({ at: Date.now(), event: 'Archived by Owner' })
    data.archived.push(c)
    bump()
    return ok({ id: c.id, stoppedTasks })
  })

  router.register('POST', /^\/companies\/(\d+)\/restore$/, (req) => {
    const data = db()
    const id = req.params[0]
    const c = data.archived.find((x) => x.id === Number(id))
    if (!c) throw fail(404, 'Archived company not found')
    if (c.mergedInto) {
      throw fail(409, `This company was merged into #${c.mergedInto} by duplicate review — restoring a merged record is not supported (undo TBD-08)`)
    }
    if (c.domain && data.companies.some((x) => x.domain === c.domain)) {
      throw fail(409, `Domain ${c.domain} is now used by another company`)
    }
    data.archived.splice(data.archived.indexOf(c), 1)
    delete c.archivedAt
    delete c.archivedBy
    c.archiveReason = null
    data.companies.unshift(c)
    c.version = (c.version ?? 1) + 1
    c.history = c.history ?? []
    c.history.push({ at: Date.now(), event: 'Restored by Owner' })
    syncCompany(data, c)
    bump()
    return ok(detailOf(data, c))
  })

  // ---------------------------------------------------------------- company tabs

  router.register('GET', /^\/companies\/(\d+)\/contacts$/, (req) => {
    const data = db()
    const c = getCompany(data, req.params[0])
    const includeArchived = flag(req.query.archived)
    const rows = visible(data.crm.contacts)
      .filter((x) => x.companyId === c.id && (includeArchived || !x.archived))
      .map((x) => contactView(data, x))
      .sort((a, b) => {
        const ia = CRM_TITLES.indexOf((a.jobTitle ?? '') as (typeof CRM_TITLES)[number])
        const ib = CRM_TITLES.indexOf((b.jobTitle ?? '') as (typeof CRM_TITLES)[number])
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
      })
    return ok(paginate(rows, req.query.page, req.query.size, 10))
  })

  router.register('GET', /^\/companies\/(\d+)\/trade-records$/, (req) => {
    const data = db()
    const c = getCompany(data, req.params[0])
    const rows = visible(tradeRowsOf(data, c.id))
    const sorted = sortRows(rows, clean(req.query.sort), 'shipmentDate,desc')
    return ok({ ...paginate(sorted, req.query.page, req.query.size, 10), summary: tradeSummaryOf(rows) })
  })

  router.register('GET', /^\/companies\/(\d+)\/emails$/, (req) => {
    const data = db()
    const c = getCompany(data, req.params[0])
    return ok(emailHistoryOf(data, c))
  })

  router.register('GET', /^\/companies\/(\d+)\/sources$/, (req) => {
    const data = db()
    const c = getCompany(data, req.params[0])
    decorateCrm(c)
    return ok(sourcesOf(data, c))
  })

  router.register('GET', /^\/companies\/(\d+)\/timeline$/, (req) => {
    const data = db()
    const c = getCompany(data, req.params[0])
    decorateCrm(c)
    return ok(timelineView(data, c, clean(req.query.category) || undefined))
  })

  router.register('GET', /^\/ai\/companies\/(\d+)\/history$/, (req) => {
    const data = db()
    const c = getCompany(data, req.params[0])
    return ok({ records: analysesOf(data, c.id) })
  })

  router.register('GET', /^\/followups$/, (req) => {
    const data = db()
    const companyId = clean(req.query.companyId)
    const rows = visible(
      data.tasks.filter((t) => (companyId ? t.companyId === Number(companyId) : true))
    ).map((t) => ({ ...t, state: t.state ?? 'PENDING' }))
    return ok({ records: rows.sort((a, b) => a.dueAt - b.dueAt), total: rows.length })
  })

  // ---------------------------------------------------------------- contacts (T10: company detail only)

  router.register('POST', /^\/contacts$/, (req) => {
    const data = db()
    const q = payload(req) as unknown as ContactPayload
    const c = activeCompany(data, q.companyId)
    const f = contactFields(data, q, null)
    const at = Date.now()
    data.seq.CT = (data.seq.CT ?? 0) + 1
    const contact: MockContact = {
      id: `CT-${String(data.seq.CT).padStart(5, '0')}`,
      ...f,
      emailStatus: f.email ? 'UNVERIFIED' : null,
      createdAt: at,
      updatedAt: at,
      archived: false,
      version: 1,
      history: [{ at, event: 'Created by Owner' }]
    }
    data.crm.contacts.push(contact)
    addActivity(data, c.id, 'CONTACT', `Contact added: ${contact.fullName}`, `${contact.jobTitle ?? '—'} · ${CONTACT_SOURCE_LABEL[contact.source]}`, { kind: 'CONTACT', id: contact.id })
    syncCompany(data, c)
    bump()
    const v = contactView(data, contact)
    return ok({
      ...v,
      warnings: v.crossCompanyEmail.length
        ? [`The same email is also stored for company #${v.crossCompanyEmail.join(', #')} — cross-company ownership is TBD-28`]
        : []
    })
  })

  router.register('PUT', /^\/contacts\/(CT-\d+)$/, (req) => {
    const data = db()
    const q = payload(req) as unknown as ContactPayload
    const x = getContact(data, req.params[0])
    if (x.archived) throw fail(409, 'Contact is archived')
    if (q.version != null && Number(q.version) !== x.version) {
      throw fail(409, `Version conflict — contact changed (now v${x.version}). Reload and try again.`)
    }
    const f = contactFields(data, q, x)
    const oldCompany = x.companyId
    const changes: { field: string; before: unknown; after: unknown }[] = []
    Object.keys(f).forEach((k) => {
      const key = k as keyof typeof f
      if (String(x[key] ?? '') !== String(f[key] ?? '')) {
        changes.push({ field: k, before: x[key] ?? null, after: f[key] ?? null })
        ;(x as unknown as Record<string, unknown>)[k] = f[key] ?? null
      }
    })
    if (changes.some((c) => c.field === 'email')) {
      const prev = x.emailStatus
      x.emailStatus = x.email ? 'UNVERIFIED' : null
      changes.push({ field: 'emailStatus', before: prev, after: x.emailStatus })
    } else if (q.emailStatus && q.emailStatus !== x.emailStatus) {
      if (x.emailStatus === 'BOUNCED' || x.emailStatus === 'UNSUBSCRIBED') {
        throw fail(409, `${x.emailStatus} comes from a real email event and cannot be changed here (suppression list, Phase 6)`)
      }
      if (!MANUAL_EMAIL_STATUS.includes(q.emailStatus as (typeof MANUAL_EMAIL_STATUS)[number])) {
        throw fail(400, 'Email status can only be set to VALID, UNVERIFIED or INVALID manually')
      }
      if (!x.email) throw fail(400, 'No email to verify')
      changes.push({ field: 'emailStatus', before: x.emailStatus, after: q.emailStatus })
      x.emailStatus = q.emailStatus
    }
    if (changes.length) {
      x.version += 1
      x.updatedAt = Date.now()
      x.history.push({ at: Date.now(), event: 'Edited by Owner', changes })
      ;[oldCompany, x.companyId].forEach((cid) => {
        const c = data.companies.find((y) => y.id === cid)
        if (c) syncCompany(data, c)
      })
      bump()
    }
    return ok({ ...contactView(data, x), changes })
  })

  router.register('DELETE', /^\/contacts\/(CT-\d+)$/, (req) => {
    const data = db()
    const x = getContact(data, req.params[0])
    if (x.archived) throw fail(409, 'Contact is already archived')
    x.archived = true
    x.history.push({ at: Date.now(), event: 'Archived by Owner' })
    const c = data.companies.find((y) => y.id === x.companyId)
    if (c) syncCompany(data, c)
    addActivity(data, x.companyId, 'CONTACT', `Contact archived: ${x.fullName}`, 'Emails and history are kept', { kind: 'CONTACT', id: x.id })
    bump()
    return ok({ id: x.id })
  })

  router.register('POST', /^\/contacts\/(CT-\d+)\/restore$/, (req) => {
    const data = db()
    const x = getContact(data, req.params[0])
    if (!x.archived) throw fail(409, 'Contact is not archived')
    const c = data.companies.find((y) => y.id === x.companyId)
    if (!c) throw fail(409, 'The company is archived — restore the company first')
    x.archived = false
    x.history.push({ at: Date.now(), event: 'Restored by Owner' })
    syncCompany(data, c)
    bump()
    return ok(contactView(data, x))
  })
}

// ---------------------------------------------------------------- contact validation

function getContact(data: MockData, id: string): MockContact {
  const x = data.crm.contacts.find((y) => y.id === id)
  if (!x) throw fail(404, `Contact ${id} not found`)
  return x
}

type ContactFields = Pick<
  MockContact,
  'companyId' | 'firstName' | 'lastName' | 'fullName' | 'jobTitle' | 'department' | 'email' | 'phone' | 'linkedinUrl' | 'country' | 'source' | 'sourceUrl'
>

/** Prototype `contactFields`: company must be active, email optional but never guessed. */
function contactFields(data: MockData, q: ContactPayload, editing: MockContact | null): ContactFields {
  const c = activeCompany(data, q.companyId)
  const firstName = clean(q.firstName) || null
  const lastName = clean(q.lastName) || null
  const fullName = clean(q.fullName) || [firstName, lastName].filter(Boolean).join(' ')
  if (!fullName) throw fail(400, 'Full name (or first and last name) is required')
  const email = clean(q.email).toLowerCase() || null
  if (email && !isEmail(email)) throw fail(400, `Invalid email “${q.email}”`)
  if (email && data.crm.contacts.some((y) => y.id !== editing?.id && !y.archived && y.companyId === c.id && y.email === email)) {
    throw fail(409, `${email} already belongs to another contact of this company`)
  }
  const linkedin = clean(q.linkedinUrl) || null
  if (linkedin && !/^https:\/\/(www\.)?linkedin\.com\/(in|company)\/[A-Za-z0-9\-_%.]+\/?$/.test(linkedin)) {
    throw fail(400, 'LinkedIn URL must look like https://www.linkedin.com/in/… — store only URLs the source allowed')
  }
  const source = clean(q.source)
  if (!source || !CONTACT_SOURCE_LABEL[source]) throw fail(400, 'Select where this contact comes from')
  return {
    companyId: c.id,
    firstName,
    lastName,
    fullName,
    jobTitle: clean(q.jobTitle) || null,
    department: clean(q.department) || null,
    email,
    phone: clean(q.phone) || null,
    linkedinUrl: linkedin,
    country: clean(q.country) || c.countryCode,
    source: source as ContactFields['source'],
    sourceUrl: clean(q.sourceUrl) || null
  }
}
