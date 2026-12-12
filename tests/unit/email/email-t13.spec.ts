/**
 * T13: campaigns / sent emails / inbox / suppression list at the mock-handler level.
 *
 * Business rules proven here:
 * - A campaign is never sent without approval; blocked recipients are not queued.
 * - The worker re-checks every queued email right before SMTP (suppression added after queueing wins).
 * - Reconcile only applies to UNKNOWN jobs; retry only to temporary FAILED jobs and needs a new approval.
 * - Auto-replies and bounces are stored but never counted as replies; unmatched mail cannot be handled
 *   before it is linked, and linking manually pauses the company's open follow-ups.
 * - Removing an unsubscribe needs explicit consent; unknown stays unknown (no fake data).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MockRouter, type HttpMethod, type MockRequest } from '@/mock/adapter'
import { registerEmailHandlers, stopTicker } from '@/mock/handlers/email'
import { getMockDb } from '@/mock/db'
import type { MockData } from '@/mock/types'
import type { CampaignListPage, InboxListPage, SendJobListPage } from '@/api/modules/email'
import type { CampaignCheckResult, CampaignDetail, InboxMailDetail, SuppressionItem } from '@/types'

const data = (): MockData => getMockDb().data

function makeRouter(): MockRouter {
  const router = new MockRouter()
  registerEmailHandlers(router)
  return router
}
interface CallOptions {
  query?: Record<string, unknown>
  body?: unknown
}
function request(router: MockRouter, method: HttpMethod, path: string, options: CallOptions = {}): MockRequest {
  const match = router.match(method, path)
  if (!match) throw new Error(`No handler for ${method} ${path}`)
  return { method, path, query: options.query ?? {}, body: options.body, params: match.params, headers: {} }
}
function call<T>(router: MockRouter, method: HttpMethod, path: string, options: CallOptions = {}): T {
  const match = router.match(method, path)
  if (!match) throw new Error(`No handler for ${method} ${path}`)
  const res = match.handler(request(router, method, path, options)) as { code: number; data: T }
  expect(res.code).toBe(200)
  return res.data
}
function statusOf(router: MockRouter, method: HttpMethod, path: string, options: CallOptions = {}): number {
  const match = router.match(method, path)
  if (!match) throw new Error(`No handler for ${method} ${path}`)
  try {
    match.handler(request(router, method, path, options))
    return 200
  } catch (e) {
    return (e as { status?: number }).status ?? 0
  }
}

/** A company + VALID contact that can be emailed right now. */
function deliverable(): { companyId: number; contactId: string; email: string } {
  const c = data().crm.contacts.find(
    (x) =>
      x.emailStatus === 'VALID' &&
      !!x.email &&
      !x.archived &&
      data().companies.some((co) => co.id === x.companyId && !['DO_NOT_CONTACT', 'WON', 'LOST'].includes(co.leadStatus)),
  )
  if (!c) throw new Error('seed has no VALID contact')
  return { companyId: c.companyId, contactId: c.id, email: c.email as string }
}

beforeEach(() => {
  // Keep every timer fake for the whole file: the worker's module-level ticker must not leak a
  // real timer from one test into the next one.
  stopTicker()
  vi.useFakeTimers()
  getMockDb().reset()
})
afterEach(() => {
  stopTicker()
  vi.clearAllTimers()
  vi.useRealTimers()
})

describe('T13 campaigns', () => {
  it('seeds one campaign per status with a target roll-up', () => {
    const page = call<CampaignListPage>(makeRouter(), 'GET', '/email-campaigns')
    expect(page.stats.total).toBe(4)
    expect(page.stats).toMatchObject({ DRAFT: 1, SCHEDULED: 1, RUNNING: 0, COMPLETED: 1, PAUSED: 1 })
    expect(page.records.every((c) => c.targetLeads > 0)).toBe(true)
  })

  it('pre-checks every recipient and marks a suppressed address as blocked', () => {
    const t = deliverable()
    const res = call<CampaignCheckResult>(makeRouter(), 'POST', '/email-campaigns/check', {
      body: {
        templateId: data().email.templates[0].id,
        accountId: 1001,
        targets: [{ companyId: t.companyId, contactId: t.contactId }],
      },
    })
    expect(res.rows).toHaveLength(1)
    expect(res.sendable).toBe(1)
    const sup = call<SuppressionItem>(makeRouter(), 'POST', '/suppressions', {
      body: { type: 'EMAIL', value: t.email, reason: 'MANUAL', note: 'blocked before send' },
    })
    expect(sup.id).toBeGreaterThan(0)
    const blocked = call<CampaignCheckResult>(makeRouter(), 'POST', '/email-campaigns/check', {
      body: {
        templateId: data().email.templates[0].id,
        accountId: 1001,
        targets: [{ companyId: t.companyId, contactId: t.contactId }],
      },
    })
    expect(blocked.rows[0].ok).toBe(false)
    expect(blocked.rows[0].blocks.join(' ')).toMatch(/suppress/i)
  })

  it('creates an approved campaign, queues jobs and pauses/resumes them', () => {
    const router = makeRouter()
    const t = deliverable()
    const cp = call<CampaignDetail>(router, 'POST', '/email-campaigns', {
      body: {
        name: 'T13 test campaign',
        templateId: data().email.templates[0].id,
        accountId: 1001,
        targets: [{ companyId: t.companyId, contactId: t.contactId }],
        approve: true,
        approved: true,
      },
    })
    expect(cp.status).toBe('RUNNING')
    const created = call<CampaignDetail>(router, 'GET', `/email-campaigns/${cp.id}`)
    expect(created.targets[0].jobId).toBeGreaterThan(0)
    const paused = call<{ status: string }>(router, 'POST', `/email-campaigns/${cp.id}/pause`)
    expect(paused.status).toBe('PAUSED')
    const resumed = call<{ status: string; requeued: number }>(router, 'POST', `/email-campaigns/${cp.id}/resume`)
    expect(resumed.status).toBe('RUNNING')
    expect(resumed.requeued).toBe(1)
    const cancelled = call<{ status: string; cancelledJobs: number }>(router, 'POST', `/email-campaigns/${cp.id}/cancel`)
    expect(cancelled.status).toBe('CANCELLED')
    expect(cancelled.cancelledJobs).toBe(1)
  })

  it('refuses an unapproved draft that has no template or account', () => {
    const router = makeRouter()
    const t = deliverable()
    expect(
      statusOf(router, 'POST', '/email-campaigns', {
        body: { name: 'No template', targets: [{ companyId: t.companyId, contactId: t.contactId }], approve: true, approved: true },
      }),
    ).toBe(400)
  })
})

describe('T13 send jobs and worker', () => {
  it('lists stats and exposes a seeded UNKNOWN job for reconciliation', () => {
    const page = call<SendJobListPage>(makeRouter(), 'GET', '/email-send-jobs', { query: { size: 200 } })
    expect(page.stats.total).toBeGreaterThan(0)
    expect(page.records.some((j) => j.status === 'UNKNOWN')).toBe(true)
    expect(page.records.every((j) => j.status !== 'DELIVERED')).toBe(true)
  })

  it('blocks a queued email with a suppression added after queueing (worker re-check)', () => {
    const router = makeRouter()
    const t = deliverable()
    const sent = call<{ id: number }>(router, 'POST', '/emails/send', {
      body: {
        accountId: 1001,
        companyId: t.companyId,
        contactId: t.contactId,
        subject: 'Worker re-check',
        body: 'Plain body.',
        approved: true,
      },
    })
    const job = data().email.jobs.find((j) => String(j.id) === String(sent.id))
    expect(job?.status).toBe('QUEUED')
    call(router, 'POST', '/suppressions', {
      body: { type: 'EMAIL', value: t.email, reason: 'MANUAL', note: 'added after queueing' },
    })
    vi.advanceTimersByTime(900)
    const after = data().email.jobs.find((j) => String(j.id) === String(sent.id))
    expect(after?.status).toBe('BLOCKED')
    expect(after?.workerChecks?.some((c) => c.state === 'block')).toBe(true)
  })

  it('reconciles only UNKNOWN and never auto-resends', () => {
    const router = makeRouter()
    const unknown = data().email.jobs.find((j) => j.status === 'UNKNOWN')
    expect(unknown).toBeTruthy()
    expect(statusOf(router, 'POST', `/email-send-jobs/${unknown!.id}/reconcile`, { body: { result: 'SENT', note: 'x' } })).toBe(400)
    const done = call<{ status: string; reconcile?: { result: string } }>(router, 'POST', `/email-send-jobs/${unknown!.id}/reconcile`, {
      body: { result: 'SENT', note: 'Found in the Sent folder at 10:42' },
    })
    expect(done.status).toBe('ACCEPTED')
    expect(done.reconcile?.result).toBe('SENT')
    expect(statusOf(router, 'POST', `/email-send-jobs/${unknown!.id}/reconcile`, { body: { result: 'NOT_SENT', note: 'not found' } })).toBe(409)
  })

  it('requires a new approval to retry a temporary failure and refuses permanent 5xx failures', () => {
    const router = makeRouter()
    const temporary = data().email.jobs.find((j) => j.status === 'FAILED' && !j.permanent)
    if (temporary) {
      expect(statusOf(router, 'POST', `/email-send-jobs/${temporary.id}/retry`, { body: { approved: false } })).toBe(422)
    }
    const permanent = data().email.jobs.find((j) => j.status === 'FAILED' && j.permanent)
    if (permanent) {
      expect(statusOf(router, 'POST', `/email-send-jobs/${permanent.id}/retry`, { body: { approved: true } })).toBe(409)
    }
  })
})

describe('T13 inbox', () => {
  it('separates unhandled replies from auto-replies / bounces', () => {
    const router = makeRouter()
    const all = call<InboxListPage>(router, 'GET', '/emails', { query: { size: 200 } })
    expect(all.stats.system).toBeGreaterThan(0)
    expect(all.stats.unmatched).toBeGreaterThan(0)
    expect(all.stats.unhandled).toBeGreaterThan(0)
    const system = call<InboxListPage>(router, 'GET', '/emails', { query: { filter: 'SYSTEM', size: 200 } })
    expect(system.total).toBe(all.stats.system)
    expect(system.records.every((m) => m.kind !== 'REPLY')).toBe(true)
    expect(all.stats.unhandled).toBe(all.records.filter((m) => m.kind === 'REPLY' && !m.handled).length)
  })

  it('refuses to handle an unmatched reply before it is linked', () => {
    const router = makeRouter()
    const all = call<InboxListPage>(router, 'GET', '/emails', { query: { size: 200 } })
    const unmatched = all.records.find((m) => m.association === 'UNMATCHED')
    expect(unmatched).toBeTruthy()
    expect(statusOf(router, 'POST', `/emails/${unmatched!.id}/mark-handled`, { body: { handled: true } })).toBe(409)
  })

  it('links an unmatched reply manually, marks the company REPLIED and pauses its open tasks', () => {
    const router = makeRouter()
    const all = call<InboxListPage>(router, 'GET', '/emails', { query: { size: 200 } })
    const unmatched = all.records.find((m) => m.association === 'UNMATCHED')!
    const company = data().companies.find(
      (c) => !c.archivedAt && !['DO_NOT_CONTACT', 'WON', 'LOST'].includes(c.leadStatus) && data().tasks.some((t) => t.companyId === c.id && (!t.state || t.state === 'PENDING')),
    )
    expect(company).toBeTruthy()
    expect(
      statusOf(router, 'POST', `/emails/${unmatched.id}/resolve-association`, { body: { companyId: company!.id, note: 'x' } }),
    ).toBe(400)
    call(router, 'POST', `/emails/${unmatched.id}/resolve-association`, {
      body: { companyId: company!.id, companyOnly: true, note: 'Signature matches the company website' },
    })
    expect(data().companies.find((c) => c.id === company!.id)?.leadStatus).toBe('REPLIED')
    expect(data().tasks.filter((t) => t.companyId === company!.id).every((t) => ['PAUSED', 'COMPLETED', 'CANCELLED'].includes(t.state ?? 'PENDING'))).toBe(true)
  })

  it('syncs the inbox, marks matched companies REPLIED and pauses their follow-ups', () => {
    const router = makeRouter()
    const before = new Set(data().companies.filter((c) => c.leadStatus === 'REPLIED').map((c) => c.id))
    const started = Date.now()
    const tasks = call<{ id: number }[]>(router, 'POST', '/emails/sync')
    expect(tasks.length).toBeGreaterThan(0)
    vi.advanceTimersByTime(1600)
    const fresh = data().emails.filter(
      (e) => e.direction === 'INBOUND' && e.at >= started && (!('kind' in e) || !e.kind || e.kind === 'REPLY'),
    )
    expect(fresh.length).toBeGreaterThan(0)
    const changed = fresh.filter((e) => !before.has(e.companyId))
    expect(changed.length).toBeGreaterThan(0)
    for (const e of changed) {
      expect(data().companies.find((c) => c.id === e.companyId)?.leadStatus).toBe('REPLIED')
      expect(data().tasks.filter((t) => t.companyId === e.companyId && (!t.state || t.state === 'PENDING')).length).toBe(0)
    }
  })

  it('analyzes an email with the rule-based analyzer and stores the result', () => {
    const router = makeRouter()
    const all = call<InboxListPage>(router, 'GET', '/emails', { query: { size: 200 } })
    const reply = all.records.find((m) => m.kind === 'REPLY')!
    const analysis = call<{ model: string; summary: string }>(router, 'POST', '/ai/emails/analyze', { body: { emailId: reply.id } })
    expect(analysis.model).toBeTruthy()
    expect(analysis.summary.length).toBeGreaterThan(0)
    const detail = call<InboxMailDetail>(router, 'GET', `/emails/${reply.id}`)
    expect(detail.analysis?.summary).toBe(analysis.summary)
  })
})

describe('T13 suppression list', () => {
  it('validates reason, note and duplicates', () => {
    const router = makeRouter()
    const t = deliverable()
    expect(statusOf(router, 'POST', '/suppressions', { body: { type: 'EMAIL', value: t.email, reason: 'BOUNCED' } })).toBe(400)
    expect(statusOf(router, 'POST', '/suppressions', { body: { type: 'EMAIL', value: t.email, reason: 'UNSUBSCRIBED', note: '' } })).toBe(400)
    const created = call<SuppressionItem & { affectedContacts: number }>(router, 'POST', '/suppressions', {
      body: { type: 'EMAIL', value: t.email, reason: 'UNSUBSCRIBED', note: 'Asked by phone, ticket #42' },
    })
    expect(created.affectedContacts).toBeGreaterThan(0)
    expect(statusOf(router, 'POST', '/suppressions', { body: { type: 'EMAIL', value: t.email, reason: 'MANUAL', note: 'dup' } })).toBe(409)
  })

  it('requires evidence and explicit consent to remove an unsubscribe', () => {
    const router = makeRouter()
    const sup = data().email.suppressions.find((s) => s.reason === 'UNSUBSCRIBED')
    if (!sup) return
    expect(statusOf(router, 'DELETE', `/suppressions/${sup.id}`, { body: { evidence: 'short' } })).toBe(400)
    expect(statusOf(router, 'DELETE', `/suppressions/${sup.id}`, { body: { evidence: 'Signed re-subscription form on file' } })).toBe(422)
    const res = call<{ removed: boolean }>(router, 'DELETE', `/suppressions/${sup.id}`, {
      body: { evidence: 'Signed re-subscription form on file', consentConfirmed: true },
    })
    expect(res.removed).toBe(true)
    expect(data().email.suppressions.find((s) => s.id === sup.id)?.active).toBe(false)
  })
})
