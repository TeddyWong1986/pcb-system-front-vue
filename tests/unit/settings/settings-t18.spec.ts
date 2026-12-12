/**
 * T18: settings handlers (SMTP/IMAP reuses the T12 account routes) — AI configuration, follow-up
 * defaults, API-key groups, backups and dataset exports at the mock-handler level.
 *
 * Business rules proven here:
 * - Human approval of every email cannot be switched off: PUT /settings/followup answers 422.
 * - Writes carry a settings version; a stale version answers 409 instead of overwriting.
 * - AI keys are write-only: only `••••1234` is ever returned, and no response or export contains
 *   the entered key.
 * - AI base URLs must be https and a public host (SSRF guard); provider NONE/DEMO_FIXTURE clear it.
 * - Backups cannot be started twice at once; a manual backup completes and gets a checksum.
 * - Turning off "auto-create next task" stops the follow-up chain after an accepted send.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MockRouter, type HttpMethod, type MockRequest } from '@/mock/adapter'
import { registerSettingsHandlers } from '@/mock/handlers/settings'
import { registerEmailHandlers, stopTicker } from '@/mock/handlers/email'
import { registerFollowupHandlers } from '@/mock/handlers/followup'
import { getMockDb } from '@/mock/db'
import type { MockData } from '@/mock/types'
import type {
  AiTestResult,
  BackupsView,
  ExportResult,
  FollowupSettingsPayload,
  SettingsSaveResult,
  SettingsView,
  FollowupTaskFull
} from '@/types'

const data = (): MockData => getMockDb().data

const TEST_KEY = 'sk-test-0123456789abcdef'

function makeRouter(): MockRouter {
  const router = new MockRouter()
  registerEmailHandlers(router)
  registerFollowupHandlers(router)
  registerSettingsHandlers(router)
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

function followupBody(patch: Partial<FollowupSettingsPayload> = {}): FollowupSettingsPayload {
  const s = data().settings
  return {
    version: s.settingsVersion,
    defaultIntervalDays: s.followupIntervalDays,
    defaultDailyLimit: s.defaultDailyLimit,
    workingHours: { ...s.workingHours, days: [...s.workingHours.days] },
    autoCreateTasks: s.autoCreateTasks,
    ...patch
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  getMockDb().reset()
})

afterEach(() => {
  stopTicker()
  vi.useRealTimers()
})

describe('T18 settings: read view', () => {
  it('returns the five settings areas with the locked approval text and seeded backups', () => {
    const router = makeRouter()
    const view = call<SettingsView>(router, 'GET', '/settings')
    expect(view.version).toBe(1)
    expect(view.general.productName).toBeTruthy()
    expect(view.followup.defaultIntervalDays).toBe(3)
    expect(view.followup.requireApprovalTemplates).toBe(true)
    expect(view.followup.requireApprovalAI).toBe(true)
    expect(view.followup.approvalLocked).toContain('PRD §11')
    expect(view.ai.provider).toBe('DEMO_FIXTURE')
    expect(view.ai.apiKeyHint).toBeNull()

    const backups = call<BackupsView>(router, 'GET', '/backups')
    expect(backups.simulated).toBe(true)
    expect(backups.records.length).toBe(9)
    expect(backups.records.some((b) => b.status === 'FAILED' && !!b.error)).toBe(true)
    expect(backups.lastSuccessful).toBeTypeOf('number')
  })
})

describe('T18 settings: human approval cannot be switched off', () => {
  it('rejects requireApprovalTemplates=false with 422', () => {
    const router = makeRouter()
    expect(
      statusOf(router, 'PUT', '/settings/followup', { body: followupBody({ requireApprovalTemplates: false }) })
    ).toBe(422)
    expect(data().settings.requireApprovalTemplates).toBe(true)
  })

  it('rejects requireApprovalAI=false with 422', () => {
    const router = makeRouter()
    expect(statusOf(router, 'PUT', '/settings/followup', { body: followupBody({ requireApprovalAI: false }) })).toBe(422)
    // Both approval switches stay locked on in the view the UI renders.
    const view = call<SettingsView>(router, 'GET', '/settings')
    expect(view.followup.requireApprovalTemplates).toBe(true)
    expect(view.followup.requireApprovalAI).toBe(true)
  })
})

describe('T18 settings: follow-up defaults', () => {
  it('validates the interval, daily limit, working hours, days and time zone', () => {
    const router = makeRouter()
    expect(statusOf(router, 'PUT', '/settings/followup', { body: followupBody({ defaultIntervalDays: 0 }) })).toBe(400)
    expect(statusOf(router, 'PUT', '/settings/followup', { body: followupBody({ defaultIntervalDays: 91 }) })).toBe(400)
    expect(statusOf(router, 'PUT', '/settings/followup', { body: followupBody({ defaultDailyLimit: 2001 }) })).toBe(400)
    expect(
      statusOf(router, 'PUT', '/settings/followup', {
        body: followupBody({ workingHours: { start: '9:00', end: '17:00', days: [1], timezone: 'UTC' } })
      })
    ).toBe(400)
    expect(
      statusOf(router, 'PUT', '/settings/followup', {
        body: followupBody({ workingHours: { start: '18:00', end: '09:00', days: [1], timezone: 'UTC' } })
      })
    ).toBe(400)
    expect(
      statusOf(router, 'PUT', '/settings/followup', {
        body: followupBody({ workingHours: { start: '09:00', end: '17:00', days: [], timezone: 'UTC' } })
      })
    ).toBe(400)
    expect(
      statusOf(router, 'PUT', '/settings/followup', {
        body: followupBody({ workingHours: { start: '09:00', end: '17:00', days: [1], timezone: 'Mars/Base' } })
      })
    ).toBe(400)
  })

  it('saves, bumps the version and reports the changed fields', () => {
    const router = makeRouter()
    const result = call<SettingsSaveResult>(router, 'PUT', '/settings/followup', {
      body: followupBody({ defaultIntervalDays: 5, autoCreateTasks: false })
    })
    expect(result.changed).toContain('default interval')
    expect(result.changed).toContain('auto-create next tasks')
    expect(result.version).toBe(2)
    expect(result.followup.defaultIntervalDays).toBe(5)
    expect(result.followup.autoCreateTasks).toBe(false)
    expect(result.history.length).toBeGreaterThan(0)
    expect(result.history[0]?.area).toBe('Follow-up')
  })

  it('answers 409 when the version is stale', () => {
    const router = makeRouter()
    const staleBody = followupBody({ defaultIntervalDays: 6 })
    call(router, 'PUT', '/settings/followup', { body: followupBody({ defaultIntervalDays: 4 }) })
    const stale = statusOf(router, 'PUT', '/settings/followup', { body: staleBody })
    expect(stale).toBe(409)
    expect(data().settings.followupIntervalDays).toBe(4)
  })

  it('validates the product name', () => {
    const router = makeRouter()
    expect(statusOf(router, 'PUT', '/settings/general', { body: { productName: '   ' } })).toBe(400)
    expect(statusOf(router, 'PUT', '/settings/general', { body: { productName: 'x'.repeat(81) } })).toBe(400)
    const saved = call<SettingsView>(router, 'PUT', '/settings/general', { body: { productName: 'PCB / PCBA' } })
    expect(saved.general.productName).toBe('PCB / PCBA')
  })
})

describe('T18 settings: AI configuration', () => {
  it('rejects a non-https base URL and private hosts (SSRF guard)', () => {
    const router = makeRouter()
    const base = { provider: 'OPENAI_COMPATIBLE', apiKey: TEST_KEY, model: 'gpt-4o-mini', temperature: 0.2, maxTokens: 1024, maxDailyRuns: 100 }
    expect(statusOf(router, 'PUT', '/settings/ai', { body: { ...base, baseUrl: 'http://api.example.com/v1' } })).toBe(400)
    expect(statusOf(router, 'PUT', '/settings/ai', { body: { ...base, baseUrl: 'https://127.0.0.1/v1' } })).toBe(400)
    expect(statusOf(router, 'PUT', '/settings/ai', { body: { ...base, baseUrl: 'https://api.internal/v1' } })).toBe(400)
    expect(statusOf(router, 'PUT', '/settings/ai', { body: { ...base, baseUrl: 'not a url' } })).toBe(400)
  })

  it('validates provider, key, model, temperature, max tokens and the daily limit', () => {
    const router = makeRouter()
    const ok = {
      provider: 'OPENAI_COMPATIBLE',
      baseUrl: 'https://api.example.com/v1',
      apiKey: TEST_KEY,
      model: 'gpt-4o-mini',
      temperature: 0.2,
      maxTokens: 1024,
      maxDailyRuns: 100
    }
    expect(statusOf(router, 'PUT', '/settings/ai', { body: { ...ok, provider: 'SOMETHING' } })).toBe(400)
    expect(statusOf(router, 'PUT', '/settings/ai', { body: { ...ok, apiKey: '' } })).toBe(400)
    expect(statusOf(router, 'PUT', '/settings/ai', { body: { ...ok, apiKey: 'short' } })).toBe(400)
    expect(statusOf(router, 'PUT', '/settings/ai', { body: { ...ok, model: '  ' } })).toBe(400)
    expect(statusOf(router, 'PUT', '/settings/ai', { body: { ...ok, temperature: 1.5 } })).toBe(400)
    expect(statusOf(router, 'PUT', '/settings/ai', { body: { ...ok, maxTokens: 100 } })).toBe(400)
    expect(statusOf(router, 'PUT', '/settings/ai', { body: { ...ok, maxDailyRuns: 0 } })).toBe(400)
  })

  it('stores only the last four characters of the key and never returns it', () => {
    const router = makeRouter()
    const result = call<SettingsSaveResult>(router, 'PUT', '/settings/ai', {
      body: {
        provider: 'OPENAI_COMPATIBLE',
        baseUrl: 'https://api.example.com/v1',
        apiKey: TEST_KEY,
        model: 'gpt-4o-mini',
        temperature: 0.3,
        maxTokens: 2048,
        maxDailyRuns: 150
      }
    })
    expect(result.ai.apiKeyHint).toBe('••••cdef')
    expect(result.ai.baseUrl).toBe('https://api.example.com/v1')
    expect(result.changed).toContain('apiKey (replaced)')
    // Criterion: no response contains the plaintext key.
    const payload = JSON.stringify(call<SettingsView>(router, 'GET', '/settings'))
    expect(payload).not.toContain(TEST_KEY)
    expect(JSON.stringify(data().settings.ai)).not.toContain(TEST_KEY)
  })

  it('switching to NONE clears the base URL and the test reports NOT_CONFIGURED', () => {
    const router = makeRouter()
    call(router, 'PUT', '/settings/ai', {
      body: {
        provider: 'OPENAI_COMPATIBLE',
        baseUrl: 'https://api.example.com/v1',
        apiKey: TEST_KEY,
        model: 'gpt-4o-mini',
        temperature: 0.2,
        maxTokens: 1024,
        maxDailyRuns: 100
      }
    })
    const off = call<SettingsSaveResult>(router, 'PUT', '/settings/ai', {
      body: { provider: 'NONE', temperature: 0.2, maxTokens: 1024, maxDailyRuns: 100 }
    })
    expect(off.ai.baseUrl).toBeNull()
    const test = call<AiTestResult>(router, 'POST', '/settings/ai/test')
    expect(test.status).toBe('NOT_CONFIGURED')
  })

  it('an external provider test reports the saved configuration only', () => {
    const router = makeRouter()
    call(router, 'PUT', '/settings/ai', {
      body: {
        provider: 'AZURE_OPENAI',
        baseUrl: 'https://api.example.com/v1/',
        apiKey: TEST_KEY,
        model: 'gpt-4o-mini',
        temperature: 0.2,
        maxTokens: 1024,
        maxDailyRuns: 100
      }
    })
    const test = call<AiTestResult>(router, 'POST', '/settings/ai/test')
    expect(test.status).toBe('CONFIGURED')
    expect(test.message).toContain('not verified')
    expect(test.message).not.toContain(TEST_KEY)
  })
})

describe('T18 settings: backups and exports', () => {
  it('cannot start a backup while one is running', () => {
    const router = makeRouter()
    call(router, 'POST', '/backups')
    expect(statusOf(router, 'POST', '/backups')).toBe(409)
  })

  it('completes a manual backup with a checksum and size', () => {
    const router = makeRouter()
    const created = call<{ id: string; status: string }>(router, 'POST', '/backups')
    expect(created.id).toMatch(/^BK-\d{4}$/)
    expect(created.status).toBe('RUNNING')
    vi.advanceTimersByTime(2400)
    const list = call<BackupsView>(router, 'GET', '/backups')
    const done = list.records.find((b) => b.id === created.id)
    expect(done?.status).toBe('COMPLETED')
    expect(done?.checksum).toContain('sha256:')
    expect(done?.sizeMb).toBeGreaterThan(0)
    expect(list.lastSuccessful).toBeTypeOf('number')
  })

  it('exports every dataset without credentials or secrets', () => {
    const router = makeRouter()
    for (const dataset of ['companies', 'contacts', 'emails', 'followups', 'opportunities', 'suppressions']) {
      const result = call<ExportResult>(router, 'GET', `/exports/${dataset}`)
      expect(result.dataset).toBe(dataset)
      expect(result.note).toContain('never exported')
      const text = JSON.stringify(result.records).toLowerCase()
      for (const forbidden of ['password', 'apikey', 'api_key', 'credential', 'secret', 'token']) {
        expect(text).not.toContain(forbidden)
      }
    }
  })

  it('rejects an unknown dataset', () => {
    const router = makeRouter()
    expect(router.match('GET', '/exports/passwords')).toBeNull()
  })
})

describe('T18 settings: auto-create next follow-up task', () => {
  /** Drive the send pipeline until SMTP accepts the job (same helper as the T14 tests). */
  function acceptSend(router: MockRouter, companyId: number, contactId: string, taskId: number): void {
    const sent = call<{ id: number }>(router, 'POST', '/emails/send', {
      body: {
        accountId: 1001,
        companyId,
        contactId,
        subject: '[DEMO] auto-create test',
        body: 'Plain body.',
        approved: true,
        followupTaskId: taskId
      }
    })
    const job = data().email.jobs.find((j) => String(j.id) === String(sent.id))
    if (!job) throw new Error('job not created')
    for (let i = 0; i < 6 && job.status !== 'ACCEPTED'; i++) {
      vi.advanceTimersByTime(900)
      if (job.status === 'UNKNOWN') {
        call(router, 'POST', `/email-send-jobs/${job.id}/reconcile`, {
          body: { result: 'SENT', note: 'Found in the Sent folder' }
        })
      } else if (job.status === 'FAILED' && !job.permanent) {
        call(router, 'POST', `/email-send-jobs/${job.id}/retry`, { body: { approved: true } })
      }
    }
    expect(job.status).toBe('ACCEPTED')
  }

  function deliverable(): { companyId: number; contactId: string } {
    const company = data().companies.find(
      (c) =>
        !c.archivedAt &&
        !['DO_NOT_CONTACT', 'WON', 'LOST'].includes(c.leadStatus) &&
        // No open follow-up task yet, otherwise POST /followups rejects the duplicate.
        !data().tasks.some((t) => t.companyId === c.id && t.kind !== 'TASK' && (!t.state || t.state === 'PENDING')) &&
        data().crm.contacts.some((x) => x.companyId === c.id && x.emailStatus === 'VALID' && !!x.email && !x.archived)
    )
    if (!company) throw new Error('no company with a deliverable contact')
    const contact = data().crm.contacts.find(
      (x) => x.companyId === company.id && x.emailStatus === 'VALID' && !!x.email && !x.archived
    )
    if (!contact) throw new Error('no contact')
    return { companyId: company.id, contactId: contact.id }
  }

  function day(offset = 0): string {
    const d = new Date(Date.now() + offset * 86_400_000)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  it('creates the next step while the setting is on', () => {
    const router = makeRouter()
    const { companyId, contactId } = deliverable()
    const created = call<FollowupTaskFull>(router, 'POST', '/followups', {
      body: { companyId, contactId, kind: 'EMAIL', ruleId: 'FR-2', dueAt: day(0) }
    })
    acceptSend(router, companyId, contactId, created.id)
    const after = call<FollowupTaskFull>(router, 'GET', `/followups/${created.id}`)
    expect(after.state).toBe('COMPLETED')
    expect(after.history.some((x) => x.event === 'Next step scheduled')).toBe(true)
  })

  it('stops the chain when the setting is off', () => {
    const router = makeRouter()
    call(router, 'PUT', '/settings/followup', { body: followupBody({ autoCreateTasks: false }) })
    expect(data().settings.autoCreateTasks).toBe(false)
    const { companyId, contactId } = deliverable()
    const created = call<FollowupTaskFull>(router, 'POST', '/followups', {
      body: { companyId, contactId, kind: 'EMAIL', ruleId: 'FR-2', dueAt: day(0) }
    })
    const before = data().tasks.length
    acceptSend(router, companyId, contactId, created.id)
    const after = call<FollowupTaskFull>(router, 'GET', `/followups/${created.id}`)
    expect(after.state).toBe('COMPLETED')
    expect(after.outcome).toBe('EMAIL_SENT')
    expect(after.history.some((x) => x.event === 'Next step scheduled')).toBe(false)
    expect(data().tasks.length).toBe(before)
  })
})
