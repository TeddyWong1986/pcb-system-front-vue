/**
 * T12: Email accounts / templates / precheck / send at the mock-handler level.
 *
 * The rules proven here are the ones the UI depends on:
 * - Human approval cannot be bypassed: `approved !== true` is a 422 before any other check runs.
 * - The nine pre-send checks block duplicates within 7 days, suppressed addresses and unhandled
 *   replies from the same contact; warnings never block.
 * - Changing any SMTP/IMAP connection parameter resets both statuses to NOT_TESTED.
 * - Templates: unknown variables and unbalanced braces are refused, a subject/body change bumps the
 *   version, a stale version is a 409, referenced templates cannot be deleted and templates with send
 *   history are disabled instead.
 * - Sync only starts for an account whose IMAP is CONNECTED; disabling an account pauses its queue.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { MockRouter, type HttpMethod, type MockRequest } from '@/mock/adapter'
import { registerEmailHandlers } from '@/mock/handlers/email'
import { getMockDb } from '@/mock/db'
import { MockError } from '@/mock/util'
import type { MockData } from '@/mock/types'
import type {
  EmailAccountView,
  EmailPreviewResult,
  EmailSendResult,
  EmailTemplateView,
  PrecheckResult
} from '@/types'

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
  const res = router.match(method, path)?.handler(request(router, method, path, options)) as
    | { code: number; data: T }
    | undefined
  if (!res) throw new Error(`No handler for ${method} ${path}`)
  expect(res.code).toBe(200)
  return res.data
}

function statusOf(router: MockRouter, method: HttpMethod, path: string, options: CallOptions = {}): number {
  const match = router.match(method, path)
  if (!match) throw new Error(`No handler for ${method} ${path}`)
  try {
    match.handler(request(router, method, path, options))
    return 200
  } catch (e: unknown) {
    if (e instanceof MockError) return e.status
    throw e
  }
}

/** AC-1 is the connected demo account; AC-2 fails SMTP authentication. */
const AC1 = 1001
const AC2 = 1002

/** A company + contact whose address is deliverable (VALID and not suppressed). */
function deliverable(): { companyId: number; contactId: string; email: string } {
  const c = data().crm.contacts.find((x) => x.emailStatus === 'VALID' && !!x.email && !x.archived)
  if (!c) throw new Error('seed has no VALID contact')
  return { companyId: c.companyId, contactId: c.id, email: c.email as string }
}

/** The full account payload the edit drawer sends (the API validates every field on save). */
function accountBody(row: EmailAccountView, over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: row.accountName,
    email: row.emailAddress,
    senderName: row.senderName ?? '',
    smtpHost: row.smtpHost,
    smtpPort: row.smtpPort,
    smtpSecurity: row.smtpSecurity,
    smtpUser: row.smtpUser ?? row.username ?? '',
    imapHost: row.imapHost,
    imapPort: row.imapPort,
    imapSecurity: row.imapSecurity,
    imapUser: row.imapUser ?? row.username ?? '',
    authType: row.authType ?? 'App password',
    dailyLimit: row.dailyLimit,
    ...over
  }
}

function sendBody(over: Record<string, unknown> = {}): Record<string, unknown> {
  const d = deliverable()
  return {
    accountId: AC1,
    companyId: d.companyId,
    contactId: d.contactId,
    subject: 'Hello from the demo',
    body: 'Plain body without variables.',
    approved: true,
    idempotencyKey: `key-${Math.random().toString(36).slice(2)}`,
    ...over
  }
}

beforeEach(() => {
  getMockDb().reset()
})

describe('T12 email accounts', () => {
  it('seeds AC-1 connected and AC-2 with a failed SMTP authentication', () => {
    const rows = call<EmailAccountView[]>(makeRouter(), 'GET', '/email-accounts')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ id: String(AC1), smtpStatus: 'CONNECTED', imapStatus: 'CONNECTED', enabled: true })
    expect(rows[1]).toMatchObject({ id: String(AC2), smtpStatus: 'AUTH_FAILED', imapStatus: 'NOT_TESTED' })
  })

  it('never returns the password, only the last four characters', () => {
    const rows = call<EmailAccountView[]>(makeRouter(), 'GET', '/email-accounts')
    expect(JSON.stringify(rows)).not.toContain('"password"')
    expect(rows.every((r) => !!r.credentialHint)).toBe(true)
  })

  it('tests SMTP and IMAP separately and records the result', () => {
    const router = makeRouter()
    const imap = call<{ status: string }>(router, 'POST', `/email-accounts/${AC2}/test`, { body: { protocol: 'IMAP' } })
    expect(imap.status).toBe('CONNECTED')
    const smtp = call<{ status: string }>(router, 'POST', `/email-accounts/${AC2}/test`, { body: { protocol: 'SMTP' } })
    expect(smtp.status).toBe('AUTH_FAILED')
    const rows = call<EmailAccountView[]>(router, 'GET', '/email-accounts')
    expect(rows[1].smtpStatus).toBe('AUTH_FAILED')
    expect(rows[1].imapStatus).toBe('CONNECTED')
  })

  it('resets BOTH statuses to NOT_TESTED when the SMTP host changes', () => {
    const router = makeRouter()
    call(router, 'POST', `/email-accounts/${AC1}/test`, { body: { protocol: 'SMTP' } })
    const before = call<EmailAccountView[]>(router, 'GET', '/email-accounts')[0]
    const saved = call<{ retestRequired?: boolean }>(router, 'PUT', `/email-accounts/${AC1}`, {
      body: accountBody(before, { smtpHost: 'smtp.other-seller.example' })
    })
    expect(saved.retestRequired).toBe(true)
    const row = call<EmailAccountView[]>(router, 'GET', '/email-accounts')[0]
    expect(row.smtpStatus).toBe('NOT_TESTED')
    expect(row.imapStatus).toBe('NOT_TESTED')
  })

  it('keeps both statuses when only the name changes', () => {
    const router = makeRouter()
    const before = call<EmailAccountView[]>(router, 'GET', '/email-accounts')[0]
    const saved = call<{ retestRequired?: boolean }>(router, 'PUT', `/email-accounts/${AC1}`, {
      body: accountBody(before, { name: 'Sales renamed' })
    })
    expect(saved.retestRequired).toBe(false)
    const row = call<EmailAccountView[]>(router, 'GET', '/email-accounts')[0]
    expect(row.smtpStatus).toBe('CONNECTED')
    expect(row.imapStatus).toBe('CONNECTED')
  })

  it('disabling an account pauses its queued jobs instead of sending them elsewhere', () => {
    const router = makeRouter()
    const queued = call<EmailSendResult>(router, 'POST', '/emails/send', { body: sendBody() })
    const res = call<{ enabled: boolean; pausedJobs: number }>(router, 'PUT', `/email-accounts/${AC1}/enabled`, {
      body: { enabled: false }
    })
    expect(res.enabled).toBe(false)
    expect(res.pausedJobs).toBeGreaterThan(0)
    expect(data().email.jobs.find((j) => String(j.id) === String(queued.id))?.status).toBe('PAUSED')
    expect(data().email.jobs.every((j) => j.accountId !== AC1 || j.status !== 'QUEUED')).toBe(true)
  })

  it('refuses a host that is an IP address or a private name (SSRF guard)', () => {
    const router = makeRouter()
    expect(
      statusOf(router, 'POST', '/email-accounts', {
        body: {
          name: 'Bad',
          email: 'bad@demo-seller.example',
          smtpHost: '127.0.0.1',
          smtpUser: 'u',
          imapHost: 'imap.demo-seller.example',
          imapUser: 'u',
          password: 'secret123'
        }
      })
    ).toBe(400)
  })
})

describe('T12 pre-send checks', () => {
  it('returns the nine checks with no blocking row for a clean email', () => {
    const d = deliverable()
    const pc = call<PrecheckResult>(makeRouter(), 'POST', '/emails/precheck', {
      body: { accountId: AC1, companyId: d.companyId, contactId: d.contactId, subject: 'Clean', body: 'Clean body' }
    })
    expect(pc.checks.map((c) => c.key)).toEqual([
      'account',
      'limit',
      'company',
      'recipient',
      'suppression',
      'validity',
      'reply',
      'duplicate',
      'content'
    ])
    expect(pc.blocking).toHaveLength(0)
  })

  it('blocks a suppressed address with the suppression reason', () => {
    const s = data().email.suppressions.find((x) => x.type === 'EMAIL' && x.active)
    if (!s) throw new Error('seed has no email suppression')
    const contact = data().crm.contacts.find((c) => c.email === s.value)
    const pc = call<PrecheckResult>(makeRouter(), 'POST', '/emails/precheck', {
      body: {
        accountId: AC1,
        companyId: contact?.companyId ?? deliverable().companyId,
        contactId: contact?.id ?? null,
        to: s.value,
        subject: 'Suppressed',
        body: 'Body'
      }
    })
    const row = pc.checks.find((c) => c.key === 'suppression')
    expect(row?.state).toBe('block')
    expect(row?.message).toContain(s.reason.toLowerCase())
  })

  it('blocks a second email with the same subject to the same recipient within 7 days', () => {
    const router = makeRouter()
    call(router, 'POST', '/emails/send', { body: sendBody({ subject: 'Same subject' }) })
    const d = deliverable()
    const pc = call<PrecheckResult>(router, 'POST', '/emails/precheck', {
      body: { accountId: AC1, companyId: d.companyId, contactId: d.contactId, subject: 'Same subject', body: 'Body' }
    })
    const row = pc.checks.find((c) => c.key === 'duplicate')
    expect(row?.state).toBe('block')
    expect(row?.message).toContain('7 days')
  })

  it('blocks while a customer reply from the same contact is unhandled', () => {
    const inbound = data().emails.find((e) => e.direction === 'INBOUND' && !e.handled && e.kind !== 'AUTO_REPLY')
    if (!inbound || inbound.direction !== 'INBOUND') throw new Error('seed has no unhandled reply')
    const contact = data().crm.contacts.find((c) => c.companyId === inbound.companyId && !!c.email)
    const pc = call<PrecheckResult>(makeRouter(), 'POST', '/emails/precheck', {
      body: {
        accountId: AC1,
        companyId: inbound.companyId,
        contactId: contact?.id ?? null,
        to: contact?.email ?? 'someone@demo-seller.example',
        subject: 'Fresh subject',
        body: 'Body'
      }
    })
    expect(pc.checks.find((c) => c.key === 'reply')?.state).toBe('block')
  })

  it('blocks an unknown variable and an unresolved variable', () => {
    const d = deliverable()
    const unknown = call<PrecheckResult>(makeRouter(), 'POST', '/emails/precheck', {
      body: { accountId: AC1, companyId: d.companyId, contactId: d.contactId, subject: 'x', body: 'Hi {{nope}}' }
    })
    expect(unknown.checks.find((c) => c.key === 'content')?.message).toContain('Unknown variable')

    const unresolved = call<PrecheckResult>(makeRouter(), 'POST', '/emails/precheck', {
      body: { accountId: AC1, companyId: d.companyId, contactId: d.contactId, subject: 'x', body: 'Hi {{company_name}}' }
    })
    expect(unresolved.checks.find((c) => c.key === 'content')?.message).toContain('Unresolved variable')
  })
})

describe('T12 send', () => {
  it('rejects a send without human approval with 422', () => {
    const router = makeRouter()
    expect(statusOf(router, 'POST', '/emails/send', { body: sendBody({ approved: false }) })).toBe(422)
    expect(statusOf(router, 'POST', '/emails/send', { body: sendBody({ approved: undefined }) })).toBe(422)
    expect(data().email.jobs.some((j) => j.subject === 'Hello from the demo')).toBe(false)
  })

  it('queues an approved email as QUEUED with the approval event, not as sent', () => {
    const res = call<EmailSendResult>(makeRouter(), 'POST', '/emails/send', { body: sendBody() })
    expect(res.status).toBe('QUEUED')
    expect(res.approvedBy).toBe('Owner')
    expect(res.events.map((e) => e.event)).toEqual(['APPROVED', 'QUEUED'])
  })

  it('is idempotent per idempotency key', () => {
    const router = makeRouter()
    const body = sendBody({ idempotencyKey: 'same-key' })
    const first = call<EmailSendResult>(router, 'POST', '/emails/send', { body })
    const again = call<EmailSendResult>(router, 'POST', '/emails/send', { body })
    expect(again.id).toBe(first.id)
    expect(again.replayed).toBe(true)
  })

  it('returns 409 when a pre-send check blocks', () => {
    const router = makeRouter()
    const d = deliverable()
    const s = data().email.suppressions.find((x) => x.type === 'EMAIL' && x.active)
    expect(
      statusOf(router, 'POST', '/emails/send', {
        body: sendBody({ to: s?.value ?? 'blocked@demo-seller.example', subject: 'Blocked one', companyId: d.companyId })
      })
    ).toBe(409)
  })

  it('refuses a schedule time in the past', () => {
    const router = makeRouter()
    expect(
      statusOf(router, 'POST', '/emails/send', {
        body: sendBody({ scheduleAt: new Date(Date.now() - 3_600_000).toISOString() })
      })
    ).toBe(400)
  })
})

describe('T12 templates', () => {
  it('seeds eight templates with category counts and the supported variables', () => {
    const page = call<{ records: EmailTemplateView[]; total: number; categories: { key: string; count: number }[]; variables: string[] }>(
      makeRouter(),
      'GET',
      '/email-templates',
      { query: { size: 100 } }
    )
    expect(page.total).toBe(8)
    expect(page.records).toHaveLength(8)
    expect(page.variables).toEqual(['company_name', 'contact_name', 'product_name', 'sender_name', 'company_website'])
    expect(page.categories.reduce((n, c) => n + c.count, 0)).toBe(8)
  })

  it('refuses an unknown variable and unbalanced braces', () => {
    const router = makeRouter()
    const base = { name: 'T', category: 'First Outreach', language: 'EN', subject: 'Hi', body: 'Body' }
    expect(statusOf(router, 'POST', '/email-templates', { body: { ...base, body: 'Hi {{nope}}' } })).toBe(400)
    expect(statusOf(router, 'POST', '/email-templates', { body: { ...base, body: 'Hi {{company_name}' } })).toBe(400)
    expect(statusOf(router, 'POST', '/email-templates', { body: { ...base, body: '<script>x</script>' } })).toBe(400)
  })

  it('bumps the version only when the subject or body changes', () => {
    const router = makeRouter()
    const created = call<EmailTemplateView>(router, 'POST', '/email-templates', {
      body: { name: 'V', category: 'Follow-up', language: 'EN', subject: 'S', body: 'B' }
    })
    expect(created.version).toBe(1)
    const renamed = call<{ version?: number; contentChanged?: boolean }>(router, 'PUT', `/email-templates/${created.id}`, {
      body: { name: 'V2', category: 'Follow-up', language: 'EN', subject: 'S', body: 'B', version: 1 }
    })
    expect(renamed.version).toBe(1)
    expect(renamed.contentChanged).toBe(false)

    const bumped = call<{ version?: number; contentChanged?: boolean }>(router, 'PUT', `/email-templates/${created.id}`, {
      body: { name: 'V2', category: 'Follow-up', language: 'EN', subject: 'S2', body: 'B', version: 1 }
    })
    expect(bumped.version).toBe(2)
    expect(bumped.contentChanged).toBe(true)
  })

  it('returns 409 on a stale version', () => {
    const router = makeRouter()
    expect(
      statusOf(router, 'PUT', '/email-templates/1001', {
        body: { name: 'X', category: 'First Outreach', language: 'EN', subject: 'S', body: 'B', version: 99 }
      })
    ).toBe(409)
  })

  it('cannot delete a template used by a campaign, and disables one with send history', () => {
    const router = makeRouter()
    const used = data().email.campaigns.find((c) => c.templateId !== null)
    if (!used || used.templateId === null) throw new Error('seed has no campaign template')
    expect(statusOf(router, 'DELETE', `/email-templates/${used.templateId}`)).toBe(409)

    const d = deliverable()
    const created = call<EmailTemplateView>(router, 'POST', '/email-templates', {
      body: { name: 'History', category: 'Quotation', language: 'EN', subject: 'Quote', body: 'B' }
    })
    call(router, 'POST', '/emails/send', { body: sendBody({ templateId: created.id, subject: 'With history', companyId: d.companyId }) })
    const res = call<{ deleted: boolean; disabled: boolean }>(router, 'DELETE', `/email-templates/${created.id}`)
    expect(res.deleted).toBe(false)
    expect(res.disabled).toBe(true)
    expect(data().email.templates.find((t) => String(t.id) === String(created.id))?.enabled).toBe(false)
  })

  it('duplicates a template as version 1 with a copy suffix', () => {
    const router = makeRouter()
    const copy = call<EmailTemplateView>(router, 'POST', '/email-templates/1001/duplicate')
    expect(copy.version).toBe(1)
    expect(copy.templateName).toContain('(copy)')
    expect(copy.id).not.toBe(1001)
  })
})

describe('T12 preview', () => {
  it('renders variables and reports the unknown and unresolved ones', () => {
    const d = deliverable()
    const res = call<EmailPreviewResult>(makeRouter(), 'POST', '/emails/preview', {
      body: { subject: 'Hi {{contact_name}}', body: 'From {{sender_name}} about {{nope}}', companyId: d.companyId, contactId: d.contactId }
    })
    expect(res.subject).not.toContain('{{contact_name}}')
    expect(res.unknown).toContain('nope')
    expect(res.to).toBe(d.email)
  })

  it('reports a variable with no value for this recipient as missing', () => {
    const d = deliverable()
    const res = call<EmailPreviewResult>(makeRouter(), 'POST', '/emails/preview', {
      body: { subject: 'Hi', body: 'Hello {{contact_name}}', companyId: d.companyId, contactId: null }
    })
    expect(res.missing).toContain('contact_name')
    expect(res.unknown).toHaveLength(0)
  })
})

describe('T12 sync', () => {
  it('refuses to sync an account whose IMAP is not connected', () => {
    const router = makeRouter()
    expect(statusOf(router, 'POST', '/emails/sync', { body: { accountId: AC2 } })).toBe(409)
  })

  it('starts a task for the connected account and reports it by id', () => {
    const router = makeRouter()
    const [task] = call<{ id: number; status: string }[]>(router, 'POST', '/emails/sync', { body: { accountId: AC1 } })
    expect(task.status).toBe('RUNNING')
    const polled = call<{ id: number }>(router, 'GET', `/email-sync-tasks/${task.id}`)
    expect(polled.id).toBe(task.id)
  })
})
