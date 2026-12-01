/**
 * T08: Lead Generation mock handlers — port of prototype mock-leadgen.js endpoints:
 * sources (config / test / enable), searches, search history, crawl tasks (retry / cancel / logs),
 * raw records and the idempotent per-record import. POST /imports is the minimal candidate batch
 * endpoint used by the import flow; T09 extends it into the full Import History (IMP- batches).
 *
 * Business rules carried over:
 * - NOT_CONFIGURED / BLOCKED / disabled sources are rejected with 409 (per-source reason).
 * - A connection test never sets VERIFIED; LinkedIn keeps answering BLOCKED.
 * - Secrets are only ever returned as the last 4 characters (credentialHint).
 * - Results are never fabricated: a "zero" keyword completes with 0 stored records.
 * - Retry keeps attempts and logs; cancel is cooperative and keeps stored records.
 * - Import outcomes: exact domain match links, suspected duplicates go to review, nothing merges.
 */
import type { MockRouter, MockRequest } from '../adapter'
import type { CrawlTaskView, DataSourceView, SearchSummary } from '@/types'
import type { LeadgenData, MockCrawlTask, MockSearch, MockSource } from '../types'
import { getMockDb } from '../db'
import { ok, fail, paginate, clean, toInt } from '../util'
import { visible } from '../state'
import { DEMO_COUNTRIES } from '../seed/core'
import { aggregateStatus, createSearch, ensureTicker, usableSource, type LeadgenCtx, type SearchBody } from '../leadgen'

const TERMINAL: readonly string[] = ['COMPLETED', 'PARTIAL_SUCCESS', 'FAILED', 'CANCELLED']

function sourceName(ctx: LeadgenCtx, id: string): string {
  return ctx.leadgen.sources.find((s) => s.id === id)?.name ?? id
}

/** Prototype `sourceView` — strips the demo simulation knobs. */
function sourceView(s: MockSource, ctasks: MockCrawlTask[]): DataSourceView {
  const { failRate: _f, missingWebsite: _m, emailRate: _e, ...v } = s
  const ts = ctasks.filter((t) => t.source === s.id).sort((a, b) => b.createdAt - a.createdAt)
  return {
    ...v,
    usable: usableSource(s),
    lastRunAt: ts[0] ? ts[0].createdAt : null,
    lastRunStatus: ts[0] ? ts[0].status : null,
    taskCount: ts.length
  }
}

/** Prototype `taskView`. */
function taskView(t: MockCrawlTask, name: string): CrawlTaskView {
  return {
    id: t.id,
    searchId: t.searchId,
    source: t.source,
    sourceName: name,
    keyword: t.keyword,
    countryCode: t.countryCode,
    countryName: t.countryName,
    limit: t.limit,
    status: t.status,
    attempt: t.attempt,
    found: t.found,
    stored: t.stored,
    duplicates: t.duplicates,
    failed: t.failed,
    filtered: t.filtered,
    knowsTotal: t.knowsTotal,
    target: t.knowsTotal ? t.target : null,
    progress: t.knowsTotal
      ? t.target
        ? Math.min(100, Math.round((t.processed / t.target) * 100))
        : TERMINAL.includes(t.status) || t.status === 'RUNNING'
          ? 100
          : 0
      : null,
    createdAt: t.createdAt,
    startedAt: t.startedAt,
    finishedAt: t.finishedAt,
    error: t.error,
    cancelRequested: t.cancelRequested
  }
}

/** Prototype `searchView`. */
function searchView(ctx: LeadgenCtx, se: MockSearch, resultCount: number): SearchSummary {
  return {
    id: se.id,
    keyword: se.keyword,
    countryCode: se.countryCode,
    countryName: se.countryName,
    region: se.region,
    industry: se.industry,
    product: se.product,
    companyType: se.companyType,
    limit: se.limit,
    sources: se.sources,
    filters: se.filters,
    createdAt: se.createdAt,
    status: aggregateStatus(ctx.leadgen, se.id),
    resultCount,
    taskIds: ctx.leadgen.ctasks.filter((t) => t.searchId === se.id).map((t) => t.id),
    idempotencyKey: se.idempotencyKey
  }
}

function countResults(ctx: LeadgenCtx, searchId: string): number {
  return ctx.leadgen.results.filter((r) => r.searchId === searchId).length
}

function sortRows<T extends Record<string, unknown>>(rows: T[], q: Record<string, unknown>): T[] {
  const sort = clean(q.sort)
  if (!sort) return rows
  const [k, d] = sort.split(',')
  const key = k as keyof T & string
  return rows.slice().sort((a, b) => {
    const x = a[key]
    const y = b[key]
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    return (x > y ? 1 : x < y ? -1 : 0) * (d === 'desc' ? -1 : 1)
  })
}

function page<T>(rows: T[], q: Record<string, unknown>): ReturnType<typeof paginate<T>> {
  return paginate(rows, q.page, q.size, 10)
}

function ctxOf(): LeadgenCtx {
  const db = getMockDb()
  return { companies: db.data.companies, leadgen: db.data.leadgen, seq: db.data.seq, bump: () => db.bump() }
}

function logTask(ctx: LeadgenCtx, id: string, level: 'INFO' | 'WARN' | 'ERROR', msg: string, at?: number): void {
  const attempt = ctx.leadgen.ctasks.find((t) => t.id === id)?.attempt ?? 1
  ;(ctx.leadgen.logs[id] = ctx.leadgen.logs[id] || []).push({ at: at || Date.now(), level, attempt, msg })
}

/** Latest-dated first, like the prototype (`sort:'createdAt,desc'` default). */
function withDefaultSort(q: Record<string, unknown>): Record<string, unknown> {
  return q.sort ? q : { ...q, sort: 'createdAt,desc' }
}

export function registerLeadgenHandlers(router: MockRouter): void {
  const ctx = ctxOf()
  const leadgen = ctx.leadgen
  const getSource = (id: string): MockSource => {
    const s = leadgen.sources.find((x) => x.id === id)
    if (!s) throw fail(404, 'Source not found')
    return s
  }
  const getTask = (id: string): MockCrawlTask => {
    const t = ctx.leadgen.ctasks.find((x) => x.id === id)
    if (!t) throw fail(404, `Crawl task ${id} not found`)
    return t
  }

  // ---------- sources ----------
  router.register('GET', /^\/sources$/, () => ok(leadgen.sources.map((s) => sourceView(s, ctx.leadgen.ctasks))))

  // candidate endpoint (API-SPEC §11)
  router.register('PUT', /^\/sources\/([A-Z]+)\/config$/, (req: MockRequest) => {
    const s = getSource(req.params[0])
    const body = (req.body ?? {}) as Record<string, unknown>
    const prov = clean(body.provider)
    const lic = clean(body.license)
    if (!prov || !lic) throw fail(400, 'provider and license basis are required')
    const rl = body.rateLimit === '' || body.rateLimit == null ? null : toInt(body.rateLimit, Number.NaN)
    if (rl !== null && (!Number.isInteger(rl) || rl < 1 || rl > 600)) throw fail(400, 'rate limit must be an integer 1–600')
    s.provider = prov
    s.license = lic
    s.rateLimit = rl
    s.scope = clean(body.scope).slice(0, 500)
    if (clean(body.credential)) {
      s.credentialRef = `secret://sources/${s.id.toLowerCase()}`
      s.credentialHint = `••••${clean(body.credential).slice(-4)}` // the value itself is never stored or returned
    }
    if (s.capability === 'NOT_CONFIGURED') {
      s.capability = 'CONFIGURED'
      s.reason = null
    } else if (s.capability === 'CONNECTED') {
      s.capability = 'CONFIGURED' // config changed → re-test required
    }
    ctx.bump()
    return ok(sourceView(s, ctx.leadgen.ctasks))
  })

  // candidate endpoint (API-SPEC §11)
  router.register('POST', /^\/sources\/([A-Z]+)\/test$/, (req: MockRequest) => {
    const s = getSource(req.params[0])
    if (s.capability === 'NOT_CONFIGURED') throw fail(400, `${s.name} is not configured — configure it before testing`)
    s.lastTestAt = Date.now()
    if (s.id === 'LINKEDIN') {
      s.capability = 'BLOCKED'
      s.lastTestResult = 'BLOCKED'
      s.lastTestMessage = '403 — API product access not approved for this application.'
      s.reason = 'API product access not approved. Logged-in profile scraping is not allowed.'
    } else {
      if (s.capability !== 'VERIFIED') s.capability = 'CONNECTED'
      s.lastTestResult = 'CONNECTED'
      s.lastTestMessage = `Authenticated and reached the endpoint in ${120 + Math.floor(Math.random() * 300)} ms (demo). A connection test does not verify field mapping.`
    }
    ctx.bump()
    return ok(sourceView(s, ctx.leadgen.ctasks))
  })

  router.register('PUT', /^\/sources\/([A-Z]+)\/enabled$/, (req: MockRequest) => {
    const s = getSource(req.params[0])
    const body = (req.body ?? {}) as Record<string, unknown>
    s.enabled = body.enabled === true
    ctx.bump()
    return ok(sourceView(s, ctx.leadgen.ctasks))
  })

  // ---------- search ----------
  router.register('POST', /^\/search$/, (req: MockRequest) => {
    const q = (req.body ?? {}) as Record<string, unknown>
    const idem = clean(q.idempotencyKey)
    if (idem) {
      const ex = ctx.leadgen.searches.find((s) => s.idempotencyKey === idem)
      if (ex) {
        return ok({
          search: searchView(ctx, ex, countResults(ctx, ex.id)),
          tasks: ctx.leadgen.ctasks.filter((t) => t.searchId === ex.id).map((t) => taskView(t, sourceName(ctx, t.source))),
          replayed: true
        })
      }
    }
    const kw = clean(q.keyword)
    if (kw.length < 2 || kw.length > 200) throw fail(400, 'keyword must be 2–200 characters')
    if (typeof q.country !== 'string' || !DEMO_COUNTRIES.some(([c]) => c === q.country)) {
      throw fail(400, 'country must be a supported ISO country code')
    }
    const lim = toInt(q.limit, Number.NaN)
    if (!Number.isInteger(lim) || lim < 1 || lim > 500) throw fail(400, 'limit must be an integer between 1 and 500 (TBD-21)')
    const ids = [...new Set(Array.isArray(q.sources) ? q.sources.map(String) : [])]
    if (!ids.length) throw fail(400, 'select at least one source')
    const bad = ids
      .map((i) => {
        const s = ctx.leadgen.sources.find((x) => x.id === i)
        if (!s) return `${i}: unknown source`
        if (!usableSource(s)) return `${s.name}: ${s.enabled ? s.capability : 'DISABLED'}${s.reason ? ` — ${s.reason}` : ''}`
        return null
      })
      .filter((x): x is string => x !== null)
    if (bad.length) throw fail(409, 'Some selected sources cannot be used', bad)
    const body: SearchBody = { ...(q as unknown as SearchBody), keyword: kw, limit: lim, sources: ids }
    const se = createSearch(ctx, body, Date.now())
    ctx.bump()
    ensureTicker(ctx)
    return ok({
      search: searchView(ctx, se, 0),
      tasks: ctx.leadgen.ctasks.filter((t) => t.searchId === se.id).map((t) => taskView(t, sourceName(ctx, t.source)))
    })
  })

  // candidate endpoint (API-SPEC §11)
  router.register('GET', /^\/search-history$/, (req: MockRequest) => {
    const q = withDefaultSort(req.query)
    let rows = visible(ctx.leadgen.searches).map((se) => searchView(ctx, se, countResults(ctx, se.id)))
    const keyword = clean(q.keyword).toLowerCase()
    if (keyword) rows = rows.filter((s) => s.id.toLowerCase().includes(keyword) || s.keyword.toLowerCase().includes(keyword))
    if (clean(q.country)) rows = rows.filter((s) => s.countryCode === q.country)
    if (clean(q.source)) rows = rows.filter((s) => s.sources.includes(String(q.source)))
    if (clean(q.status)) rows = rows.filter((s) => s.status === q.status)
    return ok(page(sortRows(rows as unknown as Record<string, unknown>[], q), q))
  })

  router.register('GET', /^\/searches\/(S-\d+)$/, (req: MockRequest) => {
    const se = ctx.leadgen.searches.find((s) => s.id === req.params[0])
    if (!se) throw fail(404, `Search ${req.params[0]} not found`)
    return ok({
      search: searchView(ctx, se, countResults(ctx, se.id)),
      tasks: ctx.leadgen.ctasks.filter((t) => t.searchId === se.id).map((t) => taskView(t, sourceName(ctx, t.source)))
    })
  })

  // candidate endpoint (API-SPEC §11) — spec only has GET /crawl-tasks/{id}/results (TBD-03/07)
  router.register('GET', /^\/searches\/(S-\d+)\/results$/, (req: MockRequest) => {
    if (!ctx.leadgen.searches.some((s) => s.id === req.params[0])) throw fail(404, `Search ${req.params[0]} not found`)
    let rows = visible(ctx.leadgen.results).filter((r) => r.searchId === req.params[0])
    const q = withDefaultSort(req.query)
    const kw = clean(q.q).toLowerCase()
    if (kw) rows = rows.filter((r) => r.companyName.toLowerCase().includes(kw) || r.domain.includes(kw))
    if (clean(q.source)) rows = rows.filter((r) => r.source === q.source)
    if (clean(q.status)) rows = rows.filter((r) => r.status === q.status)
    return ok(page(sortRows(rows as unknown as Record<string, unknown>[], q), q))
  })

  // ---------- crawl tasks ----------
  router.register('GET', /^\/crawl-tasks$/, (req: MockRequest) => {
    const all = visible(ctx.leadgen.ctasks).map((t) => taskView(t, sourceName(ctx, t.source)))
    let rows = all
    const cnt = (s: string) => all.filter((t) => t.status === s).length
    const stats = {
      total: all.length,
      pending: cnt('PENDING'),
      running: cnt('RUNNING'),
      completed: cnt('COMPLETED'),
      partial: cnt('PARTIAL_SUCCESS'),
      failed: cnt('FAILED'),
      cancelled: cnt('CANCELLED')
    }
    const q = withDefaultSort(req.query)
    const kw = clean(q.keyword).toLowerCase()
    if (kw) rows = rows.filter((t) => t.id.toLowerCase().includes(kw) || t.keyword.toLowerCase().includes(kw))
    if (clean(q.source)) rows = rows.filter((t) => t.source === q.source)
    if (clean(q.status)) rows = rows.filter((t) => t.status === q.status)
    if (clean(q.search)) rows = rows.filter((t) => t.searchId.toLowerCase() === String(q.search).toLowerCase())
    return ok({ ...page(sortRows(rows as unknown as Record<string, unknown>[], q), q), stats })
  })

  router.register('GET', /^\/crawl-tasks\/(T-\d+)$/, (req: MockRequest) => {
    const t = getTask(req.params[0])
    return ok(taskView(t, sourceName(ctx, t.source)))
  })

  router.register('POST', /^\/crawl-tasks\/(T-\d+)\/retry$/, (req: MockRequest) => {
    const t = getTask(req.params[0])
    if (!['FAILED', 'PARTIAL_SUCCESS'].includes(t.status)) {
      throw fail(409, `Only FAILED or PARTIAL_SUCCESS tasks can be retried (current: ${t.status})`)
    }
    const wasPartial = t.status === 'PARTIAL_SUCCESS'
    t.attempt++
    t.status = 'PENDING'
    t.error = null
    t.finishedAt = null
    t.cancelRequested = false
    t.ticks = 0
    if (t.failTrigger) t.failTrigger = false // simulate a transient provider timeout
    if (wasPartial) {
      t.processed -= t.failed
      t.failed = 0
      t.retrying = true
    }
    logTask(ctx, t.id, 'INFO', `Retry requested by Owner — attempt ${t.attempt}. Earlier attempts and logs are kept; stored records are not duplicated.`)
    ctx.bump()
    ensureTicker(ctx)
    return ok(taskView(t, sourceName(ctx, t.source)))
  })

  router.register('POST', /^\/crawl-tasks\/(T-\d+)\/cancel$/, (req: MockRequest) => {
    const t = getTask(req.params[0])
    if (!['PENDING', 'RUNNING'].includes(t.status)) {
      throw fail(409, `Only PENDING or RUNNING tasks can be cancelled (current: ${t.status})`)
    }
    t.cancelRequested = true
    logTask(ctx, t.id, 'WARN', 'Cancel requested by Owner — worker stops at the next checkpoint')
    ensureTicker(ctx)
    return ok(taskView(t, sourceName(ctx, t.source)))
  })

  router.register('GET', /^\/crawl-tasks\/(T-\d+)\/logs$/, (req: MockRequest) => {
    getTask(req.params[0])
    const all = ctx.leadgen.logs[req.params[0]] || []
    const attempts = [...new Set(all.map((l) => l.attempt))]
    const attemptFilter = clean(req.query.attempt)
    return ok({ attempts, lines: attemptFilter ? all.filter((l) => String(l.attempt) === attemptFilter) : all })
  })

  // ---------- raw data + import ----------
  router.register('GET', /^\/raw-data\/(RAW-\d+)$/, (req: MockRequest) => {
    const r = ctx.leadgen.raws.find((x) => x.id === req.params[0])
    if (!r) throw fail(404, 'Raw record not found')
    return ok(r)
  })

  // candidate endpoint (API-SPEC §11) — minimal batch record; T09 extends it into Import History
  router.register('POST', /^\/imports$/, (req: MockRequest) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    const label = clean(body.label)
    if (!label) throw fail(400, 'label is required')
    ctx.seq.IMP = (ctx.seq.IMP || 0) + 1
    const batch = {
      id: `IMP-${String(ctx.seq.IMP).padStart(4, '0')}`,
      type: clean(body.type) || 'SEARCH_RESULTS',
      label,
      total: toInt(body.total, 0),
      createdAt: Date.now()
    }
    ctx.leadgen.imports.push(batch)
    ctx.bump()
    return ok(batch)
  })

  router.register('POST', /^\/raw-data\/(RAW-\d+)\/import$/, (req: MockRequest) => {
    const raw = ctx.leadgen.raws.find((x) => x.id === req.params[0])
    if (!raw) throw fail(404, 'Raw record not found')
    const res = ctx.leadgen.results.find((r) => r.rawId === raw.id)
    if (!res) throw fail(404, 'Raw record not found')
    if (res.status === 'IMPORTED' || res.status === 'LINKED') return ok({ outcome: 'ALREADY_IMPORTED', companyId: res.companyId })
    if (res.status === 'IN_REVIEW') return ok({ outcome: 'ALREADY_IN_REVIEW' })
    const ex = ctx.companies.find((c) => c.domain === res.domain)
    if (ex) {
      res.status = 'LINKED'
      res.companyId = ex.id
      raw.processingStatus = 'LINKED'
      ctx.bump()
      return ok({ outcome: 'LINKED_EXISTING', companyId: ex.id })
    }
    if (res.status === 'SUSPECTED') {
      res.status = 'IN_REVIEW'
      raw.processingStatus = 'IN_REVIEW'
      ctx.bump()
      return ok({ outcome: 'SENT_TO_REVIEW', similarCompanyId: res.companyId })
    }
    const cid = Math.max(2000, ...ctx.companies.map((c) => c.id)) + 1
    ctx.companies.unshift({
      id: cid,
      companyName: res.companyName,
      countryCode: res.countryCode,
      countryName: res.countryName,
      website: res.website ?? '',
      domain: res.domain,
      companyType: res.companyType,
      contacts: 0,
      leadGrade: null,
      leadStatus: 'NEW',
      source: 'MANUAL',
      createdAt: new Date().toISOString(),
      lastContactAt: null,
      nextFollowupAt: null,
      completeness: res.completeness
    })
    ctx.seq.company = Math.max(ctx.seq.company || 0, cid)
    res.status = 'IMPORTED'
    res.companyId = cid
    raw.processingStatus = 'IMPORTED'
    ctx.bump()
    return ok({ outcome: 'CREATED', companyId: cid })
  })

  // Refresh recovery: resume the task engine when a snapshot has pending / running tasks.
  if (ctx.leadgen.ctasks.some((t) => t.status === 'PENDING' || t.status === 'RUNNING')) ensureTicker(ctx)
}
