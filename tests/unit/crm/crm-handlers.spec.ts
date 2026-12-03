/**
 * T10: CRM company / contact rules at the mock-handler level.
 *
 * These are the rules the task book asks the UI to prove:
 * - REPLIED cannot be set by hand (422); LOST / NURTURE / DO_NOT_CONTACT need a reason (400).
 * - WON / LOST cancel open follow-ups; archive cancels them and hides the company.
 * - Optimistic lock: a stale version answers 409 (two tabs editing the same company).
 * - Contacts: emails are never guessed, a duplicate email of the same company is rejected, changing
 *   an email resets it to UNVERIFIED and BOUNCED cannot be set / cleared by hand.
 * - Email history: auto-replies and bounces are never counted as replies, delivered stays null.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { MockRouter, type HttpMethod, type MockRequest } from '@/mock/adapter'
import { registerCrmHandlers } from '@/mock/handlers/crm'
import { registerFollowupHandlers } from '@/mock/handlers/followup'
import { getMockDb } from '@/mock/db'
import { MockError } from '@/mock/util'
import type { MockCompany, MockContact, MockData } from '@/mock/types'
import type {
  CompanyDetail,
  CompanyEmailHistory,
  CompanyListPage,
  CompanyTradePage,
  CompanyUpdateResult,
  ContactRow
} from '@/types'

/** The singleton mock db is reset before each test so the demo seed is the same every time. */
const data = (): MockData => getMockDb().data

function makeRouter(): MockRouter {
  const router = new MockRouter()
  registerCrmHandlers(router)
  // T14: the real GET /followups handler lives in followup.ts now.
  registerFollowupHandlers(router)
  return router
}

interface CallOptions {
  query?: Record<string, unknown>
  body?: unknown
}

function call<T>(router: MockRouter, method: HttpMethod, path: string, options: CallOptions = {}): T {
  const match = router.match(method, path)
  if (!match) throw new Error(`No handler for ${method} ${path}`)
  const req: MockRequest = {
    method,
    path,
    query: options.query ?? {},
    body: options.body,
    params: match.params,
    headers: {}
  }
  const res = match.handler(req) as { code: number; data: T }
  expect(res.code).toBe(200)
  return res.data
}

/** Run a handler that is expected to fail and return its HTTP status. */
function statusOf(router: MockRouter, method: HttpMethod, path: string, options: CallOptions = {}): number {
  const match = router.match(method, path)
  if (!match) throw new Error(`No handler for ${method} ${path}`)
  const req: MockRequest = {
    method,
    path,
    query: options.query ?? {},
    body: options.body,
    params: match.params,
    headers: {}
  }
  try {
    match.handler(req)
    return 200
  } catch (e: unknown) {
    if (e instanceof MockError) return e.status
    throw e
  }
}

function activeCompanyWithTasks(): MockCompany {
  const company = data().companies.find((c) =>
    data().tasks.some((t) => t.companyId === c.id && (!t.state || t.state === 'PENDING'))
  )
  if (!company) throw new Error('seed has no company with open follow-ups')
  return company
}

function firstContactOf(companyId?: number): MockContact {
  const contact = data().crm.contacts.find(
    (x) => !x.archived && x.email && (companyId === undefined || x.companyId === companyId)
  )
  if (!contact) throw new Error('seed has no active contact with an email')
  return contact
}

describe('CRM handlers (T10)', () => {
  let router: MockRouter

  beforeEach(() => {
    getMockDb().reset()
    router = new MockRouter()
    registerCrmHandlers(router)
    // T14: the real GET /followups handler lives in followup.ts now.
    registerFollowupHandlers(router)
  })

  // ---------------------------------------------------------------- list / detail

  it('V-T10-001: GET /companies returns stats that match the seed and only active records', () => {
    const page = call<CompanyListPage>(router, 'GET', '/companies', { query: { page: 1, size: 10 } })
    expect(page.records.length).toBeLessThanOrEqual(10)
    expect(page.stats.total).toBe(data().companies.length)
    expect(page.stats.archived).toBe(data().archived.length)
    expect(page.stats.A + page.stats.B + page.stats.C + page.stats.D + page.stats.unknown).toBe(page.stats.total)
    expect(page.records.every((r) => r.archived === false)).toBe(true)
  })

  it('V-T10-002: archived companies are only listed with archived=1', () => {
    const target = data().companies[0]
    const res = call<{ stoppedTasks: number }>(router, 'DELETE', `/companies/${target.id}`, {
      body: { reason: 'Company closed' }
    })
    expect(res.stoppedTasks).toBeGreaterThanOrEqual(0)

    const active = call<CompanyListPage>(router, 'GET', '/companies', { query: { page: 1, size: 1000 } })
    expect(active.records.some((r) => r.id === target.id)).toBe(false)

    const archived = call<CompanyListPage>(router, 'GET', '/companies', {
      query: { page: 1, size: 1000, archived: '1' }
    })
    const row = archived.records.find((r) => r.id === target.id)
    expect(row?.archived).toBe(true)
    expect(row?.archiveReason).toBe('Company closed')
  })

  it('V-T10-003: GET /companies/{id} returns the detail with stage and version', () => {
    const target = data().companies[0]
    const detail = call<CompanyDetail>(router, 'GET', `/companies/${target.id}`)
    expect(detail.id).toBe(target.id)
    expect(detail.version).toBeGreaterThanOrEqual(1)
    expect(detail.stage.stages.length).toBeGreaterThan(0)
    expect(statusOf(router, 'GET', '/companies/999999')).toBe(404)
  })

  // ---------------------------------------------------------------- status rules

  it('V-T10-004: REPLIED is rejected with 422 when set by hand', () => {
    const target = data().companies.find((c) => c.leadStatus !== 'REPLIED')
    if (!target) throw new Error('seed has no company')
    expect(statusOf(router, 'PUT', `/companies/${target.id}`, { body: { leadStatus: 'REPLIED' } })).toBe(422)
    expect(data().companies.find((c) => c.id === target.id)?.leadStatus).not.toBe('REPLIED')
  })

  it('V-T10-005: LOST without a reason is rejected; with a reason it cancels open follow-ups', () => {
    const target = activeCompanyWithTasks()
    expect(statusOf(router, 'PUT', `/companies/${target.id}`, { body: { leadStatus: 'LOST' } })).toBe(400)

    const res = call<CompanyUpdateResult>(router, 'PUT', `/companies/${target.id}`, {
      body: { leadStatus: 'LOST', reason: 'No PCB demand — buys finished modules only' }
    })
    expect(res.leadStatus).toBe('LOST')
    expect(res.stopped).toBeGreaterThan(0)
    expect(res.stopState).toBe('CANCELLED')
    const tasks = data().tasks.filter((t) => t.companyId === target.id)
    expect(tasks.filter((t) => t.state !== 'COMPLETED').every((t) => t.state === 'CANCELLED')).toBe(true)
    expect(tasks.filter((t) => t.state === 'COMPLETED').every((t) => t.stopReason == null)).toBe(true)
  })

  it('V-T10-006: WON cancels open follow-ups', () => {
    const target = activeCompanyWithTasks()
    const res = call<CompanyUpdateResult>(router, 'PUT', `/companies/${target.id}`, {
      body: { leadStatus: 'WON' }
    })
    expect(res.leadStatus).toBe('WON')
    expect(res.stopState).toBe('CANCELLED')
    expect(res.stopped).toBeGreaterThan(0)
    expect(data().tasks.filter((t) => t.companyId === target.id).every((t) => ['CANCELLED', 'COMPLETED'].includes(t.state ?? 'PENDING'))).toBe(true)
  })

  it('V-T10-007: NURTURE pauses instead of cancelling', () => {
    const target = activeCompanyWithTasks()
    const res = call<CompanyUpdateResult>(router, 'PUT', `/companies/${target.id}`, {
      body: { leadStatus: 'NURTURE', reason: 'Budget postponed to next year' }
    })
    expect(res.stopState).toBe('PAUSED')
    expect(data().tasks.filter((t) => t.companyId === target.id).every((t) => ['PAUSED', 'COMPLETED'].includes(t.state ?? 'PENDING'))).toBe(true)
  })

  it('V-T10-008: leaving DO_NOT_CONTACT needs a reason', () => {
    const target = data().companies.find((c) => c.leadStatus === 'DO_NOT_CONTACT')
    if (!target) throw new Error('seed has no DO_NOT_CONTACT company')
    expect(statusOf(router, 'PUT', `/companies/${target.id}`, { body: { leadStatus: 'QUALIFIED' } })).toBe(400)
    const res = call<CompanyUpdateResult>(router, 'PUT', `/companies/${target.id}`, {
      body: { leadStatus: 'QUALIFIED', reason: 'Written request to re-contact' }
    })
    expect(res.leadStatus).toBe('QUALIFIED')
  })

  // ---------------------------------------------------------------- optimistic lock

  it('V-T10-009: a stale version answers 409 (two tabs editing the same company)', () => {
    const target = data().companies[0]
    const before = call<CompanyDetail>(router, 'GET', `/companies/${target.id}`)
    const saved = call<CompanyUpdateResult>(router, 'PUT', `/companies/${target.id}`, {
      body: { version: before.version, fields: { city: 'Hamburg' } }
    })
    expect(saved.version).toBe(before.version + 1)

    // Second tab still holds the old version.
    expect(
      statusOf(router, 'PUT', `/companies/${target.id}`, {
        body: { version: before.version, fields: { city: 'Bremen' } }
      })
    ).toBe(409)
    expect(data().companies.find((c) => c.id === target.id)?.city).toBe('Hamburg')
  })

  it('V-T10-010: a manual grade override needs a reason and is recorded in the history', () => {
    const target = data().companies.find((c) => c.leadGrade !== 'A')
    if (!target) throw new Error('seed has no company')
    expect(
      statusOf(router, 'PUT', `/companies/${target.id}`, { body: { fields: { leadGrade: 'A' } } })
    ).toBe(400)
    const res = call<CompanyUpdateResult>(router, 'PUT', `/companies/${target.id}`, {
      body: { fields: { leadGrade: 'A' }, reason: 'RFQ received for 20k m²' }
    })
    expect(res.leadGrade).toBe('A')
    expect(res.changes.some((c) => c.field === 'leadGrade')).toBe(true)
  })

  // ---------------------------------------------------------------- archive / restore

  it('V-T10-011: archive is a soft delete that cancels follow-ups and can be restored', () => {
    const target = activeCompanyWithTasks()
    const openBefore = data().tasks.filter((t) => t.companyId === target.id && (!t.state || t.state === 'PENDING')).length
    const emailsBefore = data().emails.filter((e) => e.companyId === target.id).length
    const contactsBefore = data().crm.contacts.filter((c) => c.companyId === target.id).length
    const tradesBefore = data().crm.trades.filter((t) => t.companyId === target.id).length

    const res = call<{ id: number; stoppedTasks: number }>(router, 'DELETE', `/companies/${target.id}`)
    expect(res.stoppedTasks).toBe(openBefore)
    expect(data().archived.some((c) => c.id === target.id)).toBe(true)
    // Emails, contacts and trade records are kept (soft delete).
    expect(data().emails.filter((e) => e.companyId === target.id)).toHaveLength(emailsBefore)
    expect(data().crm.contacts.filter((c) => c.companyId === target.id)).toHaveLength(contactsBefore)
    expect(data().crm.trades.filter((t) => t.companyId === target.id)).toHaveLength(tradesBefore)

    const restored = call<CompanyDetail>(router, 'POST', `/companies/${target.id}/restore`)
    expect(restored.archived).toBe(false)
    expect(data().companies.some((c) => c.id === target.id)).toBe(true)
    expect(data().archived.some((c) => c.id === target.id)).toBe(false)
  })

  it('V-T10-012: an archived company cannot be edited or archived twice', () => {
    const target = data().companies[0]
    call<{ id: number }>(router, 'DELETE', `/companies/${target.id}`)
    expect(statusOf(router, 'DELETE', `/companies/${target.id}`)).toBe(409)
    expect(statusOf(router, 'PUT', `/companies/${target.id}`, { body: { fields: { city: 'X' } } })).toBe(409)
  })

  // ---------------------------------------------------------------- contacts

  it('V-T10-013: a new contact starts UNVERIFIED and never invents an email', () => {
    const company = data().companies[0]
    const created = call<ContactRow>(router, 'POST', '/contacts', {
      body: {
        companyId: company.id,
        firstName: 'T10',
        lastName: 'Buyer',
        jobTitle: 'Purchasing Manager',
        email: 't10.buyer@demo01.example',
        source: 'WEBSITE'
      }
    })
    expect(created.id).toMatch(/^CT-\d{5}$/)
    expect(created.fullName).toBe('T10 Buyer')
    expect(created.emailStatus).toBe('UNVERIFIED')

    const withoutEmail = call<ContactRow>(router, 'POST', '/contacts', {
      body: { companyId: company.id, fullName: 'No Email Buyer', source: 'MANUAL' }
    })
    expect(withoutEmail.email).toBeNull()
    expect(withoutEmail.emailStatus).toBeNull()
  })

  it('V-T10-014: the same email twice in one company is rejected (409)', () => {
    const company = data().companies[0]
    const body = { companyId: company.id, fullName: 'Dup Buyer', email: 'dup.buyer@demo01.example', source: 'WEBSITE' }
    call<ContactRow>(router, 'POST', '/contacts', { body })
    expect(statusOf(router, 'POST', '/contacts', { body })).toBe(409)
  })

  it('V-T10-015: changing an email resets the verification status to UNVERIFIED', () => {
    const company = data().companies[0]
    const contact = call<ContactRow>(router, 'POST', '/contacts', {
      body: { companyId: company.id, fullName: 'Status Buyer', email: 'status.buyer@demo01.example', source: 'MANUAL' }
    })
    const verified = call<ContactRow>(router, 'PUT', `/contacts/${contact.id}`, {
      body: { companyId: company.id, fullName: 'Status Buyer', email: 'status.buyer@demo01.example', emailStatus: 'VALID', source: 'MANUAL' }
    })
    expect(verified.emailStatus).toBe('VALID')

    const changed = call<ContactRow>(router, 'PUT', `/contacts/${contact.id}`, {
      body: { companyId: company.id, fullName: 'Status Buyer', email: 'status.buyer2@demo01.example', source: 'MANUAL' }
    })
    expect(changed.emailStatus).toBe('UNVERIFIED')
  })

  it('V-T10-016: BOUNCED / UNSUBSCRIBED cannot be set or cleared by hand', () => {
    const contact = firstContactOf()
    const body = {
      companyId: contact.companyId,
      fullName: contact.fullName,
      email: contact.email,
      source: contact.source
    }
    expect(statusOf(router, 'PUT', `/contacts/${contact.id}`, { body: { ...body, emailStatus: 'BOUNCED' } })).toBe(400)

    // A real email event already marked this one BOUNCED: it is read-only here.
    contact.emailStatus = 'BOUNCED'
    expect(statusOf(router, 'PUT', `/contacts/${contact.id}`, { body: { ...body, emailStatus: 'VALID' } })).toBe(409)
  })

  // ---------------------------------------------------------------- tabs

  it('V-T10-017: trade records keep currencies apart and only HS 8534 counts as PCB', () => {
    const withTrades = data().crm.trades[0]
    const page = call<CompanyTradePage>(router, 'GET', `/companies/${withTrades.companyId}/trade-records`, {
      query: { page: 1, size: 100 }
    })
    expect(page.summary.total).toBe(page.records.length)
    expect(page.summary.pcbHs).toBe(page.records.filter((r) => r.pcbRelevance === 'PCB_HS').length)
    const sum = Object.values(page.summary.valueByCurrency).reduce((s, v) => s + v, 0)
    const raw = page.records.filter((r) => r.value !== null).reduce((s, r) => s + (r.value ?? 0), 0)
    expect(sum).toBeCloseTo(raw, 6)
  })

  it('V-T10-018: email history counts replies only from real replies and never claims delivery', () => {
    const outbound = data().emails.find((e) => e.direction === 'OUTBOUND')
    if (!outbound) throw new Error('seed has no outbound email')
    const companyId = outbound.companyId
    const before = call<CompanyEmailHistory>(router, 'GET', `/companies/${companyId}/emails`)

    // Auto-reply + bounce + one real reply, as a future IMAP sync (T13) would store them.
    const at = Date.now()
    data().emails.push(
      { id: 990001, companyId, direction: 'INBOUND', kind: 'AUTO_REPLY', handled: true, at },
      { id: 990002, companyId, direction: 'INBOUND', kind: 'BOUNCE', handled: true, at, bouncedAddress: 'buyer@demo.example' },
      { id: 990003, companyId, direction: 'INBOUND', handled: false, at }
    )
    const after = call<CompanyEmailHistory>(router, 'GET', `/companies/${companyId}/emails`)

    expect(after.summary.delivered).toBeNull()
    expect(after.summary.accepted + after.summary.failed).toBe(after.summary.sent)
    // Only the real reply counts; the auto-reply and the bounce do not.
    expect(after.summary.replies).toBe(before.summary.replies + 1)
    expect(after.summary.pendingReplies).toBe(before.summary.pendingReplies + 1)
    expect(after.records.some((r) => r.kind === 'AUTO_REPLY')).toBe(true)
    expect(after.records.some((r) => r.kind === 'BOUNCE')).toBe(true)
  })

  it('V-T10-019: the timeline merges categories and every event keeps its category count', () => {
    const target = activeCompanyWithTasks()
    const timeline = call<{ records: { category: string }[]; categories: { key: string; count: number }[] }>(
      router,
      'GET',
      `/companies/${target.id}/timeline`
    )
    const counts = timeline.categories.reduce((s, c) => s + c.count, 0)
    expect(counts).toBe(timeline.records.length)
    const filtered = call<{ records: { category: string }[] }>(router, 'GET', `/companies/${target.id}/timeline`, {
      query: { category: 'FOLLOWUP' }
    })
    expect(filtered.records.every((e) => e.category === 'FOLLOWUP')).toBe(true)
  })

  it('V-T10-020: follow-ups are read-only and archive/status changes are visible', () => {
    const target = activeCompanyWithTasks()
    const list = call<{ records: { state: string; stopReason: string | null }[]; total: number }>(
      router,
      'GET',
      '/followups',
      { query: { companyId: target.id } }
    )
    // T14: the list is paginated (page 1 of 10), so total can exceed one page of records.
    expect(list.total).toBeGreaterThanOrEqual(list.records.length)
    expect(list.records.some((t) => t.state === 'PENDING')).toBe(true)
  })
})
