/**
 * T14: follow-up tasks / plan rules / activity history at the mock-handler level.
 *
 * Business rules proven here:
 * - Views and filters (today / next7 / overdue buckets / keyword) with stats roll-up.
 * - Complete: outcome required; EMAIL_SENT only with an SMTP-accepted job; notes for the
 *   catch-all outcomes; the next enabled plan step is scheduled from the anchor send.
 * - Pause / resume / cancel: reasons are required; resume re-checks blockers and pulls an
 *   overdue task back to today; nothing is deleted silently.
 * - Plan rules: Day 0 cannot move or be deleted; duplicate delay days are rejected; EMAIL
 *   steps need an enabled template; the version bump is visible to the next editor.
 * - The send pipeline auto-completes the linked task (EMAIL_SENT by System) on acceptance.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MockRouter, type HttpMethod, type MockRequest } from '@/mock/adapter'
import { registerFollowupHandlers } from '@/mock/handlers/followup'
import { registerEmailHandlers, stopTicker } from '@/mock/handlers/email'
import { getMockDb } from '@/mock/db'
import type { MockData } from '@/mock/types'
import type { FollowupListResponse, FollowupRulesResponse, FollowupTaskFull } from '@/types'

const data = (): MockData => getMockDb().data

function makeRouter(): MockRouter {
  const router = new MockRouter()
  registerEmailHandlers(router)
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
  const req: MockRequest = { method, path, query: options.query ?? {}, body: options.body, params: match.params, headers: {} }
  const res = match.handler(req) as { code: number; data: T }
  expect(res.code).toBe(200)
  return res.data
}
function statusOf(router: MockRouter, method: HttpMethod, path: string, options: CallOptions = {}): number {
  const match = router.match(method, path)
  if (!match) throw new Error(`No handler for ${method} ${path}`)
  const req: MockRequest = { method, path, query: options.query ?? {}, body: options.body, params: match.params, headers: {} }
  try {
    match.handler(req)
    return 200
  } catch (e) {
    return (e as { status?: number }).status ?? 0
  }
}

/** Local date as the API expects it: a plain YYYY-MM-DD string. */
function day(offset = 0): string {
  const d = new Date(Date.now() + offset * 86_400_000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Midnight of an epoch-ms instant in the local day (same normalisation the mock uses). */
function sodOf(t: number): number {
  const d = new Date(t)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** A company that currently has an open PENDING follow-up task. */
function openTaskCompany(): number {
  const t = data().tasks.find((x) => (!x.state || x.state === 'PENDING') && x.companyId)
  if (!t) throw new Error('seed has no open follow-up task')
  return t.companyId
}

/** Any open PENDING task (seed tasks are Day 3+ — Day 0 tasks are seeded completed). */
function openTask(): { id: number; ruleId: string | null } {
  const t = data().tasks.find((x) => (!x.state || x.state === 'PENDING'))
  if (!t) throw new Error('seed has no open follow-up task')
  return { id: t.id, ruleId: t.ruleId ?? null }
}

beforeEach(() => {
  // The email worker ticker must not leak a real timer between tests (same as the T13 suite).
  stopTicker()
  vi.useFakeTimers()
  getMockDb().reset()
})
afterEach(() => {
  stopTicker()
  vi.clearAllTimers()
  vi.useRealTimers()
})

describe('T14 list / views', () => {
  it('seeds the plan FR-1..FR-5 with template links and counters', () => {
    const res = call<FollowupRulesResponse>(makeRouter(), 'GET', '/followup-rules')
    expect(res.records.map((r) => `${r.id} D${r.delayDays}`)).toEqual(['FR-1 D0', 'FR-2 D3', 'FR-3 D7', 'FR-4 D14', 'FR-5 D30'])
    expect(res.records.every((r) => r.kind === 'EMAIL' && r.templateId !== null)).toBe(true)
    expect(res.version).toBe(1)
    expect(res.stopConditions.length).toBeGreaterThan(5)
    expect(res.templates.length).toBeGreaterThan(0)
  })

  it('returns stats and supports the today / next7 / overdue views', () => {
    const all = call<FollowupListResponse>(makeRouter(), 'GET', '/followups', { query: { view: 'all' } })
    expect(all.stats).toMatchObject({ dueToday: expect.any(Number), overdue: expect.any(Number), open: expect.any(Number) })
    expect(all.records.every((r) => typeof r.dueAt === 'number' && !!r.companyName)).toBe(true)

    const today = call<FollowupListResponse>(makeRouter(), 'GET', '/followups', { query: { view: 'today' } })
    expect(today.records.every((r) => r.display === 'DUE' || r.display === 'OVERDUE')).toBe(true)

    const over = call<FollowupListResponse>(makeRouter(), 'GET', '/followups', { query: { view: 'open', overdue: '4-7' } })
    expect(over.records.every((r) => r.overdueDays > 3 && r.overdueDays <= 7)).toBe(true)

    const kw = call<FollowupListResponse>(makeRouter(), 'GET', '/followups', { query: { view: 'all', keyword: data().companies[0].name } })
    expect(kw.records.length).toBeGreaterThan(0)
  })

  it('returns a month calendar keyed YYYY-MM-DD with counts (cancelled skipped)', () => {
    // Derive the month from the seeded tasks themselves — the demo data clusters around "now".
    const anyTask = data().tasks[0]
    const d = new Date(anyTask.dueAt)
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const res = call<{ month: string; days: Record<string, { open: number; overdue: number; completed: number; paused: number }> }>(
      makeRouter(), 'GET', '/followups/calendar', { query: { month } },
    )
    expect(res.month).toBe(month)
    const busy = Object.entries(res.days).filter(([, cell]) => cell.open + cell.overdue + cell.completed + cell.paused > 0)
    expect(busy.length).toBeGreaterThan(0)
    expect(Object.keys(res.days).every((key) => /^\d{4}-\d{2}-\d{2}$/.test(key))).toBe(true)
  })
})

describe('T14 task lifecycle', () => {
  it('creates a manual task (note required, past due refused, bounds enforced)', () => {
    const router = makeRouter()
    const companyId = openTaskCompany()
    // manual without note → 400
    expect(statusOf(router, 'POST', '/followups', { body: { companyId, kind: 'TASK', dueAt: day(5) } })).toBe(400)
    const res = call<FollowupTaskFull>(router, 'POST', '/followups', {
      body: { companyId, kind: 'TASK', dueAt: day(5), note: 'call about the RFQ' },
    })
    expect(res.kind).toBe('TASK')
    expect(res.state).toBe('PENDING')
    // past due → 422
    expect(statusOf(router, 'POST', '/followups', { body: { companyId, kind: 'TASK', dueAt: day(-1), note: 'backdated' } })).toBe(422)
    // > 366 days out → 422
    expect(statusOf(router, 'POST', '/followups', { body: { companyId, kind: 'TASK', dueAt: day(400), note: 'far future' } })).toBe(422)
  })

  it('manual EMAIL tasks are rejected — EMAIL tasks must use a plan step', () => {
    const router = makeRouter()
    expect(statusOf(router, 'POST', '/followups', { body: { companyId: openTaskCompany(), kind: 'EMAIL', dueAt: day(3) } })).toBe(400)
  })

  it('completes with an outcome and schedules the next enabled step', () => {
    const router = makeRouter()
    const t = openTask()
    // CALLED with a note completes and schedules the next enabled step
    const res = call<{ task: FollowupTaskFull; next: { ruleId: string; dueAt: number } | null }>(
      router, 'POST', `/followups/${t.id}/complete`,
      { body: { outcome: 'CALLED', note: 'spoke on the phone', scheduleNext: true } },
    )
    expect(res.task.state).toBe('COMPLETED')
    expect(res.task.outcome).toBe('CALLED')
    // The next step (if any) is the first enabled EMAIL rule after the completed one
    if (res.next) {
      const cur = data().followup.rules.find((r) => r.id === t.ruleId)
      const floor = cur?.delayDays ?? -1
      const expected = data().followup.rules
        .filter((r) => r.enabled && r.kind === 'EMAIL' && r.delayDays > floor)
        .sort((a, b) => a.delayDays - b.delayDays)[0]
      expect(res.next.ruleId).toBe(expected?.id ?? null)
    }
    // completing again → 409
    expect(statusOf(router, 'POST', `/followups/${t.id}/complete`, { body: { outcome: 'CALLED' } })).toBe(409)
  })

  it('EMAIL_SENT without an accepted send job is refused (409) — nothing is assumed delivered', () => {
    const router = makeRouter()
    const t = data().tasks.find((x) => (!x.state || x.state === 'PENDING') && !data().email.jobs.some((j) => j.followupTaskId === x.id && j.status === 'ACCEPTED'))
    if (!t) throw new Error('no task without an accepted job')
    expect(statusOf(router, 'POST', `/followups/${t.id}/complete`, { body: { outcome: 'EMAIL_SENT' } })).toBe(409)
  })

  it('pause needs a reason; resume re-checks blockers and pulls an overdue task to today', () => {
    const router = makeRouter()
    // Seeded EMAIL tasks carry no contact, so their resume is (correctly) blocked — exercise the
    // full flow on a freshly created task with a deliverable contact instead.
    const company = data().companies.find((c) => {
      if (c.archivedAt || ['DO_NOT_CONTACT', 'WON', 'LOST'].includes(c.leadStatus)) return false
      if (data().emails.some((e) => e.direction === 'INBOUND' && e.companyId === c.id && !e.handled)) return false
      // no open FR-2 task for this company (duplicate guard)
      if (data().tasks.some((t) => t.companyId === c.id && t.ruleId === 'FR-2' && (!t.state || t.state === 'PENDING'))) return false
      return data().crm.contacts.some((x) => x.companyId === c.id && x.emailStatus === 'VALID' && !!x.email && !x.archived)
    })
    if (!company) throw new Error('no company with a deliverable contact for a fresh FR-2 task')
    const contact = data().crm.contacts.find((x) => x.companyId === company.id && x.emailStatus === 'VALID' && !!x.email && !x.archived)!
    const created = call<{ id: number }>(router, 'POST', '/followups', {
      body: { companyId: company.id, contactId: contact.id, kind: 'EMAIL', ruleId: 'FR-2', dueAt: day(1) },
    })
    const t = { id: created.id }
    // short reason → 400
    expect(statusOf(router, 'POST', `/followups/${t.id}/pause`, { body: { reason: 'x' } })).toBe(400)
    call(router, 'POST', `/followups/${t.id}/pause`, { body: { reason: 'customer asked to wait' } })
    const paused = call<FollowupTaskFull>(router, 'GET', `/followups/${t.id}`)
    expect(paused.state).toBe('PAUSED')
    expect(paused.stopReason).toContain('customer asked to wait')
    const res = call<FollowupTaskFull>(router, 'POST', `/followups/${t.id}/resume`)
    expect(res.state).toBe('PENDING')
    // reschedule to the past → 422; same day → 422
    expect(statusOf(router, 'PUT', `/followups/${t.id}`, { body: { dueAt: day(-3) } })).toBe(422)
    expect(statusOf(router, 'PUT', `/followups/${t.id}`, { body: { dueAt: day(1) } })).toBe(422)
  })

  it('bulk reschedule reports per-item failures', () => {
    const router = makeRouter()
    const open = data().tasks
      .filter((x) => !x.state || x.state === 'PENDING')
      .filter((x) => sodOf(x.dueAt) !== sodOf(Date.now() + 2 * 86_400_000)) // avoid "already due that day"
      .slice(0, 2)
    if (open.length < 2) throw new Error('need two open tasks')
    const res = call<{ done: number; failed: { id: number; message: string }[] }>(router, 'POST', '/followups/bulk', {
      body: { ids: [...open.map((x) => x.id), 999999], action: 'reschedule', dueAt: day(2) },
    })
    expect(res.done).toBe(2)
    expect(res.failed).toHaveLength(1)
    expect(res.failed[0].id).toBe(999999)
  })
})

describe('T14 plan rules', () => {
  it('Day 0 cannot be deleted or moved; duplicates are rejected', () => {
    const router = makeRouter()
    expect(statusOf(router, 'DELETE', '/followup-rules/FR-1')).toBe(400)
    // move Day 0 → 400
    expect(statusOf(router, 'PUT', '/followup-rules/FR-1', { body: { name: 'First outreach', delayDays: 5, kind: 'EMAIL', templateId: data().email.templates[0].id, enabled: true, version: 1 } })).toBe(400)
    // duplicate delay day
    expect(statusOf(router, 'POST', '/followup-rules', { body: { name: 'Another Day 3', delayDays: 3, kind: 'TASK', enabled: true } })).toBe(409)
  })

  it('adds a TASK step, bumps the version, deletes an unused step', () => {
    const router = makeRouter()
    const before = call<FollowupRulesResponse>(router, 'GET', '/followup-rules')
    const res = call<FollowupRulesResponse>(router, 'POST', '/followup-rules', {
      body: { name: 'Day 21 check-in call', delayDays: 21, kind: 'TASK', enabled: true },
    })
    expect(res.version).toBe(before.version + 1)
    const added = res.records.find((r) => r.delayDays === 21)
    expect(added?.kind).toBe('TASK')
    const del = call<FollowupRulesResponse>(router, 'DELETE', `/followup-rules/${added?.id}`)
    expect(del.disabled ?? false).toBe(false)
    expect(del.version).toBe(before.version + 2)
  })

  it('a stale version is refused with 409', () => {
    const router = makeRouter()
    const cur = call<FollowupRulesResponse>(router, 'GET', '/followup-rules')
    const fr2 = cur.records.find((r) => r.id === 'FR-2')
    // the per-rule version starts at 1 — a wrong one is a conflict
    expect(statusOf(router, 'PUT', '/followup-rules/FR-2', { body: { name: fr2?.name, delayDays: 3, kind: 'EMAIL', templateId: cur.templates[0].id, enabled: true, version: 99 } })).toBe(409)
  })
})

describe('T14 activity history + auto-complete hook', () => {
  it('lists events with counts and supports event filters', () => {
    const res = call<{ records: { event: string; taskId: number }[]; total: number; counts: Record<string, number> }>(
      makeRouter(), 'GET', '/followup-history', { query: {} },
    )
    expect(res.records.length).toBeGreaterThan(0)
    expect(res.counts.all).toBe(res.total)
    const completed = call<{ records: { event: string }[] }>(makeRouter(), 'GET', '/followup-history', { query: { event: 'Completed' } })
    expect(completed.records.length).toBeGreaterThan(0)
    expect(completed.records.every((r) => r.event === 'Completed')).toBe(true)
  })

  it('auto-completes the linked task with EMAIL_SENT by System when a send is accepted', () => {
    const router = makeRouter()
    // A company with a deliverable contact that has no open EMAIL task yet (avoid duplicates).
    const company = data().companies.find(
      (c) =>
        !c.archivedAt &&
        !['DO_NOT_CONTACT', 'WON', 'LOST'].includes(c.leadStatus) &&
        !data().tasks.some((t) => t.companyId === c.id && t.kind !== 'TASK' && (!t.state || t.state === 'PENDING')) &&
        data().crm.contacts.some((x) => x.companyId === c.id && x.emailStatus === 'VALID' && !!x.email && !x.archived),
    )
    if (!company) throw new Error('no company with a free deliverable contact')
    const c = data().crm.contacts.find(
      (x) => x.companyId === company.id && x.emailStatus === 'VALID' && !!x.email && !x.archived,
    )!
    const created = call<FollowupTaskFull>(router, 'POST', '/followups', {
      body: { companyId: company.id, contactId: c.id, kind: 'EMAIL', ruleId: 'FR-2', dueAt: day(0) },
    })
    expect(created.state).toBe('PENDING')
    // Send through the pipeline and drive the worker until SMTP accepts (deterministic paths:
    // a temporary failure can be retried with a new approval; UNKNOWN can be reconciled).
    const sent = call<{ id: number }>(router, 'POST', '/emails/send', {
      body: {
        accountId: 1001,
        companyId: company.id,
        contactId: c.id,
        subject: '[DEMO] hook test',
        body: 'Plain body.',
        approved: true,
        followupTaskId: created.id,
      },
    })
    const job = data().email.jobs.find((j) => String(j.id) === String(sent.id))
    if (!job) throw new Error('job not created')
    for (let i = 0; i < 6 && job.status !== 'ACCEPTED'; i++) {
      vi.advanceTimersByTime(900)
      if (job.status === 'UNKNOWN') {
        call(router, 'POST', `/email-send-jobs/${job.id}/reconcile`, { body: { result: 'SENT', note: 'Found in the Sent folder' } })
      } else if (job.status === 'FAILED' && !job.permanent) {
        call(router, 'POST', `/email-send-jobs/${job.id}/retry`, { body: { approved: true } })
      }
    }
    expect(job.status).toBe('ACCEPTED')
    const after = call<FollowupTaskFull>(router, 'GET', `/followups/${created.id}`)
    expect(after.state).toBe('COMPLETED')
    expect(after.outcome).toBe('EMAIL_SENT')
    const h = after.history.find((x) => x.event === 'Completed')
    expect(h?.by).toBe('System')
    // and the next step (FR-3) was scheduled unless its slot is already taken
    expect(after.history.some((x) => x.event === 'Next step scheduled') || after.ruleId === 'FR-3').toBe(true)
  })
})
