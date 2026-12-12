/**
 * Data Center engine (T09) — port of prototype ui/prototype/assets/mock-datacenter.js.
 *
 * DEMO FIXTURE ONLY. One import pipeline for every entry point (Global Search, Data Center, file
 * import, duplicate decisions):
 *
 *   raw (immutable) → normalize (versioned rules) → dedupe
 *     exact domain                          → link as an additional source (no new company)
 *     name+country / email domain / phone /  → Duplicate Review (never merged automatically)
 *     similar domain
 *     no match                              → create company (status NEW)
 *
 * Algorithms are demo stand-ins for TBD-04 (normalization / review model), TBD-08 (duplicate
 * scoring, merge evidence) and TBD-24 (partial-failure policy).
 *
 * Formula-injection protection (DATA-SOURCE §10) runs on every original value of every source.
 */
import type {
  DuplicateAction,
  DuplicateCaseDetail,
  DuplicateCasePage,
  DuplicateRecord,
  DuplicateStats,
  EmailCheckStatus,
  ImportBatchDetail,
  ImportBatchStatus,
  ImportBatchType,
  ImportBatchView,
  ImportHistoryStats,
  ImportPreviewResult,
  ImportRowOutcome,
  MergeField,
  NormalizeChange,
  NormalizeIssue,
  NormalizeRules,
  NormalizeRunResult,
  NormalizedDataPage,
  NormalizedDataStats,
  NormalizedFields,
  NormalizedRecordDetail,
  RawDataPage,
  RawDataRow,
  RawDataStats,
  RawOriginal,
  RawRecordDetail
} from '@/types'
import { DEMO_COMPANY_TYPES, DEMO_COUNTRIES } from './seed/core'
import type { DatacenterData, DupCase, ImportBatch, ImportBatchRow, MockCompany, MockData, MockNormalized, MockRawRecord } from './types'
import { visible } from './state'
import { DAY, clean, fail, pad, paginate, toInt } from './util'
import { transferCrmOnMerge } from './crm'

export const RULE_VERSION = 'norm-rules v0.1 (demo · algorithm TBD-08)'
export const RULES_DEFAULT: NormalizeRules = { name: true, country: true, url: true, email: true, completeness: true }

const CN: Record<string, string> = Object.fromEntries(DEMO_COUNTRIES)
const TYPES: readonly string[] = DEMO_COMPANY_TYPES

/** Source labels used by the Data Center pages (prototype `SRC_LABEL`). */
export const SRC_LABEL: Record<string, string> = {
  GOOGLE: 'Google',
  CUSTOMS: 'Customs Data',
  WEBSITE: 'Company Website',
  LINKEDIN: 'LinkedIn',
  B2B: 'B2B Platforms',
  EXHIBITION: 'Exhibition Websites',
  CSV_IMPORT: 'File import',
  MANUAL: 'Manual'
}

/** Deterministic per-record generator (prototype `hrand`) — same inputs, same demo values. */
export function hrand(str: string): () => number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  let x = h || 123456789
  return () => {
    x ^= x << 13
    x >>>= 0
    x ^= x >>> 17
    x ^= x << 5
    x >>>= 0
    return (x % 1000003) / 1000003
  }
}

// ---------------------------------------------------------------- normalization rules

const LEGAL_BY_CC: Record<string, string> = {
  DE: 'GmbH',
  GB: 'Ltd',
  US: 'Inc.',
  FR: 'SAS',
  IT: 'S.r.l.',
  NL: 'B.V.',
  PL: 'Sp. z o.o.',
  SE: 'AB',
  CZ: 's.r.o.',
  ES: 'S.L.'
}

const LEGAL_RE =
  /[\s,]+(gmbh|ag|ltd\.?|limited|inc\.?|llc|corp\.?|sas|sarl|s\.r\.l\.|srl|s\.p\.a\.|spa|b\.v\.|bv|n\.v\.|sp\. z o\.o\.|ab|s\.r\.o\.|s\.l\.|s\.a\.)\s*$/i

const LEGAL_CANON: Record<string, string> = {
  gmbh: 'GmbH',
  ag: 'AG',
  ltd: 'Ltd',
  'ltd.': 'Ltd',
  limited: 'Ltd',
  inc: 'Inc.',
  'inc.': 'Inc.',
  llc: 'LLC',
  corp: 'Corp.',
  'corp.': 'Corp.',
  sas: 'SAS',
  sarl: 'SARL',
  's.r.l.': 'S.r.l.',
  srl: 'S.r.l.',
  's.p.a.': 'S.p.A.',
  spa: 'S.p.A.',
  'b.v.': 'B.V.',
  bv: 'B.V.',
  'n.v.': 'N.V.',
  'sp. z o.o.': 'Sp. z o.o.',
  ab: 'AB',
  's.r.o.': 's.r.o.',
  's.l.': 'S.L.',
  's.a.': 'S.A.'
}

const ACRO = new Set(['PCB', 'PCBA', 'EMS', 'OEM', 'ODM', 'SMT', 'USA', 'UK', 'EU', 'AG', 'IT'])
const PAGE_TITLE = /^(home|homepage|contact( us)?|about( us)?|index|welcome|products?|impressum)$/i

const ALIASES: Record<string, string> = {
  germany: 'DE',
  deutschland: 'DE',
  de: 'DE',
  ger: 'DE',
  'united states': 'US',
  'united states of america': 'US',
  usa: 'US',
  us: 'US',
  america: 'US',
  'united kingdom': 'GB',
  uk: 'GB',
  'great britain': 'GB',
  britain: 'GB',
  england: 'GB',
  gb: 'GB',
  france: 'FR',
  fr: 'FR',
  italy: 'IT',
  italia: 'IT',
  it: 'IT',
  netherlands: 'NL',
  'the netherlands': 'NL',
  holland: 'NL',
  nederland: 'NL',
  nl: 'NL',
  poland: 'PL',
  polska: 'PL',
  pl: 'PL',
  sweden: 'SE',
  sverige: 'SE',
  se: 'SE',
  czechia: 'CZ',
  'czech republic': 'CZ',
  cesko: 'CZ',
  cz: 'CZ',
  spain: 'ES',
  espana: 'ES',
  es: 'ES'
}

const NATIVE: Record<string, string> = {
  DE: 'Deutschland',
  IT: 'Italia',
  NL: 'Nederland',
  PL: 'Polska',
  SE: 'Sverige',
  ES: 'España',
  CZ: 'Česko',
  US: 'USA',
  GB: 'UK',
  FR: 'France'
}

const FREEMAIL = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'gmx.de',
  'gmx.net',
  'web.de',
  'qq.com',
  '163.com',
  'icloud.com',
  'aol.com',
  'mail.ru'
])

const deacc = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

function titleWord(w: string): string {
  if (/^\[.*\]$/.test(w) || /\d/.test(w)) return w
  if (ACRO.has(w.toUpperCase()) && w === w.toUpperCase()) return w
  if (w.length > 1 && w === w.toUpperCase() && /[A-Z]/.test(w)) return w.charAt(0) + w.slice(1).toLowerCase()
  return w
}

/** Comparison key of a company name (no legal form, no `[DEMO]` prefix, alphanumeric only). */
export function normKey(name: string | null | undefined): string {
  if (!name) return ''
  return deacc(String(name))
    .toLowerCase()
    .replace(/^\[demo\]\s*/, '')
    .replace(LEGAL_RE, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Levenshtein distance — demo stand-in for country fuzzy matching (TBD-08). */
export function lev(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i])
  for (let j = 1; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
  }
  return d[m][n]
}

/** True for values a spreadsheet would execute as a formula (`= @`, `+ -` not followed by a digit). */
export function isFormulaLike(value: unknown): boolean {
  const s = String(value ?? '').trim()
  if (/^[=@]/.test(s)) return true
  if (/^[+\-]/.test(s) && !/^[+\-]\s?\d/.test(s)) return true
  return /^[\t\r]/.test(String(value ?? ''))
}

export interface NormalizedCompanyName {
  value: string
  legal: string | null
}

/** Company name: trim, collapse spaces, split the legal form, title-case ALL-CAPS words. */
export function normalizeCompanyName(value: unknown, enabled = true): NormalizedCompanyName {
  /* Prototype `clean` collapses whitespace, so “Acme   Circuits” and “Acme Circuits” normalize alike. */
  const s = clean(String(value ?? '').replace(/\s+/g, ' '))
  if (!s) return { value: '', legal: null }
  if (!enabled) return { value: s, legal: null }
  let legal: string | null = null
  const m = s.match(LEGAL_RE)
  if (m) {
    legal = LEGAL_CANON[m[1].toLowerCase()] ?? m[1]
    return { value: s.slice(0, m.index).trim().replace(/[\s,.;:-]+$/, '').split(' ').map(titleWord).join(' '), legal }
  }
  return { value: s.replace(/[\s,.;:-]+$/, '').split(' ').map(titleWord).join(' '), legal }
}

export interface CountryResult {
  code?: string
  error?: string
  suggestion?: string | null
}

/** Country: names and aliases → ISO 3166-1 alpha-2. Unknown values fail, they are never guessed. */
export function normalizeCountry(value: unknown, enabled = true): CountryResult {
  const s = clean(value)
  if (!s) return { error: 'Country missing' }
  if (!enabled) {
    return CN[s.toUpperCase()] && s.length === 2
      ? { code: s.toUpperCase() }
      : { error: `Country standardization is disabled and “${s}” is not an ISO code` }
  }
  const k = deacc(s).toLowerCase().replace(/\./g, '').trim()
  const code = ALIASES[k] ?? (s.length === 2 && CN[s.toUpperCase()] ? s.toUpperCase() : null)
  if (code) return { code }
  let best: { d: number; code: string } | null = null
  Object.keys(ALIASES)
    .filter((a) => a.length > 3)
    .forEach((a) => {
      const dd = lev(k, a)
      if (dd <= 2 && (!best || dd < best.d)) best = { d: dd, code: ALIASES[a] }
    })
  const found = best as { d: number; code: string } | null
  return {
    error: `Unrecognized country “${s}”`,
    suggestion: found ? `Did you mean ${CN[found.code]} (${found.code})? Not applied automatically.` : null
  }
}

export interface UrlResult {
  website?: string
  domain?: string | null
  error?: string
  warning?: string
}

/** Website: https, lower-case host, strip www / path / tracking; IP and private hosts rejected (SSRF). */
export function normalizeUrl(value: unknown, enabled = true): UrlResult {
  const raw = clean(value)
  if (!raw) return {}
  if (!enabled) {
    return {
      website: raw,
      domain: null,
      warning: 'URL standardization disabled — domain not extracted; duplicate check uses name + country only'
    }
  }
  let s = raw
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`
  let u: URL
  try {
    u = new URL(s)
  } catch {
    return { warning: `Invalid website “${raw}” — dropped` }
  }
  if (!/^https?:$/.test(u.protocol)) return { warning: `Unsupported scheme “${u.protocol}” — dropped` }
  const host = u.hostname.toLowerCase().replace(/^www\./, '')
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host === 'localhost' || /\.(local|internal|lan)$/.test(host) || host.includes(':')) {
    return { error: `IP / private host “${host}” is not accepted (SSRF protection)` }
  }
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return { warning: `Website “${raw}” has no valid domain — dropped` }
  return { website: `https://${host}`, domain: host }
}

export interface EmailResult {
  email?: string | null
  status?: EmailCheckStatus
  warning?: string
}

/** Email: lower-case + format check. Invalid addresses are dropped, never repaired or guessed. */
export function normalizeEmail(value: unknown, enabled = true, domain?: string | null): EmailResult {
  const s = clean(value)
  if (!s) return {}
  if (!enabled) return { email: s, status: 'UNCHECKED' }
  const e = s.toLowerCase()
  if (!/^[^\s@]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e)) {
    return { email: null, status: 'INVALID', warning: `Invalid email “${s}” — dropped (emails are never guessed or repaired)` }
  }
  const d = e.split('@')[1]
  if (FREEMAIL.has(d)) return { email: e, status: 'FREEMAIL', warning: 'Free-mail address — kept, but never used as company-domain evidence' }
  if (domain && d !== domain && !d.endsWith(`.${domain}`)) {
    return { email: e, status: 'DOMAIN_MISMATCH', warning: `Email domain ${d} differs from website domain ${domain}` }
  }
  return { email: e, status: 'VALID' }
}

export interface NormalizeResult {
  status: 'CLEANED' | 'FAILED'
  fields: NormalizedFields
  issues: NormalizeIssue[]
  changes: NormalizeChange[]
  rules: NormalizeRules
}

/**
 * Normalize one original record. Every original value is checked for formula injection first
 * (DATA-SOURCE §10) — that check applies to every source, including file uploads.
 */
export function normalizeFields(
  original: Partial<RawOriginal>,
  rules: Partial<NormalizeRules> = {},
  manualKeys: string[] = []
): NormalizeResult {
  const r: NormalizeRules = { ...RULES_DEFAULT, ...rules }
  const issues: NormalizeIssue[] = []
  const changes: NormalizeChange[] = []
  const o = original
  const why = (k: string, rule: string): string => (manualKeys.includes(k) ? 'Manual correction' : rule)
  const ch = (field: string, before: unknown, after: unknown, rule: string): void => {
    if (clean(before) !== String(after ?? '') || String(before ?? '') !== String(after ?? '')) {
      changes.push({ field, before: before == null || before === '' ? null : String(before), after: after == null || after === '' ? null : String(after), rule: why(field, rule) })
    }
  }

  for (const [k, v] of Object.entries(o)) {
    if (isFormulaLike(v)) {
      issues.push({ field: k, level: 'error', message: `Formula-like value in “${k}” — rejected (formula-injection protection)` })
    }
  }

  const nm = normalizeCompanyName(o.companyName, r.name)
  const f: NormalizedFields = {
    companyName: nm.value || null,
    legalForm: nm.legal ?? clean(o.legalForm) ?? null,
    countryCode: null,
    countryName: null,
    website: null,
    domain: null,
    email: null,
    emailStatus: null,
    phone: null,
    industry: clean(o.industry) || null,
    companyType: null,
    completeness: 0
  }
  if (!f.companyName) issues.push({ field: 'companyName', level: 'error', message: 'Company name missing' })
  else if (PAGE_TITLE.test(f.companyName.replace(/^\[DEMO\]\s*/, ''))) {
    issues.push({ field: 'companyName', level: 'warning', message: 'Looks like a page title, not a company name — check before importing' })
  }
  ch('companyName', o.companyName, f.companyName, r.name ? 'Trim, collapse spaces, title-case ALL-CAPS words, split legal form' : 'Trim only (rule disabled)')
  if (nm.legal) changes.push({ field: 'legalForm', before: null, after: nm.legal, rule: 'Legal form split from the name' })

  const cr = normalizeCountry(o.country, r.country)
  f.countryCode = cr.code ?? null
  f.countryName = cr.code ? CN[cr.code] ?? cr.code : null
  if (cr.error) issues.push({ field: 'country', level: 'error', message: cr.error, suggestion: cr.suggestion ?? null })
  ch('country', o.country, f.countryCode, 'Map country name / alias to ISO 3166-1 alpha-2')

  const ur = normalizeUrl(o.website, r.url)
  f.website = ur.website ?? null
  f.domain = ur.domain ?? null
  if (ur.error) issues.push({ field: 'website', level: 'error', message: ur.error })
  if (ur.warning) issues.push({ field: 'website', level: 'warning', message: ur.warning })
  if (!clean(o.website)) issues.push({ field: 'website', level: 'warning', message: 'No website — duplicate check falls back to name + country' })
  ch('website', o.website, f.website, 'Lower-case host, https, strip www / path / tracking parameters')

  const er = normalizeEmail(o.email, r.email, f.domain)
  f.email = er.email ?? null
  f.emailStatus = er.status ?? null
  if (er.warning) issues.push({ field: 'email', level: 'warning', message: er.warning })
  ch('email', o.email, f.email, 'Lower-case and format check')

  const ph = clean(o.phone)
  if (ph) {
    const dg = ph.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '')
    if (dg.replace('+', '').length < 6) issues.push({ field: 'phone', level: 'warning', message: `Phone “${ph}” too short — dropped` })
    else {
      f.phone = dg
      ch('phone', o.phone, f.phone, 'Digits only, keep leading +')
    }
  }

  const ct = clean(o.companyType)
  if (ct) {
    const t = TYPES.find((x) => x.toLowerCase() === ct.toLowerCase())
    if (t) {
      f.companyType = t
      ch('companyType', o.companyType, t, 'Map to company-type enum')
    } else {
      issues.push({ field: 'companyType', level: 'warning', message: `Unknown company type “${ct}” — left empty (enum TBD-21)` })
    }
  }

  const keys = ['companyName', 'countryCode', 'website', 'email', 'phone', 'industry', 'companyType'] as const
  f.completeness = Math.round((keys.filter((k) => f[k]).length / keys.length) * 100)
  if (r.completeness && f.completeness < 45) issues.push({ field: '*', level: 'warning', message: `Low completeness (${f.completeness}%)` })
  f.normalizedName = normKey(f.companyName)

  return { status: issues.some((i) => i.level === 'error') ? 'FAILED' : 'CLEANED', fields: f, issues, changes, rules: r }
}

// ---------------------------------------------------------------- stored helpers

const EDITABLE: readonly string[] = ['RAW', 'NORMALIZED', 'FAILED']

export function isEditable(status: string): boolean {
  return EDITABLE.includes(status)
}

export function dc(data: MockData): DatacenterData {
  return data.datacenter
}

/** Deterministic messy originals for search raw records (what real sources return). */
export function decorate(data: MockData, raw: MockRawRecord): void {
  if (raw.original) return
  const res = raw.resultId ? data.leadgen.results.find((r) => r.id === raw.resultId) : null
  if (!res) return
  const r = hrand(raw.id)
  const cc = res.countryCode
  let name = res.companyName
  let site = res.website
  let email = res.email
  let country: string = cc
  const x = r()
  if (x < 0.3) name = `${name.toUpperCase().replace(/^\[DEMO\]\s*/, '[DEMO]  ')}  ${LEGAL_BY_CC[cc] ?? 'Ltd'}`
  else if (x < 0.48) name = `  ${name}, ${LEGAL_BY_CC[cc] ?? 'Ltd'} `
  if (site) {
    const y = r()
    const host = site.replace(/^https:\/\//, '')
    if (y < 0.25) site = `http://www.${host}/${['about', 'contact-us', 'en/home'][Math.floor(r() * 3)]}?utm_source=demo&utm_medium=search`
    else if (y < 0.4) site = `WWW.${host.toUpperCase()}`
    else if (raw.sourceType === 'WEBSITE') site = site + ['/about', '/contact', '/products', ''][Math.floor(r() * 4)]
  }
  if (email) {
    const z = r()
    if (z < 0.2) email = email.charAt(0).toUpperCase() + email.slice(1).replace(/@(.*)$/, (_m, d: string) => `@${d.toUpperCase()}`)
    else if (z < 0.28) email = email.replace('@', '[at]')
  } else if (r() < 0.04) email = 'pcb.buyer.demo@gmail.com'
  if (raw.sourceType === 'WEBSITE') {
    const c = r()
    if (c < 0.3) country = CN[cc] ?? cc
    else if (c < 0.45) country = NATIVE[cc] ?? CN[cc] ?? cc
  }
  if (r() < 0.035) name = ''
  raw.original = {
    companyName: name,
    website: site ?? null,
    email: email ?? null,
    country,
    phone: null,
    industry: res.industry ?? null,
    companyType: res.companyType ?? null
  }
  if ('companyName' in raw.payload) {
    raw.payload.companyName = name
    raw.payload.emails = email ? [email] : []
  }
  if ('title' in raw.payload) raw.payload.title = name ? `${name} – ${raw.keyword ?? ''}` : ''
  pushHistory(raw, raw.collectedAt, 'Collected', `Crawl task ${raw.taskId ?? '—'} · search ${raw.searchId ?? '—'}`)
}

export function pushHistory(raw: MockRawRecord, at: number, event: string, detail: string | null): void {
  raw.history = raw.history ?? []
  raw.history.push({ at, event, detail })
}

export function decorateAll(data: MockData): void {
  data.leadgen.raws.forEach((raw) => decorate(data, raw))
}

/** Normalize one raw record → new version. Raw data itself is never changed. */
export function normalizeRaw(
  data: MockData,
  raw: MockRawRecord,
  rules: Partial<NormalizeRules> = {},
  at = Date.now(),
  reason?: string
): MockNormalized {
  decorate(data, raw)
  const store = data.datacenter.norms
  const prev = store[raw.id]
  const overrides = prev ? prev.overrides : {}
  const n = normalizeFields({ ...(raw.original ?? {}), ...overrides }, rules, Object.keys(overrides))
  const rec: MockNormalized = {
    rawId: raw.id,
    version: (prev ? prev.version : 0) + 1,
    ruleVersion: RULE_VERSION,
    normalizedAt: at,
    status: n.status,
    fields: n.fields,
    issues: n.issues,
    changes: n.changes,
    rules: n.rules,
    overrides,
    manual: prev ? prev.manual : []
  }
  store[raw.id] = rec
  if (isEditable(raw.processingStatus)) raw.processingStatus = rec.status === 'FAILED' ? 'FAILED' : 'NORMALIZED'
  const errors = rec.issues.filter((i) => i.level === 'error').length
  const warnings = rec.issues.filter((i) => i.level === 'warning').length
  pushHistory(
    raw,
    rec.normalizedAt,
    rec.status === 'FAILED' ? 'Normalization failed' : 'Normalized',
    `${reason ? `${reason} · ` : ''}v${rec.version} · ${errors} error(s), ${warnings} warning(s)`
  )
  return rec
}

// ---------------------------------------------------------------- dedupe (TBD-08)

const domainRoot = (d: string | null): string | null =>
  d
    ? d
        .replace(/\.[a-z]{2,}(\.[a-z]{2})?$/, '')
        .replace(/-(gmbh|group|tech|holding|holdings|inc|ltd|ag|bv|sas|ab)$/, '')
    : null

const emailDomain = (e: string | null | undefined, status?: EmailCheckStatus | null): string | null =>
  e && status !== 'FREEMAIL' && !FREEMAIL.has(e.split('@')[1]) ? e.split('@')[1] : null

export const pairKey = (a: string, b: string): string => [a, b].sort().join('|')

export interface EvidenceResult {
  suspect: boolean
  score: number
  evidence: DuplicateCaseDetail['evidence']
}

interface MatchSubject {
  id?: number
  companyName: string | null
  domain: string | null
  email?: string | null
  emailStatus?: EmailCheckStatus | null
  countryCode: string
  phone?: string | null
}

/**
 * Duplicate score of an incoming record against a CRM company (prototype `evidence`).
 * Fuzzy signals only produce candidates: ≥ 40 opens a review case, never a merge.
 */
export function evidenceOf(f: MatchSubject, c: MatchSubject): EvidenceResult {
  const ev: EvidenceResult['evidence'] = []
  let score = 0
  const nf = normKey(f.companyName)
  const nc = normKey(c.companyName)
  if (nf && nf === nc && f.countryCode === c.countryCode) {
    ev.push({ rule: 'NAME_COUNTRY', level: 'strong', label: 'Same normalized name and country', a: `${c.companyName ?? '—'} · ${c.countryCode}`, b: `${f.companyName ?? '—'} · ${f.countryCode}` })
    score += 55
  } else if (nf && nf === nc) {
    ev.push({ rule: 'NAME', level: 'medium', label: 'Same normalized name, different country', a: c.countryCode, b: f.countryCode })
    score += 20
  }
  const ra = domainRoot(c.domain)
  const rb = domainRoot(f.domain)
  if (ra && rb && ra === rb && c.domain !== f.domain) {
    ev.push({ rule: 'DOMAIN_ROOT', level: 'medium', label: 'Similar website domain', a: c.domain ?? '—', b: f.domain ?? '—' })
    score += 25
  }
  const ef = emailDomain(f.email, f.emailStatus)
  const ec = emailDomain(c.email)
  if (ef && c.domain && ef === c.domain && f.domain !== c.domain) {
    ev.push({ rule: 'EMAIL_DOMAIN', level: 'strong', label: 'Email domain equals the other record’s website domain', a: c.domain, b: f.email ?? '—' })
    score += 45
  } else if (ec && f.domain && ec === f.domain && f.domain !== c.domain) {
    ev.push({ rule: 'EMAIL_DOMAIN', level: 'strong', label: 'Email domain equals the other record’s website domain', a: c.email ?? '—', b: f.domain })
    score += 45
  }
  if (f.phone && c.phone && f.phone.replace(/\D/g, '') === c.phone.replace(/\D/g, '')) {
    ev.push({ rule: 'PHONE', level: 'medium', label: 'Same phone number', a: c.phone, b: f.phone })
    score += 20
  }
  const suspect = score >= 40
  if (suspect) {
    if ((c.domain ?? null) !== (f.domain ?? null)) ev.push({ rule: 'DOMAIN_DIFF', level: 'differs', label: 'Website domains differ', a: c.domain ?? '—', b: f.domain ?? '—' })
    if (c.countryCode !== f.countryCode) ev.push({ rule: 'COUNTRY_DIFF', level: 'differs', label: 'Countries differ', a: c.countryCode, b: f.countryCode })
  }
  return { suspect, score: Math.min(99, score), evidence: ev }
}

export interface MatchResult {
  exact?: MockCompany
  suspect?: { company: MockCompany; score: number; evidence: DuplicateCaseDetail['evidence'] }
}

export function findMatches(
  data: MockData,
  f: MatchSubject,
  opts: { excludeId?: number; pending?: MatchSubject[] } = {}
): MatchResult {
  const pool: MatchSubject[] = [...data.companies.filter((c) => c.id !== opts.excludeId), ...(opts.pending ?? [])]
  if (f.domain) {
    const ex = pool.find((c) => c.domain === f.domain)
    if (ex) return { exact: ex as MockCompany }
  }
  let best: MatchResult['suspect'] = undefined
  for (const c of pool) {
    if (data.datacenter.notDup.includes(pairKey(keyOf(c), keyOf(f)))) continue
    const e = evidenceOf(f, c)
    if (e.suspect && (!best || e.score > best.score)) best = { company: c as MockCompany, score: e.score, evidence: e.evidence }
  }
  return { suspect: best }
}

const keyOf = (c: { id?: number; domain?: string | null; companyName?: string | null; countryCode?: string | null }): string =>
  c.id ? `C${c.id}` : `D${c.domain ?? `${normKey(c.companyName ?? '')}@${c.countryCode ?? ''}`}`

// ---------------------------------------------------------------- CRM writes

/**
 * Demo contact details for CRM companies (prototype `decorateCompany`): half of the companies with
 * a domain get an info/sales/contact address, the rest have none — never invented on demand.
 */
export function decorateCompany(c: MockCompany): void {
  c.extraSources = c.extraSources ?? []
  c.history = c.history ?? []
  if (c.email !== undefined) return
  const r = hrand(`C${c.id}`)
  c.email = r() < 0.5 && c.domain ? `${['info', 'sales', 'contact'][Math.floor(r() * 3)]}@${c.domain}` : null
  c.phone = null
}

export const rawById = (data: MockData, id: string): MockRawRecord | undefined => data.leadgen.raws.find((r) => r.id === id)

export function nextCompanyId(data: MockData): number {
  return Math.max(2000, ...data.companies.map((c) => c.id), ...data.archived.map((c) => c.id)) + 1
}

export function createCompanyFrom(data: MockData, f: NormalizedFields, source: string, raw: MockRawRecord, at: number): MockCompany {
  const company: MockCompany = {
    id: nextCompanyId(data),
    companyName: f.companyName ?? '',
    countryCode: f.countryCode ?? '',
    countryName: f.countryName ?? f.countryCode ?? '',
    website: f.website ?? '',
    domain: f.domain ?? '',
    companyType: f.companyType ?? 'Other',
    contacts: 0,
    leadGrade: null,
    leadStatus: 'NEW',
    source: source as MockCompany['source'],
    createdAt: new Date(at).toISOString(),
    lastContactAt: null,
    nextFollowupAt: null,
    completeness: f.completeness,
    rawIds: [raw.id],
    extraSources: [{ rawId: raw.id, source: raw.sourceType, at, how: 'import' }],
    history: [{ at, event: `Created from ${raw.id}` }]
  }
  data.companies.unshift(company)
  return company
}

export function linkSource(data: MockData, company: MockCompany, raw: MockRawRecord, at: number, how: string): void {
  company.extraSources = company.extraSources ?? []
  company.extraSources.push({ rawId: raw.id, source: raw.sourceType, at, how })
}

/** Archive (never delete) the company merged into another one; contacts move to the survivor. */
export function archiveCompany(data: MockData, company: MockCompany, into: MockCompany, at: number, caseId: string): void {
  const i = data.companies.indexOf(company)
  if (i < 0) return
  data.companies.splice(i, 1)
  data.archived.push({
    ...company,
    archivedAt: new Date(at).toISOString(),
    archivedBy: `Duplicate review ${caseId}`,
    mergedInto: into.id
  })
  into.extraSources = into.extraSources ?? []
  into.extraSources.push(...(company.extraSources ?? []), { companyId: company.id, source: company.source, at, how: 'merged company' })
  /* T10: contact records and trade records move to the survivor; the contact count is re-derived. */
  transferCrmOnMerge(data, company.id, into.id, at)
}

export function createCase(
  data: MockData,
  type: DupCase['type'],
  aCompanyId: number,
  b: DupCase['b'],
  ev: { score: number; evidence: DuplicateCaseDetail['evidence'] },
  by: string,
  at: number
): string {
  data.seq.DR = (data.seq.DR ?? 0) + 1
  const id = `DR-${pad(data.seq.DR, 4)}`
  data.datacenter.cases.push({
    id,
    type,
    status: 'OPEN',
    createdAt: at,
    detectedBy: by,
    aCompanyId,
    b,
    evidence: ev.evidence,
    score: ev.score,
    decision: null
  })
  return id
}

export function caseOfRaw(data: MockData, raw: MockRawRecord): DupCase | undefined {
  return data.datacenter.cases.find((c) => c.b.kind === 'RAW' && c.b.rawId === raw.id)
}

// ---------------------------------------------------------------- import batches

const BATCH_TYPE: Record<ImportBatchType, string> = {
  RAW: 'Collected records',
  CSV: 'CSV file',
  EXCEL: 'Excel file'
}

export function newBatch(data: MockData, meta: Partial<ImportBatch> & { type: ImportBatchType }, at: number): ImportBatch {
  data.seq.I = (data.seq.I ?? 0) + 1
  const b: ImportBatch = {
    id: `IMP-${pad(data.seq.I, 4)}`,
    type: meta.type,
    label: meta.label ?? meta.fileName ?? meta.type,
    fileName: meta.fileName ?? null,
    entity: 'Companies',
    source: meta.source ?? null,
    license: meta.license ?? null,
    delimiter: meta.delimiter ?? null,
    encoding: meta.type === 'CSV' ? 'UTF-8' : null,
    total: meta.total ?? 0,
    processed: 0,
    created: 0,
    linked: 0,
    review: 0,
    skipped: 0,
    failed: 0,
    status: 'PROCESSING',
    fileError: meta.fileError ?? null,
    createdAt: at,
    finishedAt: null,
    rows: [],
    by: 'Owner',
    key: meta.key ?? null
  }
  data.datacenter.batches.push(b)
  if (b.fileError || !b.total) finishBatch(b, at)
  return b
}

function finishBatch(b: ImportBatch, at: number): void {
  b.finishedAt = at
  const okCount = b.created + b.linked + b.review + b.skipped
  b.status = b.fileError ? 'FAILED' : !b.failed ? 'COMPLETED' : okCount ? 'PARTIAL_SUCCESS' : 'FAILED'
}

const OUTCOME_FIELD: Record<ImportRowOutcome, 'created' | 'linked' | 'review' | 'skipped' | 'failed'> = {
  CREATED: 'created',
  LINKED: 'linked',
  REVIEW: 'review',
  SKIPPED: 'skipped',
  FAILED: 'failed'
}

export function addRow(b: ImportBatch, row: Omit<ImportBatchRow, 'row'> & { row?: number }, at: number): void {
  const r: ImportBatchRow = { ...row, row: row.row ?? b.rows.length + 1 }
  b.rows.push(r)
  b.processed++
  b[OUTCOME_FIELD[r.outcome]]++
  if (b.processed >= b.total) finishBatch(b, at || Date.now())
}

export function nextRawId(data: MockData): string {
  data.seq.R = Math.max(data.seq.R ?? 0, 0) + 1
  return `RAW-${pad(data.seq.R, 6)}`
}

export interface ImportOutcome {
  outcome: 'CREATED' | 'LINKED_EXISTING' | 'SENT_TO_REVIEW' | 'ALREADY_IMPORTED' | 'ALREADY_IN_REVIEW'
  companyId?: number
  similarCompanyId?: number
  caseId?: string
}

/** The one import pipeline: normalize → dedupe → link / review / create. */
export function importRaw(
  data: MockData,
  raw: MockRawRecord,
  opts: { at?: number; batch?: ImportBatch; rowNo?: number; via?: string } = {}
): ImportOutcome {
  const at = opts.at ?? Date.now()
  decorate(data, raw)
  const res = raw.resultId ? data.leadgen.results.find((r) => r.id === raw.resultId) : undefined
  const label = clean(raw.original?.companyName) || res?.companyName || raw.id
  const row = (outcome: ImportRowOutcome, message: string, extra: Partial<ImportBatchRow> = {}): void => {
    if (opts.batch) addRow(opts.batch, { row: opts.rowNo ?? 0, rawId: raw.id, label, outcome, message, ...extra }, at)
  }
  const stop = (status: number, msg: string): never => {
    row('FAILED', msg)
    throw fail(status, msg)
  }

  if (raw.processingStatus === 'REJECTED') throw stop(409, 'Record was rejected in Data Center — reopen it before importing')
  if (raw.processingStatus === 'IMPORTED' || raw.processingStatus === 'LINKED') {
    row('SKIPPED', 'Already imported / linked', { companyId: raw.companyId ?? null })
    return { outcome: 'ALREADY_IMPORTED', companyId: raw.companyId ?? undefined }
  }
  if (raw.processingStatus === 'IN_REVIEW') {
    const c = caseOfRaw(data, raw)
    row('SKIPPED', 'Already in duplicate review', { caseId: c?.id ?? null })
    return { outcome: 'ALREADY_IN_REVIEW', caseId: c?.id }
  }
  const n =
    data.datacenter.norms[raw.id] && raw.processingStatus !== 'RAW'
      ? data.datacenter.norms[raw.id]
      : normalizeRaw(data, raw, RULES_DEFAULT, at, 'Auto-normalized on import')
  if (n.status === 'FAILED') {
    throw stop(422, `Normalization failed: ${n.issues.filter((i) => i.level === 'error').map((i) => i.message).join('; ')}`)
  }
  const f = n.fields
  const m = findMatches(data, { companyName: f.companyName, domain: f.domain, email: f.email, emailStatus: f.emailStatus, countryCode: f.countryCode ?? '', phone: f.phone })
  let out: ImportOutcome
  if (m.exact) {
    linkSource(data, m.exact, raw, at, 'exact domain match')
    raw.processingStatus = 'LINKED'
    raw.companyId = m.exact.id
    pushHistory(raw, at, 'Linked to existing company', `#${m.exact.id} (same domain ${f.domain ?? '—'})${opts.via ? ` · ${opts.via}` : ''}`)
    out = { outcome: 'LINKED_EXISTING', companyId: m.exact.id }
    row('LINKED', `Same domain as #${m.exact.id} — added as an additional source`, { companyId: m.exact.id })
  } else if (m.suspect) {
    const cid = createCase(data, 'INCOMING', m.suspect.company.id, { kind: 'RAW', rawId: raw.id }, m.suspect, opts.via ?? 'Import', at)
    raw.processingStatus = 'IN_REVIEW'
    pushHistory(raw, at, 'Sent to duplicate review', `${cid} · similar to #${m.suspect.company.id}`)
    out = { outcome: 'SENT_TO_REVIEW', similarCompanyId: m.suspect.company.id, caseId: cid }
    row('REVIEW', `Suspected duplicate of #${m.suspect.company.id} — ${cid}`, { caseId: cid })
  } else {
    const c = createCompanyFrom(data, f, raw.sourceType, raw, at)
    raw.processingStatus = 'IMPORTED'
    raw.companyId = c.id
    pushHistory(raw, at, 'Imported to CRM', `Created company #${c.id}${opts.via ? ` · ${opts.via}` : ''}`)
    out = { outcome: 'CREATED', companyId: c.id }
    row('CREATED', `Created company #${c.id}`, { companyId: c.id })
  }
  if (res) {
    const statusMap: Record<string, 'IMPORTED' | 'LINKED' | 'IN_REVIEW'> = {
      CREATED: 'IMPORTED',
      LINKED_EXISTING: 'LINKED',
      SENT_TO_REVIEW: 'IN_REVIEW'
    }
    Object.assign(res, {
      companyName: f.companyName ?? res.companyName,
      website: f.website,
      domain: f.domain ?? res.domain,
      email: f.email,
      countryCode: f.countryCode ?? res.countryCode,
      countryName: f.countryName ?? res.countryName,
      status: statusMap[out.outcome] ?? res.status,
      companyId: out.companyId ?? out.similarCompanyId ?? null
    })
  }
  return out
}

// ---------------------------------------------------------------- file import

export const IMPORT_COLUMNS = ['company_name', 'website', 'country_code', 'email', 'phone', 'industry', 'company_type']

const rowToOriginal = (r: Record<string, string>): RawOriginal => ({
  companyName: r.company_name ?? '',
  website: r.website || null,
  email: r.email || null,
  country: r.country_code ?? '',
  phone: r.phone || null,
  industry: r.industry || null,
  companyType: r.company_type || null
})

/**
 * Server-side preview: nothing is written, every row is classified (TBD-24).
 * Earlier rows of the same file count as pending candidates, so an in-file duplicate is a
 * candidate too — it is never merged automatically.
 */
export function previewRows(
  data: MockData,
  rows: Record<string, string>[]
): Omit<ImportPreviewResult, 'fileName' | 'delimiter' | 'unknownColumns'> {
  const counts = { create: 0, link: 0, review: 0, invalid: 0 }
  const invalid: ImportPreviewResult['invalid'] = []
  const warnings: ImportPreviewResult['invalid'] = []
  const sample: ImportPreviewResult['sample'] = []
  const pending: MatchSubject[] = []
  rows.forEach((r, i) => {
    const no = i + 2
    const formulaCol = Object.entries(r).find(([, v]) => isFormulaLike(v))
    if (formulaCol) {
      counts.invalid++
      invalid.push({ row: no, message: `Formula-like value in “${formulaCol[0]}” — row rejected (formula-injection protection)` })
      return
    }
    const n = normalizeFields(rowToOriginal(r))
    if (n.status === 'FAILED') {
      counts.invalid++
      invalid.push({
        row: no,
        message: n.issues
          .filter((x) => x.level === 'error')
          .map((x) => x.message + (x.suggestion ? ` — ${x.suggestion}` : ''))
          .join('; ')
      })
      return
    }
    n.issues
      .filter((x) => x.level === 'warning')
      .slice(0, 1)
      .forEach((x) => warnings.push({ row: no, message: x.message }))
    const f = n.fields
    const subject: MatchSubject = {
      companyName: f.companyName,
      domain: f.domain,
      email: f.email,
      emailStatus: f.emailStatus,
      countryCode: f.countryCode ?? '',
      phone: f.phone
    }
    const m = findMatches(data, subject, { pending })
    const what: 'create' | 'link' | 'review' = m.exact ? 'link' : m.suspect ? 'review' : 'create'
    counts[what]++
    if (what === 'create') pending.push(subject)
    if (sample.length < 6) {
      const hit = m.exact ? `#${m.exact.id || 'row in this file'}` : m.suspect ? `#${m.suspect.company.id || 'row in this file'}` : null
      sample.push({ row: no, companyName: f.companyName, countryCode: f.countryCode, domain: f.domain, outcome: what, match: hit })
    }
  })
  return { rows: rows.length, counts, invalid, warnings, sample, ruleVersion: RULE_VERSION }
}

/** File import: one batch, one row per CSV line, the same pipeline for every row. */
export function importFile(
  data: MockData,
  meta: { fileName: string; source: string; license: string; delimiter?: string; key?: string },
  rows: Record<string, string>[],
  at: number
): ImportBatch {
  const b = newBatch(data, { type: 'CSV', total: rows.length, fileName: meta.fileName, label: meta.fileName, source: meta.source, license: meta.license, delimiter: meta.delimiter, key: meta.key }, at)
  rows.forEach((r, i) => {
    const no = i + 2
    const raw: MockRawRecord = {
      id: nextRawId(data),
      resultId: null,
      taskId: null,
      searchId: null,
      importId: b.id,
      provider: 'User file upload',
      sourceType: 'CSV_IMPORT',
      sourceUrl: `upload:${meta.fileName}#row=${no}`,
      providerRecordId: null,
      keyword: '',
      collectedAt: at,
      licenseBasis: meta.license,
      idempotencyKey: `${b.id}:row-${no}`,
      processingStatus: 'RAW',
      payload: { ...r },
      original: rowToOriginal(r),
      history: []
    }
    data.leadgen.raws.push(raw)
    pushHistory(raw, at, 'Collected', `File ${meta.fileName}, row ${no} · batch ${b.id}`)
    if (Object.values(r).some((v) => isFormulaLike(v))) {
      /* normalizeFields rejects the row on its own formula guard — the issue text is the message. */
      const nf = normalizeFields(raw.original ?? {})
      data.datacenter.norms[raw.id] = {
        rawId: raw.id,
        version: 1,
        ruleVersion: RULE_VERSION,
        normalizedAt: at,
        status: nf.status,
        fields: nf.fields,
        issues: nf.issues,
        changes: nf.changes,
        rules: nf.rules,
        overrides: {},
        manual: []
      }
      raw.processingStatus = 'FAILED'
      pushHistory(raw, at, 'Normalization failed', nf.issues[0]?.message ?? 'Rejected row')
      addRow(b, { row: no, rawId: raw.id, label: clean(r.company_name).slice(0, 60) || raw.id, outcome: 'FAILED', message: nf.issues[0]?.message ?? 'Rejected row', values: r }, at)
      return
    }
    try {
      importRaw(data, raw, { at, batch: b, rowNo: no, via: `File ${meta.fileName}` })
    } catch {
      /* the failure is already recorded as a batch row */
    }
    const last = b.rows[b.rows.length - 1]
    if (last) last.values = r
  })
  return b
}

/** CRM-wide duplicate scan (prototype `scan`) — creates review cases, never merges. */
export function scanCompanies(data: MockData, by: string, at: number): string[] {
  const made: string[] = []
  const list = data.companies
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]
      const b = list[j]
      const k = pairKey(`C${a.id}`, `C${b.id}`)
      if (data.datacenter.notDup.includes(k)) continue
      if (data.datacenter.cases.some((c) => c.type === 'CRM_PAIR' && pairKey(`C${c.aCompanyId}`, `C${(c.b as { companyId: number }).companyId ?? 0}`) === k)) continue
      if (a.domain && a.domain === b.domain) {
        made.push(
          createCase(data, 'CRM_PAIR', a.id, { kind: 'COMPANY', companyId: b.id }, {
            score: 95,
            evidence: [{ rule: 'DOMAIN', level: 'strong', label: 'Same website domain (uniqueness conflict)', a: a.domain, b: b.domain }]
          }, by, at)
        )
        continue
      }
      const ev = evidenceOf(subjectOf(b), subjectOf(a))
      if (ev.suspect) made.push(createCase(data, 'CRM_PAIR', a.id, { kind: 'COMPANY', companyId: b.id }, ev, by, at))
    }
  }
  return made
}

const subjectOf = (c: MockCompany): MatchSubject => ({
  id: c.id,
  companyName: c.companyName,
  domain: c.domain || null,
  email: c.email ?? null,
  emailStatus: null,
  countryCode: c.countryCode,
  phone: c.phone ?? null
})

// ---------------------------------------------------------------- views

export function rawView(data: MockData, raw: MockRawRecord): RawDataRow {
  decorate(data, raw)
  const n = data.datacenter.norms[raw.id]
  const o = raw.original ?? { companyName: '', website: null, email: null, country: '', phone: null, industry: null, companyType: null }
  const c = caseOfRaw(data, raw)
  return {
    id: raw.id,
    sourceType: raw.sourceType,
    sourceName: SRC_LABEL[raw.sourceType] ?? raw.sourceType,
    provider: raw.provider,
    originalName: o.companyName ?? null,
    originalWebsite: o.website ?? null,
    originalEmail: o.email ?? null,
    originalCountry: o.country ?? null,
    normalizedName: n?.fields ? n.fields.companyName : null,
    normStatus: n && raw.processingStatus !== 'RAW' ? n.status : 'PENDING',
    collectedAt: raw.collectedAt,
    processingStatus: raw.processingStatus,
    taskId: raw.taskId ?? null,
    searchId: raw.searchId ?? null,
    importId: raw.importId ?? null,
    companyId: raw.companyId ?? null,
    caseId: c ? c.id : null
  }
}

export function rawDetail(data: MockData, raw: MockRawRecord): RawRecordDetail {
  decorate(data, raw)
  const v = rawView(data, raw)
  return {
    id: raw.id,
    sourceType: raw.sourceType,
    sourceName: v.sourceName,
    provider: raw.provider,
    sourceUrl: raw.sourceUrl,
    providerRecordId: raw.providerRecordId,
    keyword: raw.keyword ?? null,
    collectedAt: raw.collectedAt,
    licenseBasis: raw.licenseBasis,
    idempotencyKey: raw.idempotencyKey,
    processingStatus: raw.processingStatus,
    payload: raw.payload,
    original: raw.original as RawOriginal,
    companyId: raw.companyId ?? null,
    caseId: v.caseId,
    importId: raw.importId ?? null,
    taskId: raw.taskId ?? null,
    searchId: raw.searchId ?? null,
    rejection: raw.rejection ?? null,
    history: (raw.history ?? []).slice().sort((a, b) => a.at - b.at)
  }
}

export function normView(data: MockData, raw: MockRawRecord, full = false): NormalizedRecordDetail | Omit<NormalizedRecordDetail, 'issues' | 'changes' | 'rules' | 'ruleVersion' | 'overrides' | 'manualHistory'> {
  decorate(data, raw)
  const n = raw.processingStatus === 'RAW' ? null : data.datacenter.norms[raw.id]
  const errors = n ? n.issues.filter((i) => i.level === 'error').length : 0
  const warnings = n ? n.issues.filter((i) => i.level === 'warning').length : 0
  const base = {
    rawId: raw.id,
    sourceType: raw.sourceType,
    processingStatus: raw.processingStatus,
    normStatus: n ? n.status : ('PENDING' as const),
    original: raw.original as RawOriginal,
    fields: n ? n.fields : null,
    errors,
    warnings,
    issueText: n ? n.issues.map((i) => `${i.level === 'error' ? '✗ ' : '! '}${i.message}`).join('\n') : '',
    version: n ? n.version : 0,
    normalizedAt: n ? n.normalizedAt : null,
    manual: n ? Object.keys(n.overrides).length > 0 : false,
    editable: isEditable(raw.processingStatus)
  }
  if (!full) return base
  return {
    ...base,
    issues: n ? n.issues : [],
    changes: n ? n.changes : [],
    rules: n ? n.rules : RULES_DEFAULT,
    ruleVersion: n ? n.ruleVersion : RULE_VERSION,
    overrides: n ? n.overrides : {},
    manualHistory: n ? n.manual : []
  }
}

const MERGE_FIELDS: [string, string, boolean][] = [
  ['companyName', 'Company Name', true],
  ['domain', 'Website Domain', true],
  ['email', 'Email', true],
  ['countryCode', 'Country', true],
  ['source', 'Source', false],
  ['companyType', 'Company Type', true],
  ['phone', 'Phone', true],
  ['contacts', 'Contacts', false],
  ['createdAt', 'Created / Collected', false]
]

export function recCompany(c: MockCompany | undefined): DuplicateRecord | null {
  if (!c) return null
  return {
    kind: 'COMPANY',
    id: c.id,
    companyName: c.companyName,
    domain: c.domain || null,
    website: c.website || null,
    email: c.email ?? null,
    countryCode: c.countryCode,
    countryName: c.countryName,
    source: SRC_LABEL[c.source] ?? c.source,
    companyType: c.companyType || null,
    phone: c.phone ?? null,
    contacts: c.contacts,
    createdAt: c.createdAt,
    leadStatus: c.leadStatus,
    leadGrade: c.leadGrade,
    archived: !!c.archivedAt
  }
}

export function recRaw(data: MockData, raw: MockRawRecord): DuplicateRecord | null {
  const n = data.datacenter.norms[raw.id]
  if (!n) return null
  const f = n.fields
  return {
    kind: 'RAW',
    id: raw.id,
    companyName: f.companyName,
    domain: f.domain,
    website: f.website,
    email: f.email,
    countryCode: f.countryCode ?? '',
    countryName: f.countryName ?? null,
    source: `${SRC_LABEL[raw.sourceType] ?? raw.sourceType}${raw.importId ? ` · ${raw.importId}` : raw.taskId ? ` · ${raw.taskId}` : ''}`,
    companyType: f.companyType,
    phone: f.phone,
    contacts: 0,
    createdAt: new Date(raw.collectedAt).toISOString(),
    emailStatus: f.emailStatus ?? null
  }
}

export function caseView(data: MockData, c: DupCase, full = false): DuplicateCaseDetail | Omit<DuplicateCaseDetail, 'fields' | 'missing'> {
  const A = recCompany(data.companies.find((x) => x.id === c.aCompanyId) ?? data.archived.find((x) => x.id === c.aCompanyId))
  const bRaw = c.b.kind === 'RAW' ? c.b : null
  const bCompany = c.b.kind === 'COMPANY' ? c.b : null
  const B = bRaw
    ? recRaw(data, data.leadgen.raws.find((r) => r.id === bRaw.rawId) as MockRawRecord)
    : recCompany(data.companies.find((x) => x.id === bCompany?.companyId) ?? data.archived.find((x) => x.id === bCompany?.companyId))
  const base = {
    id: c.id,
    type: c.type,
    status: c.status,
    createdAt: c.createdAt,
    detectedBy: c.detectedBy,
    score: c.score,
    confidence: (c.score >= 70 ? 'High' : c.score >= 50 ? 'Medium' : 'Low') as 'High' | 'Medium' | 'Low',
    evidence: c.evidence,
    a: A,
    b: B,
    decision: c.decision
  }
  if (!full) return base
  const inc = c.type === 'INCOMING'
  const fields: MergeField[] = MERGE_FIELDS.map(([key, label, mg]) => ({
    key,
    label,
    mergeable: mg && !(inc && key === 'contacts'),
    a: A ? ((A as unknown as Record<string, string | number | null>)[key] ?? null) : null,
    b: B ? ((B as unknown as Record<string, string | number | null>)[key] ?? null) : null,
    same: A && B ? String((A as unknown as Record<string, unknown>)[key] ?? '') === String((B as unknown as Record<string, unknown>)[key] ?? '') : false
  }))
  const missing = c.status === 'OPEN' && (!data.companies.some((x) => x.id === c.aCompanyId) || !!(bCompany && !data.companies.some((x) => x.id === bCompany.companyId)))
  return { ...base, fields, missing }
}

export function batchView(b: ImportBatch): ImportBatchView {
  return {
    id: b.id,
    type: b.type,
    typeLabel: BATCH_TYPE[b.type] ?? b.type,
    label: b.label,
    fileName: b.fileName,
    entity: b.entity,
    total: b.total,
    processed: b.processed,
    success: b.created,
    duplicates: b.linked + b.review,
    linked: b.linked,
    review: b.review,
    skipped: b.skipped,
    failed: b.failed,
    status: b.status as ImportBatchStatus,
    createdAt: b.createdAt,
    finishedAt: b.finishedAt,
    source: b.source,
    license: b.license,
    delimiter: b.delimiter,
    encoding: b.encoding,
    fileError: b.fileError,
    by: b.by
  }
}

export function batchDetail(data: MockData, b: ImportBatch): ImportBatchDetail {
  const rows = b.rows.map((r) => {
    const c = r.caseId ? data.datacenter.cases.find((x) => x.id === r.caseId) : null
    return {
      ...r,
      companyId: r.companyId == null ? null : String(r.companyId),
      caseStatus: c ? c.status : null,
      caseDecision: c?.decision ? c.decision.action : null
    }
  })
  return { ...batchView(b), rows }
}

// ---------------------------------------------------------------- paginated lists

const kw = (q: Record<string, unknown>, ...vals: (string | null | undefined)[]): boolean => {
  const k = clean(q.keyword).toLowerCase()
  return !k || vals.some((v) => !!v && String(v).toLowerCase().includes(k))
}

export function sortRows<T extends Record<string, unknown>>(rows: T[], q: Record<string, unknown>, def: string): T[] {
  const sort = clean(q.sort) || def
  if (!sort) return rows
  const [k, d] = sort.split(',')
  return rows.slice().sort((a, b) => {
    const x = a[k]
    const y = b[k]
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    return (x > y ? 1 : x < y ? -1 : 0) * (d === 'desc' ? -1 : 1)
  })
}

export function rawPage(data: MockData, q: Record<string, unknown>): RawDataPage {
  decorateAll(data)
  const stats: RawDataStats = { total: 0, RAW: 0, NORMALIZED: 0, FAILED: 0, IN_REVIEW: 0, IMPORTED: 0, LINKED: 0, REJECTED: 0 }
  const all = visible(data.leadgen.raws).map((r) => rawView(data, r))
  stats.total = all.length
  all.forEach((r) => {
    stats[r.processingStatus] = (stats[r.processingStatus] ?? 0) + 1
  })
  let rows = all.filter((r) => kw(q, r.id, r.originalName, r.normalizedName, r.originalWebsite))
  if (clean(q.source)) rows = rows.filter((r) => r.sourceType === q.source)
  if (clean(q.status)) rows = rows.filter((r) => r.processingStatus === q.status)
  if (clean(q.ref)) {
    const ref = clean(q.ref).toUpperCase()
    rows = rows.filter((r) => [r.taskId, r.searchId, r.importId, r.caseId].includes(ref))
  }
  if (clean(q.days)) {
    const from = sod(Date.now()) - (toInt(q.days, 7) - 1) * DAY
    rows = rows.filter((r) => r.collectedAt >= from)
  }
  const page = paginate(sortRows(rows as unknown as Record<string, unknown>[], q, 'collectedAt,desc') as unknown as RawDataRow[], q.page, q.size)
  return { ...page, stats }
}

function sod(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function normalizedPage(data: MockData, q: Record<string, unknown>): NormalizedDataPage {
  decorateAll(data)
  const all = visible(data.leadgen.raws).map((r) => normView(data, r))
  const ready = (r: (typeof all)[number]): boolean => r.normStatus === 'CLEANED' && r.processingStatus === 'NORMALIZED'
  const stats: NormalizedDataStats = {
    total: all.length,
    pending: all.filter((r) => r.normStatus === 'PENDING').length,
    cleaned: all.filter((r) => r.normStatus === 'CLEANED').length,
    failed: all.filter((r) => r.normStatus === 'FAILED').length,
    ready: all.filter(ready).length
  }
  let rows = all
  const tab = clean(q.tab)
  if (tab === 'READY') rows = rows.filter(ready)
  else if (tab && tab !== 'ALL') rows = rows.filter((r) => r.normStatus === tab)
  rows = rows.filter((r) => kw(q, r.rawId, r.original?.companyName, r.fields?.companyName, r.fields?.domain))
  if (clean(q.source)) rows = rows.filter((r) => r.sourceType === q.source)
  if (clean(q.issue)) {
    const issue = clean(q.issue).toLowerCase()
    rows = rows.filter((r) => r.issueText.toLowerCase().includes(issue))
  }
  const enriched = rows.map((r) => ({
    ...r,
    companyNameSort: r.fields ? r.fields.companyName : r.original.companyName,
    completeness: r.fields ? r.fields.completeness : null
  }))
  const page = paginate(sortRows(enriched as unknown as Record<string, unknown>[], q, 'rawId,desc') as unknown as (typeof enriched)[number][], q.page, q.size)
  return { ...page, stats, ruleVersion: RULE_VERSION }
}

export function duplicatePage(data: MockData, q: Record<string, unknown>): DuplicateCasePage {
  const all = visible(data.datacenter.cases).map((c) => caseView(data, c))
  const dec = (a: string): number => all.filter((c) => c.decision?.action === a).length
  const stats: DuplicateStats = {
    open: all.filter((c) => c.status === 'OPEN').length,
    resolved: all.filter((c) => c.status !== 'OPEN').length,
    merged: dec('MERGE'),
    kept: dec('KEEP_A') + dec('KEEP_B'),
    different: dec('DIFFERENT'),
    closed: dec('AUTO_CLOSED')
  }
  let rows = all
  const status = clean(q.status)
  if (status && status !== 'ALL') rows = status === 'RESOLVED' ? rows.filter((c) => c.status !== 'OPEN') : rows.filter((c) => c.status === status)
  if (clean(q.type)) rows = rows.filter((c) => c.type === q.type)
  rows = rows.filter((c) => kw(q, c.id, c.a?.companyName ?? '', c.b?.companyName ?? '', c.a?.domain ?? '', c.b?.domain ?? ''))
  const page = paginate(sortRows(rows as unknown as Record<string, unknown>[], q, status === 'OPEN' ? 'score,desc' : 'createdAt,desc') as unknown as (typeof all)[number][], q.page, q.size)
  return { ...page, stats }
}

export function importPage(data: MockData, q: Record<string, unknown>): { records: ImportBatchView[]; total: number; page: number; size: number; stats: ImportHistoryStats } {
  const all = visible(data.datacenter.batches).map(batchView)
  const stats: ImportHistoryStats = {
    batches: all.length,
    rows: all.reduce((s, b) => s + b.processed, 0),
    created: all.reduce((s, b) => s + b.success, 0),
    duplicates: all.reduce((s, b) => s + b.duplicates, 0),
    failed: all.reduce((s, b) => s + b.failed, 0)
  }
  let rows = all.filter((b) => kw(q, b.id, b.label, b.fileName))
  if (clean(q.type)) rows = rows.filter((b) => b.type === q.type)
  if (clean(q.status)) rows = rows.filter((b) => b.status === q.status)
  const page = paginate(sortRows(rows as unknown as Record<string, unknown>[], q, 'createdAt,desc') as unknown as ImportBatchView[], q.page, q.size)
  return { ...page, stats }
}

/** Source options for the Data Center filters (prototype `SRC_OPTS`, MANUAL excluded). */
export const DC_SOURCE_OPTIONS: { value: string; label: string }[] = Object.keys(SRC_LABEL)
  .filter((k) => k !== 'MANUAL')
  .map((k) => ({ value: k, label: SRC_LABEL[k] }))

/** Shared helper for the Data Center pages: 'READY' tab predicate. */
export function isReadyToImport(row: { normStatus: string; processingStatus: string }): boolean {
  return row.normStatus === 'CLEANED' && row.processingStatus === 'NORMALIZED'
}


// ---------------------------------------------------------------- workflows (handlers stay thin)

/** Fields a merge decision may copy from the other record (prototype `MERGEABLE`). */
export const MERGEABLE = ['companyName', 'domain', 'email', 'countryCode', 'companyType', 'phone'] as const

export interface ResolveBody {
  action: string
  fields?: Record<string, string>
  note?: string
  idempotencyKey?: string
}

/**
 * Resolve one duplicate review case. Nothing is ever merged without an explicit decision:
 * - INCOMING + KEEP_A          → the raw record is linked to A as an additional source
 * - INCOMING + KEEP_B / MERGE  → chosen fields of B are copied onto A, then linked
 * - INCOMING + DIFFERENT       → a separate company is created (its domain must be free)
 * - CRM_PAIR  + KEEP_A/KEEP_B  → the other company is archived (never deleted), contacts move
 * - CRM_PAIR  + MERGE          → chosen fields are copied, then the other company is archived
 * - CRM_PAIR  + DIFFERENT      → the pair is remembered and skipped by later scans
 */
export function resolveCase(data: MockData, c: DupCase, body: ResolveBody, by: string, at: number): DupCase {
  if (c.status !== 'OPEN') {
    /* Same idempotency key answers the original result again (retry safety). */
    if (body.idempotencyKey && c.decision?.key === body.idempotencyKey) return c
    throw fail(409, `Case already ${c.status.toLowerCase()} (${c.decision?.action ?? '—'})`)
  }
  const act = clean(body.action)
  if (!['KEEP_A', 'KEEP_B', 'MERGE', 'DIFFERENT'].includes(act)) {
    throw fail(400, 'action must be KEEP_A, KEEP_B, MERGE or DIFFERENT')
  }
  const A = data.companies.find((x) => x.id === c.aCompanyId)
  if (!A) throw fail(409, 'Record A no longer exists in CRM (archived) — this case cannot be resolved')

  const snap: { a: unknown; b: unknown } = { a: recCompany(A), b: null }
  const changes: NormalizeChange[] = []
  let choice: Record<string, string> = {}
  if (act === 'MERGE') {
    choice = body.fields ?? {}
    const bad = Object.keys(choice).filter((k) => !(MERGEABLE as readonly string[]).includes(k) || !['a', 'b'].includes(choice[k]))
    if (bad.length) throw fail(400, `Invalid merge fields: ${bad.join(', ')}`)
  }
  if (act === 'KEEP_B') MERGEABLE.forEach((k) => (choice[k] = 'b'))

  const apply = (target: MockCompany, src: Record<string, unknown>, excludeId?: number): void => {
    MERGEABLE.forEach((k) => {
      if (choice[k] !== 'b') return
      const nv = (src[k] ?? null) as string | null
      const cur = ((target as unknown as Record<string, unknown>)[k] ?? null) as string | null
      if (String(cur ?? '') === String(nv ?? '')) return
      if (k === 'domain' && nv && data.companies.some((x) => x.id !== target.id && x.id !== excludeId && x.domain === nv)) {
        throw fail(409, `Domain ${nv} is already used by another company`)
      }
      if (k === 'companyName' && !nv) return
      changes.push({ field: k, before: cur, after: nv, rule: `Duplicate review ${c.id}` })
      ;(target as unknown as Record<string, string | null>)[k] = nv
      if (k === 'domain') target.website = nv ? `https://${nv}` : ''
      if (k === 'countryCode') target.countryName = CN[nv ?? ''] ?? nv ?? ''
    })
  }

  let result: { companyId?: number; createdCompanyId?: number; archivedCompanyId?: number; changes?: NormalizeChange[] } = {}
  if (c.type === 'INCOMING') {
    const raw = rawById(data, (c.b as { rawId: string }).rawId)
    if (!raw) throw fail(409, 'The incoming record no longer exists — this case cannot be resolved')
    const n = data.datacenter.norms[raw.id]
    if (!n) throw fail(409, 'The incoming record has no normalized version — normalize it first')
    snap.b = recRaw(data, raw)
    const res = data.leadgen.results.find((r) => r.rawId === raw.id)
    if (act === 'DIFFERENT') {
      if (n.fields.domain && data.companies.some((x) => x.domain === n.fields.domain)) {
        throw fail(409, 'That domain already belongs to a CRM company — cannot create a separate company')
      }
      const nc = createCompanyFrom(data, n.fields, raw.sourceType, raw, at)
      data.datacenter.notDup.push(pairKey(keyOf(A), keyOf(n.fields)), pairKey(keyOf(A), `C${nc.id}`))
      raw.processingStatus = 'IMPORTED'
      raw.companyId = nc.id
      if (res) Object.assign(res, { status: 'IMPORTED', companyId: nc.id })
      result = { createdCompanyId: nc.id }
      pushHistory(raw, at, 'Duplicate review: marked different', `${c.id} · created company #${nc.id}`)
    } else {
      decorateCompany(A)
      if (act !== 'KEEP_A') apply(A, snap.b as Record<string, unknown>)
      if (changes.length) A.history = (A.history ?? []).concat({ at, event: `Updated by ${c.id} (${act})`, changes })
      linkSource(data, A, raw, at, `duplicate review ${c.id}`)
      raw.processingStatus = 'LINKED'
      raw.companyId = A.id
      if (res) Object.assign(res, { status: 'LINKED', companyId: A.id })
      result = { companyId: A.id, changes }
      pushHistory(raw, at, 'Duplicate review: linked', `${c.id} · ${act} · company #${A.id}${changes.length ? ` · updated ${changes.map((x) => x.field).join(', ')}` : ''}`)
    }
  } else {
    const B = data.companies.find((x) => x.id === (c.b as { companyId: number }).companyId)
    if (!B) throw fail(409, 'Record B no longer exists in CRM (archived) — this case cannot be resolved')
    snap.b = recCompany(B)
    if (act === 'DIFFERENT') {
      data.datacenter.notDup.push(pairKey(`C${A.id}`, `C${B.id}`))
    } else {
      const keep = act === 'KEEP_B' ? B : A
      const lose = act === 'KEEP_B' ? A : B
      if (act === 'MERGE') apply(A, snap.b as Record<string, unknown>, B.id)
      archiveCompany(data, lose, keep, at, c.id)
      if (changes.length) keep.history = (keep.history ?? []).concat({ at, event: `Updated by ${c.id} (MERGE)`, changes })
      result = { companyId: keep.id, archivedCompanyId: lose.id, changes }
    }
  }

  c.status = 'RESOLVED'
  c.decision = {
    action: act as DuplicateAction,
    at,
    by,
    note: clean(body.note) || null,
    key: body.idempotencyKey ?? null,
    snapshot: snap,
    result,
    fields: act === 'MERGE' ? choice : null
  }
  return c
}

/** `POST /data/normalize` — at most 200 records per request; imported rows are skipped. */
export function runNormalize(
  data: MockData,
  body: { rawIds?: string[]; scope?: string; rules?: Partial<NormalizeRules> },
  at: number
): NormalizeRunResult {
  const rules: NormalizeRules = { ...RULES_DEFAULT, ...(body.rules ?? {}) }
  const list: MockRawRecord[] =
    body.scope === 'ALL_PENDING'
      ? data.leadgen.raws.filter((r) => r.processingStatus === 'RAW')
      : (body.rawIds ?? []).map((id) => rawById(data, id)).filter((r): r is MockRawRecord => !!r)
  if (!list.length) throw fail(400, 'No records to normalize')
  if (list.length > 200) throw fail(400, 'At most 200 records per request (prototype limit) — send them in chunks')
  const out: NormalizeRunResult = { processed: 0, cleaned: 0, failed: 0, skipped: 0, ruleVersion: RULE_VERSION, skippedIds: [] }
  list.forEach((raw) => {
    if (!isEditable(raw.processingStatus)) {
      out.skipped++
      out.skippedIds.push(raw.id)
      return
    }
    const n = normalizeRaw(data, raw, rules, at, 'Owner run')
    out.processed++
    if (n.status === 'FAILED') out.failed++
    else out.cleaned++
  })
  return out
}

const CORRECTABLE = ['companyName', 'website', 'email', 'country', 'phone', 'industry', 'companyType', 'legalForm']

/** `PUT /normalized-data/{id}` — manual correction; the note is part of the audit trail. */
export function correctRecord(
  data: MockData,
  raw: MockRawRecord,
  body: { overrides?: Record<string, string>; note?: string; version?: number | string },
  by: string,
  at: number
): MockNormalized {
  if (!isEditable(raw.processingStatus)) {
    throw fail(409, `Record is ${raw.processingStatus} — corrections after import/review do not change CRM; edit the company instead`)
  }
  const prev = data.datacenter.norms[raw.id]
  if (prev && body.version != null && toInt(body.version, -1) !== prev.version) {
    throw fail(409, `Version conflict — the record changed (now v${prev.version}). Reload and try again.`)
  }
  const note = clean(body.note)
  if (note.length < 3) throw fail(400, 'A correction note is required for the audit trail')
  const overrides: Record<string, string> = {}
  CORRECTABLE.forEach((k) => {
    if (!body.overrides || !(k in body.overrides)) return
    const v = body.overrides[k]
    const orig = (raw.original ?? {})[k as keyof RawOriginal]
    if (clean(v) !== clean(orig)) overrides[k] = v
  })
  const base = prev ?? normalizeRaw(data, raw, RULES_DEFAULT, at)
  base.overrides = overrides
  base.manual = base.manual.concat({ at, by, note, fields: Object.keys(overrides) })
  const rec = normalizeRaw(data, raw, base.rules, at, 'Manual correction')
  pushHistory(raw, at, `Corrected by ${by}`, note + (Object.keys(overrides).length ? ` · ${Object.keys(overrides).join(', ')}` : ''))
  return rec
}

/** `POST /normalized-data/{id}/review` — REJECT (reason required) or REOPEN (rejected only). */
export function reviewRecord(
  data: MockData,
  raw: MockRawRecord,
  body: { decision?: string; reason?: string; note?: string },
  by: string,
  at: number
): RawDataRow {
  const res = data.leadgen.results.find((r) => r.rawId === raw.id)
  if (body.decision === 'REJECT') {
    if (!isEditable(raw.processingStatus)) throw fail(409, 'Only records that are not imported or in review can be rejected')
    const reason = clean(body.reason)
    if (!reason) throw fail(400, 'A rejection reason is required')
    raw.processingStatus = 'REJECTED'
    raw.rejection = { reason, note: clean(body.note) || null, at }
    if (res) res.status = 'REJECTED'
    pushHistory(raw, at, `Rejected by ${by}`, reason + (clean(body.note) ? ` · ${clean(body.note)}` : ''))
  } else if (body.decision === 'REOPEN') {
    if (raw.processingStatus !== 'REJECTED') throw fail(409, 'Only rejected records can be reopened')
    const n = data.datacenter.norms[raw.id]
    raw.processingStatus = n ? (n.status === 'FAILED' ? 'FAILED' : 'NORMALIZED') : 'RAW'
    raw.rejection = null
    if (res) res.status = 'NEW'
    pushHistory(raw, at, `Reopened by ${by}`, null)
  } else {
    throw fail(400, 'decision must be REJECT or REOPEN')
  }
  return rawView(data, raw)
}
