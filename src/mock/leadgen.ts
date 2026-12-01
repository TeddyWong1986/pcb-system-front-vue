/**
 * Lead Generation engine (T08) — exact port of prototype ui/prototype/assets/mock-leadgen.js:
 * sources, search/task creation, the demo crawl-task engine and the seeded search history.
 *
 * DEMO FIXTURE ONLY. Simulates: Java creates task → worker executes → Java stores results.
 * Every candidate is named "[DEMO] …" on an *.example domain. Sources that are
 * NOT_CONFIGURED / BLOCKED / disabled never return results.
 * Demo triggers: keyword containing "zero" → 0 results · "fail" → provider timeout.
 *
 * The Park–Miller rng starts at 20261124 like the prototype; the seed replay advances it and
 * runtime steps continue from there (not persisted — same behaviour as the prototype page load).
 */
import { DAY, pad } from './util'
import { mockControls } from './state'
import { DEMO_COUNTRIES, DEMO_COMPANY_TYPES } from './seed/core'
import type {
  LeadgenData,
  MockCrawlTask,
  MockCompany,
  MockSearch,
  MockSearchResult,
  MockSource,
  MockTaskLog
} from './types'
import type { CrawlStatus, SourceCapability } from '@/types'

export const LEADGEN_RNG_SEED = 20261124
export const TERMINAL_STATUSES: readonly CrawlStatus[] = ['COMPLETED', 'PARTIAL_SUCCESS', 'FAILED', 'CANCELLED']
const USABLE: readonly SourceCapability[] = ['CONFIGURED', 'CONNECTED', 'VERIFIED']

/* Park–Miller generator at the prototype's seed; re-seeded at every `buildLeadgenSeed` so a fresh
 * demo seed (load, reset) always replays the same history. Runtime steps continue the sequence. */
let rngState = LEADGEN_RNG_SEED
const rnd = (): number => {
  rngState = (rngState * 16807) % 2147483647
  return (rngState - 1) / 2147483646
}
const pick = <T>(items: readonly T[]): T => items[Math.floor(rnd() * items.length)]

const CN: Record<string, string> = Object.fromEntries(DEMO_COUNTRIES)
const TYPES = DEMO_COMPANY_TYPES

export function usableSource(s: MockSource): boolean {
  return s.enabled && USABLE.includes(s.capability)
}

const base = {
  provider: null,
  license: null,
  credentialRef: null,
  credentialHint: null,
  rateLimit: null,
  scope: '',
  lastTestAt: null,
  lastTestResult: null,
  lastTestMessage: null,
  reason: null,
  failRate: 0,
  missingWebsite: 0.1,
  emailRate: 0,
  knowsTotal: true,
  enabled: true
} as Omit<MockSource, 'id' | 'name' | 'type' | 'capability' | 'note'>

export function demoSources(): MockSource[] {
  return [
    {
      ...base,
      id: 'GOOGLE',
      name: 'Google',
      type: 'Search API via authorized provider',
      capability: 'CONNECTED',
      provider: 'Demo search provider (fixture)',
      license: 'Provider API terms',
      credentialRef: 'secret://sources/google',
      credentialHint: '••••3f2a',
      rateLimit: 60,
      emailRate: 0.06,
      lastTestAt: Date.now() - 2 * DAY,
      lastTestResult: 'CONNECTED',
      lastTestMessage: 'Authenticated and reached the endpoint (demo).',
      note: 'Returns candidate companies and websites. Email is usually not returned by search results.'
    },
    {
      ...base,
      id: 'CUSTOMS',
      name: 'Customs Data',
      type: 'Licensed trade-data provider',
      capability: 'NOT_CONFIGURED',
      missingWebsite: 0.5,
      reason: 'No customs data vendor selected yet (TBD-14).',
      note: 'Importer / exporter, HS code, shipment date and description. Fields depend on the vendor schema.'
    },
    {
      ...base,
      id: 'LINKEDIN',
      name: 'LinkedIn',
      type: 'Official API / approved vendor / user import',
      capability: 'BLOCKED',
      provider: 'LinkedIn official API',
      license: 'Pending API product approval',
      reason: 'API product access not approved. Logged-in profile scraping is not allowed.',
      note: 'Company data only via authorized access; contacts only when the API or a vendor explicitly provides them.'
    },
    {
      ...base,
      id: 'WEBSITE',
      name: 'Company Website',
      type: 'Public pages permitted by robots.txt / terms',
      capability: 'CONFIGURED',
      provider: 'Built-in collector (HTTPX)',
      license: 'robots.txt and site terms checked per domain',
      rateLimit: 20,
      knowsTotal: false,
      emailRate: 0.6,
      missingWebsite: 0,
      failRate: 0.08,
      note: 'About / Products / Contact pages of candidate URLs. Public business emails only; personal emails are never guessed. Keyword semantics TBD-14.'
    },
    {
      ...base,
      id: 'B2B',
      name: 'B2B Platforms',
      type: 'Platform API / licensed feed',
      capability: 'NOT_CONFIGURED',
      reason: 'No B2B platform selected (TBD-14).',
      note: 'Each platform gets its own connector and field mapping.'
    },
    {
      ...base,
      id: 'EXHIBITION',
      name: 'Exhibition Websites',
      type: 'Permitted exhibitor directories',
      capability: 'NOT_CONFIGURED',
      reason: 'No exhibitor directory with confirmed usage terms (TBD-14).',
      note: 'e.g. electronica, Productronica, IPC APEX EXPO, PCB West. Exhibiting does not imply purchase intent or marketing consent.'
    }
  ]
}

// ---------- result generator (demo fixture) ----------

const W1 = ['Alpha', 'Vector', 'Nova', 'Delta', 'Orbit', 'Apex', 'Helix', 'Quanta', 'Summit', 'Vertex', 'Lumen', 'Pioneer', 'Atlas', 'Nexus', 'Cobalt', 'Zenith']
const W2 = ['Circuits', 'Electronics', 'PCB Works', 'Assembly', 'Interconnect', 'Boards', 'EMS', 'Microsystems', 'Electronic Systems', 'Manufacturing']

export interface LeadgenCtx {
  companies: MockCompany[]
  leadgen: LeadgenData
  /** Persisted id counters (keys S / T / R / C). */
  seq: Record<string, number>
  bump(): void
}

function logTask(ctx: LeadgenCtx, t: MockCrawlTask, level: MockTaskLog['level'], msg: string, at?: number): void {
  const logs = ctx.leadgen.logs
  ;(logs[t.id] = logs[t.id] || []).push({ at: at || Date.now(), level, attempt: t.attempt, msg })
}

export function genResult(ctx: LeadgenCtx, t: MockCrawlTask, se: MockSearch, at: number): MockSearchResult | null {
  const S = ctx.leadgen.sources.find((x) => x.id === t.source)
  if (!S) return null
  let name: string | null = null
  let domain = ''
  let cc = se.countryCode
  let status: MockSearchResult['status'] = 'NEW'
  let companyId: number | null = null
  const r = rnd()
  if (r < 0.07 && ctx.companies.length) {
    const c = pick(ctx.companies)
    name = c.companyName
    domain = c.domain
    cc = c.countryCode
    status = 'IN_CRM'
    companyId = c.id
  } else if (r < 0.11) {
    const pool = ctx.companies.filter((c) => c.countryCode === cc)
    if (pool.length) {
      const c = pick(pool)
      name = c.companyName
      domain = c.domain.replace('.example', `-${pick(['gmbh', 'group', 'tech'])}.example`)
      status = 'SUSPECTED'
      companyId = c.id
    }
  }
  if (!name) {
    ctx.seq.C = (ctx.seq.C || 0) + 1
    name = `[DEMO] ${pick(W1)} ${pick(W2)} ${cc}-${pad(ctx.seq.C, 3)}`
    domain = `${name.slice(7).toLowerCase().replace(/[^a-z0-9]+/g, '-')}.example`
  }
  let website: string | null = `https://${domain}`
  if (!se.filters.websiteRequired && status === 'NEW' && rnd() < S.missingWebsite) website = null
  const email = website && rnd() < S.emailRate ? `${pick(['info', 'sales', 'contact'])}@${domain}` : null
  if (se.filters.emailRequired && !email) return null /* post-filter; exact semantics TBD-14/21 */
  const companyType = se.companyType && rnd() < 0.6 ? se.companyType : pick(TYPES)
  const industry = se.industry || 'Electronics Manufacturing'
  const f = [name, cc, website, email, industry, companyType]
  const completeness = Math.round((f.filter(Boolean).length / f.length) * 100)
  /* One id sequence shared with file imports (T09) — prototype `M._seqRaw`. */
  ctx.seq.R = Math.max(ctx.seq.R || 0, 0) + 1
  const id = `R-${pad(ctx.seq.R, 6)}`
  const rawId = `RAW-${pad(ctx.seq.R, 6)}`
  const url = website
    ? website + (t.source === 'WEBSITE' ? pick(['/about', '/contact', '/products', '']) : '')
    : `https://search.demo-provider.example/result/${ctx.seq.R}`
  ctx.leadgen.raws.push({
    id: rawId,
    resultId: id,
    taskId: t.id,
    searchId: se.id,
    provider: S.provider,
    sourceType: t.source,
    sourceUrl: url,
    providerRecordId: t.source === 'GOOGLE' ? `gx-${(1e6 + ctx.seq.R).toString(36)}` : null,
    keyword: se.keyword,
    collectedAt: at,
    licenseBasis: S.license,
    idempotencyKey: `${t.id}:${t.processed}`,
    processingStatus: 'RAW',
    payload:
      t.source === 'WEBSITE'
        ? {
            pageUrl: url,
            companyName: name,
            emails: email ? [email] : [],
            phones: [],
            sections: ['About Us', 'Products', 'Contact']
          }
        : {
            title: `${name.slice(7)} – ${se.keyword}`,
            link: url,
            displayLink: website ? domain : null,
            snippet: `${se.product || 'PCB'} · ${CN[cc] || cc} · demo fixture text, not a real search result`
          }
  })
  const res: MockSearchResult = {
    id,
    rawId,
    taskId: t.id,
    searchId: se.id,
    source: t.source,
    companyName: name,
    countryCode: cc,
    countryName: CN[cc] || cc,
    region: se.region || null,
    website,
    domain,
    email,
    industry,
    companyType,
    collectedAt: at,
    completeness,
    status,
    companyId
  }
  ctx.leadgen.results.push(res)
  return res
}

// ---------- task engine ----------

export function createSearch(ctx: LeadgenCtx, body: SearchBody, at: number): MockSearch {
  const id = `S-${pad((ctx.seq.S || 0) + 1, 4)}`
  ctx.seq.S = (ctx.seq.S || 0) + 1
  const se: MockSearch = {
    id,
    keyword: body.keyword,
    countryCode: body.country,
    countryName: CN[body.country] || body.country,
    region: body.region || null,
    industry: body.industry || null,
    product: body.product || null,
    companyType: body.companyType || null,
    limit: body.limit,
    sources: body.sources.slice(),
    filters: {
      websiteRequired: !!(body.filters && body.filters.websiteRequired),
      emailRequired: !!(body.filters && body.filters.emailRequired)
    },
    createdAt: at,
    idempotencyKey: body.idempotencyKey || null
  }
  ctx.leadgen.searches.push(se)
  se.sources.forEach((sid) => {
    const S = ctx.leadgen.sources.find((x) => x.id === sid)
    if (!S) return
    const kw = se.keyword.toLowerCase()
    const target = kw.includes('zero') ? 0 : Math.min(se.limit, Math.floor(se.limit * (S.knowsTotal ? 0.55 + 0.35 * rnd() : 0.35 + 0.3 * rnd())))
    const t: MockCrawlTask = {
      id: `T-${pad((ctx.seq.T || 0) + 1, 4)}`,
      searchId: id,
      source: sid,
      keyword: se.keyword,
      countryCode: se.countryCode,
      countryName: se.countryName,
      limit: se.limit,
      status: 'PENDING',
      attempt: 1,
      found: 0,
      stored: 0,
      duplicates: 0,
      failed: 0,
      filtered: 0,
      processed: 0,
      target,
      knowsTotal: S.knowsTotal,
      page: 0,
      createdAt: at,
      startedAt: null,
      finishedAt: null,
      error: null,
      failTrigger: kw.includes('fail'),
      cancelRequested: false,
      failRate: null,
      retrying: false,
      ticks: 0
    }
    ctx.seq.T = (ctx.seq.T || 0) + 1
    ctx.leadgen.ctasks.push(t)
    logTask(
      ctx,
      t,
      'INFO',
      `Task created for search ${id} (source=${sid}, keyword="${se.keyword}", country=${se.countryCode}, limit=${se.limit})`,
      at
    )
  })
  return se
}

export interface SearchBody {
  keyword: string
  country: string
  region?: string | null
  industry?: string | null
  product?: string | null
  companyType?: string | null
  limit: number
  sources: string[]
  filters?: { websiteRequired?: boolean; emailRequired?: boolean }
  idempotencyKey?: string | null
}

export function stepTasks(ctx: LeadgenCtx, now: number, list?: MockCrawlTask[]): void {
  ;(list || ctx.leadgen.ctasks).forEach((t) => {
    if (t.status !== 'PENDING' && t.status !== 'RUNNING') return
    const se = ctx.leadgen.searches.find((s) => s.id === t.searchId)
    const S = ctx.leadgen.sources.find((x) => x.id === t.source)
    if (!se || !S) return
    if (t.cancelRequested) {
      t.status = 'CANCELLED'
      t.finishedAt = now
      logTask(ctx, t, 'WARN', `Cancelled by Owner after ${t.processed} processed record(s); ${t.stored} stored record(s) are kept (policy TBD-03/07)`, now)
      ctx.bump()
      return
    }
    if (t.status === 'PENDING') {
      t.status = 'RUNNING'
      t.startedAt = t.startedAt || now
      logTask(ctx, t, 'INFO', `Attempt ${t.attempt} started · provider="${S.provider}" · credential=${S.credentialRef ? 'secret://… (masked)' : 'none'} · rateLimit=${S.rateLimit || 'default'}/min`, now)
      return
    }
    if (t.failTrigger) {
      t.ticks++
      if (t.ticks >= 2) {
        t.status = 'FAILED'
        t.finishedAt = now
        t.error = 'Provider request timed out after 30 s (TIMEOUT)'
        logTask(ctx, t, 'ERROR', t.error, now)
        ctx.bump()
      } else {
        logTask(ctx, t, 'INFO', 'Waiting for provider response…', now)
      }
      return
    }
    const batch = Math.max(1, Math.ceil(t.limit / 6))
    let made = 0
    let fails = 0
    for (let k = 0; k < batch && t.processed < t.target; k++) {
      t.processed++
      t.found = Math.max(t.found, t.processed)
      if (!t.retrying && rnd() < (t.failRate ?? S.failRate)) {
        t.failed++
        fails++
        continue
      }
      const r = genResult(ctx, t, se, now)
      if (!r) {
        t.filtered++
        continue
      }
      t.stored++
      made++
      if (r.status !== 'NEW') t.duplicates++
    }
    t.page++
    logTask(ctx, t, 'INFO', `Page ${t.page}: ${made} record(s) stored${fails ? `, ${fails} failed` : ''}`, now)
    if (fails) logTask(ctx, t, 'WARN', `${fails} record(s) could not be parsed (unexpected page structure) — kept in the failure report`, now)
    if (t.processed >= t.target) {
      t.status = t.failed ? 'PARTIAL_SUCCESS' : 'COMPLETED'
      t.finishedAt = now
      t.retrying = false
      logTask(ctx, t, t.failed ? 'WARN' : 'INFO', `Finished: found ${t.found}, stored ${t.stored}, duplicates ${t.duplicates}, failed ${t.failed}${t.filtered ? `, filtered ${t.filtered} (email required)` : ''}`, now)
      ctx.bump()
    }
  })
}

let timer: ReturnType<typeof setTimeout> | null = null
let tickerCtx: LeadgenCtx | null = null

/** Advance all pending / running tasks one tick (exported for tests). */
export function tickOnce(ctx: LeadgenCtx): void {
  stepTasks(ctx, Date.now())
}

/**
 * Prototype `ensureTicker`: keeps stepping while tasks are pending / running. Resumed at
 * registration so running tasks survive a page refresh (snapshot restore).
 */
export function ensureTicker(ctx: LeadgenCtx): void {
  tickerCtx = ctx
  if (timer) return
  timer = setTimeout(() => {
    timer = null
    if (!tickerCtx) return
    tickOnce(tickerCtx)
    if (tickerCtx.leadgen.ctasks.some((t) => t.status === 'PENDING' || t.status === 'RUNNING')) ensureTicker(tickerCtx)
  }, mockControls.tickMs || 700)
}

/** Aggregate status of a multi-source search — rule is TBD-03 (prototype `aggregate`). */
export function aggregateStatus(leadgen: LeadgenData, searchId: string): CrawlStatus {
  const st = leadgen.ctasks.filter((t) => t.searchId === searchId).map((t) => t.status)
  if (st.some((x) => x === 'PENDING' || x === 'RUNNING')) return 'RUNNING'
  for (const k of ['COMPLETED', 'CANCELLED', 'FAILED'] as const) {
    if (st.length && st.every((x) => x === k)) return k
  }
  return 'PARTIAL_SUCCESS'
}

// ---------- seeded history (demo) ----------

interface SeedSearchOverrides {
  keyword: string
  country: string
  region?: string | null
  limit: number
  sources: string[]
  industry?: string | null
  product?: string | null
  companyType?: string | null
  filters?: { websiteRequired?: boolean; emailRequired?: boolean }
}

function seedSearch(ctx: LeadgenCtx, days: number, body: SeedSearchOverrides, now: number, mod?: (ts: MockCrawlTask[]) => void): void {
  const at = now - days * DAY
  const se = createSearch(
    ctx,
    {
      filters: { websiteRequired: true, emailRequired: false },
      industry: 'Electronics Manufacturing',
      product: 'PCB / PCBA',
      companyType: 'PCB Manufacturer',
      ...body
    },
    at
  )
  const ts = ctx.leadgen.ctasks.filter((t) => t.searchId === se.id)
  mod && mod(ts)
  for (let i = 1; i < 80 && ts.some((t) => t.status === 'PENDING' || t.status === 'RUNNING'); i++) {
    ts.forEach((t) => {
      if (t.cancelAfter && t.page >= t.cancelAfter) t.cancelRequested = true
    })
    stepTasks(ctx, at + i * 4000, ts)
  }
}

/** Build the whole leadgen collection set (seed time = page load, like the prototype). */
export function buildLeadgenSeed(ctx: Pick<LeadgenCtx, 'companies' | 'seq' | 'bump'>, now: number): LeadgenData {
  rngState = LEADGEN_RNG_SEED
  const leadgen: LeadgenData = { sources: demoSources(), searches: [], ctasks: [], results: [], raws: [], logs: {}, imports: [] }
  const full: LeadgenCtx = { ...ctx, leadgen }
  seedSearch(full, 12, { keyword: 'PCB Manufacturer', country: 'DE', region: 'Bavaria', limit: 80, sources: ['GOOGLE'] }, now)
  seedSearch(
    full,
    9,
    { keyword: 'PCB Assembly Company', country: 'US', limit: 60, sources: ['GOOGLE', 'WEBSITE'] },
    now,
    (ts) => {
      const website = ts.find((t) => t.source === 'WEBSITE')
      if (website) website.failRate = 0.15
    }
  )
  seedSearch(full, 6, { keyword: 'Electronics Manufacturing', country: 'GB', limit: 40, sources: ['WEBSITE'] }, now, (ts) => {
    if (ts[0]) ts[0].failTrigger = true
  })
  seedSearch(full, 3, { keyword: 'Contract Electronics Manufacturer', country: 'PL', limit: 100, sources: ['GOOGLE'] }, now, (ts) => {
    if (ts[0]) ts[0].cancelAfter = 2
  })
  seedSearch(full, 1, { keyword: 'Printed Circuit Board Buyer', country: 'NL', limit: 50, sources: ['GOOGLE'] }, now, (ts) => {
    if (ts[0]) ts[0].target = 0
  })
  return leadgen
}
