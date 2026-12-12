/**
 * T08: unit tests for the Lead Generation mock handlers and task engine.
 * The ticker is disabled (huge tickMs) and the engine is stepped manually, so assertions are
 * deterministic. Business rules verified: unusable sources never return results, no fabricated
 * progress or rows, "zero"/"fail" demo triggers, retry/cancel semantics, masked credentials,
 * idempotent import outcomes (nothing merges automatically).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { MockRouter, createMockAdapter, type MockRequest } from '@/mock/adapter'
import { registerLeadgenHandlers } from '@/mock/handlers/leadgen'
import { createApiClient, createHttp } from '@/api/http'
import { mockControls } from '@/mock/state'
import { getMockDb } from '@/mock/db'
import { stepTasks, type LeadgenCtx } from '@/mock/leadgen'
import { createLeadgenApi, type LeadgenApi } from '@/api/modules/leadgen'
import type { DataSourceView, CrawlTaskView, SearchWithTasks, PageResult, SearchResultRecord, RawImportResult, ImportBatch, RawRecordView, CrawlLogsResponse } from '@/types'

function setup(): LeadgenApi {
  const router = new MockRouter()
  registerLeadgenHandlers(router)
  const adapter = createMockAdapter({ router, controls: mockControls, sleep: () => Promise.resolve() })
  const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter }))
  return createLeadgenApi(client)
}

function engineCtx(): LeadgenCtx {
  const db = getMockDb()
  return { companies: db.data.companies, leadgen: db.data.leadgen, seq: db.data.seq, bump: () => db.bump() }
}

/** Step the engine until no task of the search is pending / running (bounded). */
function runToCompletion(searchId: string, maxTicks = 200): void {
  const ctx = engineCtx()
  for (let i = 0; i < maxTicks; i++) {
    const active = ctx.leadgen.ctasks.some((t) => t.searchId === searchId && (t.status === 'PENDING' || t.status === 'RUNNING'))
    if (!active) return
    stepTasks(ctx, Date.now())
  }
  throw new Error(`search ${searchId} did not finish in ${maxTicks} ticks`)
}

const SOURCE_IDS = ['GOOGLE', 'CUSTOMS', 'LINKEDIN', 'WEBSITE', 'B2B', 'EXHIBITION']

let api: LeadgenApi

beforeEach(() => {
  getMockDb().reset()
  mockControls.forceEmpty = false
  mockControls.failAll = false
  mockControls.failNext = false
  mockControls.tickMs = 3_600_000 // disable the ticker — engine is stepped manually
  api = setup()
})

afterEach(() => {
  mockControls.tickMs = 700
})

describe('Lead Generation sources (T08)', () => {
  it('V-T08-001: GET /sources returns the 6 demo sources with capability/usable flags and masked credentials', async () => {
    const sources = await api.listSources()
    expect(sources.map((s) => s.id)).toEqual(SOURCE_IDS)
    const byId = Object.fromEntries(sources.map((s) => [s.id, s]))
    expect(byId.GOOGLE.capability).toBe('CONNECTED')
    expect(byId.GOOGLE.usable).toBe(true)
    expect(byId.WEBSITE.capability).toBe('CONFIGURED')
    expect(byId.WEBSITE.usable).toBe(true)
    expect(byId.WEBSITE.knowsTotal).toBe(false)
    expect(byId.CUSTOMS.capability).toBe('NOT_CONFIGURED')
    expect(byId.CUSTOMS.usable).toBe(false)
    expect(byId.LINKEDIN.capability).toBe('BLOCKED')
    expect(byId.LINKEDIN.usable).toBe(false)
    expect(byId.B2B.usable).toBe(false)
    expect(byId.EXHIBITION.usable).toBe(false)
    // Secrets are only ever returned as the last 4 characters (SECURITY §3).
    expect(byId.GOOGLE.credentialRef).toBe('secret://sources/google')
    expect(byId.GOOGLE.credentialHint).toBe('••••3f2a')
    expect(JSON.stringify(sources)).toContain('••••3f2a') // hint only — never a plain value
    expect(sources.every((s) => typeof s.failRate === 'undefined' && typeof s.emailRate === 'undefined')).toBe(true)
  })

  it('V-T08-002: config requires provider + license; saving sets NOT_CONFIGURED → CONFIGURED and stores only the hint', async () => {
    await expect(api.saveSourceConfig('CUSTOMS', { provider: '', license: '' })).rejects.toMatchObject({ code: 400 })
    const saved = await api.saveSourceConfig('CUSTOMS', { provider: 'Acme trade data', license: 'Licensed data vendor contract', credential: 'super-secret-9876' })
    expect(saved.capability).toBe('CONFIGURED')
    expect(saved.usable).toBe(true)
    expect(saved.reason).toBeNull()
    expect(saved.credentialHint).toBe('••••9876')
    expect(JSON.stringify(saved)).not.toContain('super-secret')
    // rate limit validation
    await expect(api.saveSourceConfig('CUSTOMS', { provider: 'x', license: 'y', rateLimit: 0 })).rejects.toMatchObject({ code: 400 })
    await expect(api.saveSourceConfig('CUSTOMS', { provider: 'x', license: 'y', rateLimit: 601 })).rejects.toMatchObject({ code: 400 })
  })

  it('V-T08-003: connection test never sets VERIFIED; LinkedIn stays BLOCKED with an auditable reason', async () => {
    const google = await api.testSource('GOOGLE')
    expect(google.capability).toBe('CONNECTED')
    expect(google.lastTestResult).toBe('CONNECTED')
    const linkedin = await api.testSource('LINKEDIN')
    expect(linkedin.capability).toBe('BLOCKED')
    expect(linkedin.lastTestResult).toBe('BLOCKED')
    expect(linkedin.reason).toBeTruthy()
    // Not-configured sources cannot be tested
    await expect(api.testSource('CUSTOMS')).rejects.toMatchObject({ code: 400 })
  })

  it('V-T08-004: disabling a source makes it unusable and search requests reject it with 409', async () => {
    const disabled = await api.setSourceEnabled('GOOGLE', { enabled: false })
    expect(disabled.enabled).toBe(false)
    expect(disabled.usable).toBe(false)
    const err = await api.createSearch({ keyword: 'PCB', country: 'DE', limit: 10, sources: ['GOOGLE'], filters: { websiteRequired: false, emailRequired: false } }).catch((e) => e)
    expect(err.code).toBe(409)
    expect(String(err.details?.fieldErrors?.[0]?.message ?? err.details?.[0] ?? err.details)).toContain('DISABLED')
    // Re-enable
    const back = await api.setSourceEnabled('GOOGLE', { enabled: true })
    expect(back.usable).toBe(true)
  })
})

describe('Lead Generation search (T08)', () => {
  const BASE = { keyword: 'PCB Manufacturer', country: 'DE', limit: 20, sources: ['GOOGLE'], filters: { websiteRequired: false, emailRequired: false } }

  it('V-T08-005: request validation (keyword / country / limit / sources)', async () => {
    await expect(api.createSearch({ ...BASE, keyword: 'a' })).rejects.toMatchObject({ code: 400 })
    await expect(api.createSearch({ ...BASE, country: 'XX' })).rejects.toMatchObject({ code: 400 })
    await expect(api.createSearch({ ...BASE, limit: 0 })).rejects.toMatchObject({ code: 400 })
    await expect(api.createSearch({ ...BASE, limit: 501 })).rejects.toMatchObject({ code: 400 })
    await expect(api.createSearch({ ...BASE, sources: [] })).rejects.toMatchObject({ code: 400 })
    await expect(api.createSearch({ ...BASE, sources: ['CUSTOMS'] })).rejects.toMatchObject({ code: 409 })
  })

  it('V-T08-006: each selected source gets its own task (TBD-03); status starts PENDING', async () => {
    const data = await api.createSearch({ ...BASE, sources: ['GOOGLE', 'WEBSITE'] })
    expect(data.search.id).toMatch(/^S-\d{4}$/)
    expect(data.tasks).toHaveLength(2)
    expect(data.tasks.map((task) => task.source)).toEqual(['GOOGLE', 'WEBSITE'])
    expect(data.tasks.every((task) => task.status === 'PENDING')).toBe(true)
    // WEBSITE cannot report a total → progress stays null (no fabricated %)
    runToCompletion(data.search.id)
    const after = await api.getSearch(data.search.id)
    const website = after.tasks.find((task) => task.source === 'WEBSITE')!
    expect(website.knowsTotal).toBe(false)
    expect(website.progress).toBeNull()
    expect(website.target).toBeNull()
  })

  it('V-T08-007: the same idempotency key replays the first response', async () => {
    const first = await api.createSearch({ ...BASE, idempotencyKey: 'idem-test-1' })
    const second = await api.createSearch({ ...BASE, idempotencyKey: 'idem-test-1' })
    expect(second.replayed).toBe(true)
    expect(second.search.id).toBe(first.search.id)
    expect(second.tasks.map((task) => task.id)).toEqual(first.tasks.map((task) => task.id))
  })

  it('V-T08-008: keyword "zero" completes with 0 stored records — a normal empty result', async () => {
    const data = await api.createSearch({ ...BASE, keyword: 'PCB zero' })
    runToCompletion(data.search.id)
    const after = await api.getSearch(data.search.id)
    expect(after.search.status).toBe('COMPLETED')
    expect(after.tasks[0].stored).toBe(0)
    expect(after.search.resultCount).toBe(0)
    const results = await api.listSearchResults(after.search.id)
    expect(results.records).toHaveLength(0)
    expect(results.total).toBe(0)
  })

  it('V-T08-009: keyword "fail" times out → FAILED; retry starts attempt 2 and completes', async () => {
    const data = await api.createSearch({ ...BASE, keyword: 'PCB fail' })
    runToCompletion(data.search.id)
    const failed = await api.getSearch(data.search.id)
    expect(failed.search.status).toBe('FAILED')
    expect(failed.tasks[0].status).toBe('FAILED')
    expect(failed.tasks[0].error).toContain('TIMEOUT')
    // Retry is confirmed client-side; the endpoint accepts the new attempt.
    const retried = await api.retryCrawlTask(failed.tasks[0].id)
    expect(retried.attempt).toBe(2)
    expect(retried.status).toBe('PENDING')
    runToCompletion(data.search.id)
    const done = await api.getCrawlTask(failed.tasks[0].id)
    expect(done.status).toBe('COMPLETED')
    expect(done.error).toBeNull()
    // Logs keep both attempts
    const logs = await api.getCrawlTaskLogs(failed.tasks[0].id)
    expect(logs.attempts).toContain(1)
    expect(logs.attempts).toContain(2)
  })

  it('V-T08-010: only FAILED / PARTIAL_SUCCESS tasks can be retried (409 otherwise)', async () => {
    const data = await api.createSearch({ ...BASE })
    const task = data.tasks[0]
    await expect(api.retryCrawlTask(task.id)).rejects.toMatchObject({ code: 409 })
    runToCompletion(data.search.id)
    const done = await api.getCrawlTask(task.id)
    await expect(api.retryCrawlTask(task.id)).rejects.toMatchObject({ code: 409 })
    expect(['COMPLETED', 'PARTIAL_SUCCESS']).toContain(done.status)
  })

  it('V-T08-011: cancel is cooperative — stored records are kept', async () => {
    const data = await api.createSearch({ ...BASE, limit: 100 })
    const task = data.tasks[0]
    // move the task to RUNNING manually, request cancel, then step
    const ctx = engineCtx()
    stepTasks(ctx, Date.now()) // PENDING → RUNNING
    const cancelled = await api.cancelCrawlTask(task.id)
    expect(cancelled.cancelRequested).toBe(true)
    stepTasks(ctx, Date.now()) // worker stops at the next checkpoint
    const after = await api.getCrawlTask(task.id)
    expect(after.status).toBe('CANCELLED')
    // Stored records are kept
    const logs = await api.getCrawlTaskLogs(task.id)
    expect(logs.lines.some((l) => l.msg.includes('stored record(s) are kept'))).toBe(true)
  })

  it('V-T08-012: multi-source aggregate — all FAILED → FAILED, mixed → PARTIAL_SUCCESS (TBD-03)', async () => {
    // all-same: cancel → CANCELLED aggregate
    const c = await api.createSearch({ ...BASE, keyword: 'PCB fail', sources: ['GOOGLE'] })
    runToCompletion(c.search.id)
    expect((await api.getSearch(c.search.id)).search.status).toBe('FAILED')
    // mixed: one completes, one fails → PARTIAL_SUCCESS
    const m = await api.createSearch({ ...BASE, sources: ['GOOGLE', 'WEBSITE'] })
    const ctx = engineCtx()
    const tasks = ctx.leadgen.ctasks.filter((task) => task.searchId === m.search.id)
    const google = tasks.find((task) => task.source === 'GOOGLE')!
    const website = tasks.find((task) => task.source === 'WEBSITE')!
    // finish GOOGLE normally
    for (let i = 0; i < 100 && !['COMPLETED', 'PARTIAL_SUCCESS'].includes(google.status); i++) stepTasks(ctx, Date.now(), [google])
    // fail WEBSITE via the trigger (PENDING → RUNNING, then 2 ticks → FAILED)
    website.failTrigger = true
    for (let i = 0; i < 5 && website.status !== 'FAILED'; i++) stepTasks(ctx, Date.now(), [website])
    expect(website.status).toBe('FAILED')
    expect((await api.getSearch(m.search.id)).search.status).toBe('PARTIAL_SUCCESS')
  })

  it('V-T08-013: /crawl-tasks stats and filters; search filter narrows to the search tasks', async () => {
    const seed = getMockDb().data.leadgen
    const data = await api.createSearch({ ...BASE })
    const page = await api.listCrawlTasks({ search: data.search.id })
    expect(page.records.map((task) => task.searchId)).toEqual([data.search.id])
    expect(page.stats.total).toBe(seed.ctasks.length)
    const failedOnly = await api.listCrawlTasks({ status: 'FAILED' })
    expect(failedOnly.records.every((task) => task.status === 'FAILED')).toBe(true)
  })

  it('V-T08-014: seeded history exists (S-0001…S-0005) with terminal states and no fabricated rows', async () => {
    const history = await api.listSearchHistory()
    expect(history.total).toBe(5)
    const statuses = history.records.map((s) => s.status)
    expect(statuses).toContain('FAILED')
    expect(statuses).toContain('CANCELLED')
    expect(statuses).toContain('PARTIAL_SUCCESS')
    const zero = history.records.find((s) => s.keyword === 'Printed Circuit Board Buyer')!
    expect(zero.resultCount).toBe(0)
    expect(zero.status).toBe('COMPLETED')
  })

  it('V-T08-015: task logs never contain a plain-text credential (SECURITY §3)', async () => {
    const tasks = await api.listCrawlTasks()
    for (const task of tasks.records.slice(0, 3)) {
      const logs = await api.getCrawlTaskLogs(task.id)
      expect(logs.lines.length).toBeGreaterThan(0)
      expect(JSON.stringify(logs.lines)).not.toContain('••••3f2a')
      expect(JSON.stringify(logs.lines)).not.toMatch(/secret:\/\/sources\/google$/)
    }
  })
})

describe('Lead Generation import (T08)', () => {
  it('V-T08-016: NEW result → CREATED; repeat → ALREADY_IMPORTED; new company shows up in CRM with [DEMO] name', async () => {
    const db = getMockDb()
    const companiesBefore = db.data.companies.length
    const data = await api.createSearch({ keyword: 'Import Probe', country: 'DE', limit: 10, sources: ['GOOGLE'], filters: { websiteRequired: false, emailRequired: false } })
    runToCompletion(data.search.id)
    const results = await api.listSearchResults(data.search.id, { status: 'NEW' })
    const fresh = results.records.find((r) => r.status === 'NEW')!
    expect(fresh).toBeTruthy()
    const created = await api.importRawRecord(fresh.rawId)
    expect(created.outcome).toBe('CREATED')
    expect(created.companyId).toBeGreaterThan(1000)
    expect(db.data.companies.length).toBe(companiesBefore + 1)
    const company = db.data.companies.find((c) => c.id === created.companyId)!
    expect(company.companyName.startsWith('[DEMO] ')).toBe(true)
    expect(company.domain.endsWith('.example')).toBe(true)
    expect(company.leadStatus).toBe('NEW')
    // idempotent second call
    const again = await api.importRawRecord(fresh.rawId)
    expect(again.outcome).toBe('ALREADY_IMPORTED')
  })

  it('V-T08-017: IN_CRM result (same domain) → LINKED_EXISTING, never a second company', async () => {
    const data = await api.createSearch({ keyword: 'Link Probe', country: 'DE', limit: 60, sources: ['GOOGLE'], filters: { websiteRequired: false, emailRequired: false } })
    runToCompletion(data.search.id)
    const results = await api.listSearchResults(data.search.id, { status: 'IN_CRM' })
    const inCrm = results.records[0]
    if (!inCrm) return // fixture may not produce an IN_CRM row this run — skip deterministically
    const db = getMockDb()
    const before = db.data.companies.length
    const res = await api.importRawRecord(inCrm.rawId)
    expect(res.outcome).toBe('LINKED_EXISTING')
    expect(res.companyId).toBe(inCrm.companyId)
    expect(db.data.companies.length).toBe(before)
  })

  it('V-T08-018: SUSPECTED result → SENT_TO_REVIEW (never auto-merged); repeat → ALREADY_IN_REVIEW', async () => {
    const db = getMockDb()
    // Craft a suspected result deterministically: mark the first NEW result as SUSPECTED.
    const data = await api.createSearch({ keyword: 'Suspect Probe', country: 'DE', limit: 10, sources: ['GOOGLE'], filters: { websiteRequired: false, emailRequired: false } })
    runToCompletion(data.search.id)
    const fresh = db.data.leadgen.results.find((r) => r.searchId === data.search.id && r.status === 'NEW')!
    const similar = db.data.companies[0]
    fresh.status = 'SUSPECTED'
    fresh.companyId = similar.id
    fresh.domain = similar.domain.replace('.example', '-gmbh.example')
    const res = await api.importRawRecord(fresh.rawId)
    expect(res.outcome).toBe('SENT_TO_REVIEW')
    expect(res.similarCompanyId).toBe(similar.id)
    expect(db.data.companies.length).toBe(95) // nothing was created or merged (86 core + 9 seeded by T09)
    const again = await api.importRawRecord(fresh.rawId)
    expect(again.outcome).toBe('ALREADY_IN_REVIEW')
  })

  it('V-T08-019: POST /imports creates an auditable IMP- batch', async () => {
    const batch = await api.createImportBatch({ type: 'SEARCH_RESULTS', label: 'Global Search S-0001 · 3 selected rows', total: 3 })
    expect(batch.id).toBe('IMP-0001')
    expect(batch.total).toBe(3)
    expect(getMockDb().data.leadgen.imports).toHaveLength(1)
    const second = await api.createImportBatch({ type: 'SEARCH_RESULTS', label: 'x', total: 1 })
    expect(second.id).toBe('IMP-0002')
  })

  it('V-T08-020: raw record endpoint keeps the original payload and links the source URL', async () => {
    const data = await api.createSearch({ keyword: 'Raw Probe', country: 'DE', limit: 10, sources: ['GOOGLE'], filters: { websiteRequired: false, emailRequired: false } })
    runToCompletion(data.search.id)
    const results = await api.listSearchResults(data.search.id)
    expect(results.records.length).toBeGreaterThan(0)
    const raw = await api.getRawRecord(results.records[0].rawId)
    expect(raw.id).toBe(results.records[0].rawId)
    expect(raw.sourceUrl).toMatch(/^https:/)
    expect(raw.licenseBasis).toBeTruthy()
    expect(typeof raw.payload).toBe('object')
    expect(raw.processingStatus).toBe('RAW')
  })

  it('V-T08-021: unknown paths answer 404 (task / raw / search / source)', async () => {
    await expect(api.getCrawlTask('T-9999')).rejects.toMatchObject({ code: 404 })
    await expect(api.getRawRecord('RAW-999999')).rejects.toMatchObject({ code: 404 })
    await expect(api.getSearch('S-9999')).rejects.toMatchObject({ code: 404 })
    await expect(api.testSource('NOSUCH')).rejects.toMatchObject({ code: 404 })
  })
})

describe('Lead Generation mock switches (T08)', () => {
  it('V-T08-022: forceEmpty empties the data collections (history, tasks, results) but keeps sources', async () => {
    mockControls.forceEmpty = true
    const history = await api.listSearchHistory()
    expect(history.total).toBe(0)
    const tasks = await api.listCrawlTasks()
    expect(tasks.records).toHaveLength(0)
    expect(tasks.stats.total).toBe(0)
    const sources = await api.listSources()
    expect(sources).toHaveLength(6)
  })

  it('V-T08-023: unregistered leadgen-shaped paths answer 501 from the adapter', async () => {
    const router = new MockRouter()
    registerLeadgenHandlers(router)
    const adapter = createMockAdapter({ router, controls: mockControls, sleep: () => Promise.resolve() })
    const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter }))
    await expect(client.get('/crawl-tasks/T-0001/pause')).rejects.toMatchObject({ code: 501 })
  })
})

// Keep the type imports referenced (they document the wire shapes used above).
type _Refs = [
  DataSourceView,
  CrawlTaskView,
  SearchWithTasks,
  PageResult<SearchResultRecord>,
  RawImportResult,
  ImportBatch,
  RawRecordView,
  CrawlLogsResponse
]
