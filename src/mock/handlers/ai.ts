/**
 * T15 AI workspace handlers (port of prototype mock-ai.js). DEV mock mode only.
 *
 * All four tools run on a rule-based demo fixture (`DEMO_FIXTURE` provider): every run is recorded
 * in `data.ai.runs` (RUN-#####), every generated email draft in `data.ai.drafts` (GEN-####).
 * Runs list the fields shared with the provider (prototype TBD-23) and the guard() refuses runs
 * when the AI provider is not configured or the daily run limit is reached.
 *
 * Real backend: the same routes on the server (provider from Settings → AI Configuration).
 */
import type { MockRouter, MockRequest } from '../adapter'
import type { MockAnalysis, MockCompany, MockContact, MockData, MockGenDraft, StoredGrade } from '../types'
import { getMockDb } from '../db'
import { DAY, fail, ok, paginate, pad, sod, toInt } from '../util'
import { addActivity, analysesOf, nextSeqId, decorateCrm } from '../crm'
import { W8, W_LABEL } from '../seed/crm'
import { analyzeText, inView } from './email'
import { visible } from '../state'

type Db = MockData

const EMAIL_TYPES = [
  'First Outreach',
  'Short Follow-up',
  'Product / Process Introduction',
  'Case Study / Advantages',
  'Quotation Cover',
  'Reply to Customer',
] as const
const TONES = ['Professional', 'Friendly', 'Concise'] as const
const THRESHOLDS = { A: 75, B: 55, C: 35, minKnown: 50 } as const
const ZH_TYPE: Record<string, string> = {
  'First Outreach': '首次开发信',
  'Short Follow-up': '简短跟进',
  'Product / Process Introduction': '产品/工艺介绍',
  'Case Study / Advantages': '案例/优势介绍',
  'Quotation Cover': '报价附信',
  'Reply to Customer': '客户回复',
}

/** Merge query + body (same flat payload shape as the other handlers). */
function payload(req: MockRequest): Record<string, unknown> {
  return { ...req.query, ...(typeof req.body === 'object' && req.body !== null ? req.body : {}) }
}

function one(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim() : ''
}

function getCompany(data: Db, id: unknown): MockCompany {
  const n = toInt(id, 0)
  const c = data.companies.find((x) => x.id === n) ?? data.archived.find((x) => x.id === n)
  if (!c) throw fail(404, `Company #${String(id)} not found`)
  decorateCrm(c)
  if (c.archivedAt) throw fail(409, 'Company is archived — restore it first')
  return c
}

function contactOf(data: Db, id: unknown): MockContact | undefined {
  if (id === null || id === undefined || id === '') return undefined
  return data.crm.contacts.find((x) => x.id === String(id))
}

/** Prototype `guard` — provider must be configured and the daily run budget not exhausted. */
function guard(data: Db): void {
  const ai = data.settings.ai
  if (ai.provider === 'NONE') {
    throw fail(409, 'AI is not configured — Settings → AI Configuration')
  }
  const today = data.ai.runs.filter((r) => r.at >= sod(Date.now())).length
  if (today >= ai.maxDailyRuns) {
    throw fail(429, `Daily AI run limit reached (${ai.maxDailyRuns}) — Settings → AI Configuration`)
  }
}

/** Prototype `run` — record the usage row (cap 500). */
function addRun(
  data: Db,
  type: 'COMPANY_ANALYSIS' | 'LEAD_SCORE' | 'EMAIL_GENERATION' | 'REPLY_ANALYSIS',
  companyId: number | null,
  companyName: string | null,
  shared: string[],
  result: string,
): string {
  const id = nextSeqId(data, 'RUN', 5)
  const ai = data.settings.ai
  data.ai.runs.push({
    id,
    type,
    companyId,
    companyName,
    at: Date.now(),
    model: ai.model,
    promptVersion: ai.promptVersion,
    result,
    sharedFields: shared,
  })
  if (data.ai.runs.length > 500) data.ai.runs.splice(0, data.ai.runs.length - 500)
  return id
}

const SHARED_COMPANY = ['company name', 'country', 'website', 'company type', 'products', 'description']

function sharedFor(c: MockCompany, includeTrades: boolean, tradeCount: number): string[] {
  const shared = SHARED_COMPANY.slice()
  if (includeTrades) shared.push(`trade records (${tradeCount})`)
  void c
  return shared
}

/** Prototype `GRADE` — thresholds are demo values (TBD-16). */
function suggestedGradeOf(total: number, knownW: number): 'A' | 'B' | 'C' | 'D' | null {
  if (knownW < THRESHOLDS.minKnown) return null
  if (total >= THRESHOLDS.A) return 'A'
  if (total >= THRESHOLDS.B) return 'B'
  if (total >= THRESHOLDS.C) return 'C'
  return 'D'
}

function reasoningOf(a: MockAnalysis): string[] {
  const rows = a.score.breakdown.filter((f) => f.score != null)
  rows.sort((x, y) => (y.score as number) / y.weight - (x.score as number) / x.weight)
  const top = rows.slice(0, 3)
  const lines = top.map(
    (f) =>
      `${f.label}: ${f.score}/${f.weight} — ${
        (f.score as number) / f.weight >= 0.75 ? 'strong signal' : (f.score as number) / f.weight >= 0.4 ? 'partial signal' : 'weak signal'
      }`,
  )
  const unknown = a.score.breakdown.filter((f) => f.score == null).map((f) => f.label)
  if (unknown.length) lines.push(`Unknown (scored 0, not assumed): ${unknown.join(', ')}`)
  const g = a.suggestedGrade
  lines.push(
    g
      ? `Suggested grade ${g} — ${a.score.total}/100 with ${a.score.knownWeight}/100 of the weight known.`
      : `No grade suggested — only ${a.score.knownWeight}/100 of the weight is backed by data (minimum ${THRESHOLDS.minKnown}).`,
  )
  return lines
}

/** Per-run inputs (prototype `a.inputs`). */
function inputsOf(c: MockCompany, q: Record<string, unknown>, tradeCount: number): MockAnalysis['inputs'] {
  const desc = one(q.description)
  const products = one(q.products)
  return {
    website: c.website ?? null as unknown as undefined,
    description: desc ? '(edited for this run)' : 'company record',
    products: products ? '(edited for this run)' : 'company record',
    tradeRecords: q.includeTrades === false ? 0 : tradeCount,
  } as MockAnalysis['inputs']
}

/**
 * Score one company (prototype scoring core). Unknown factors score 0 and never get full marks;
 * per-run description / products overrides are applied to a copy, never written back.
 */
function analyzeCompany(data: Db, c: MockCompany, q: Record<string, unknown>, type: 'COMPANY_ANALYSIS' | 'LEAD_SCORE'): MockAnalysis {
  const includeTrades = q.includeTrades !== false
  const tr = includeTrades ? data.crm.trades.filter((t) => t.companyId === c.id) : []
  const pcb = tr.filter((t) => t.pcbRelevance === 'PCB_HS')
  const last = pcb.length ? Math.max(...pcb.map((t) => Date.parse(t.shipmentDate))) : null
  const cts = data.crm.contacts.filter((x) => x.companyId === c.id && !x.archived)
  const titles = ['Owner / Founder', 'Procurement Manager', 'Buyer', 'Engineer', 'Other']
  const best = cts.length
    ? Math.min(...cts.map((x) => titles.indexOf(x.jobTitle ?? '')).filter((i) => i >= 0))
    : null
  const at = Date.now()
  const yr = pcb.filter((t) => Date.parse(t.shipmentDate) > at - 365 * DAY).length
  const description = one(q.description) || c.description || ''
  const products = one(q.products) || c.products || ''
  const s: Record<string, number | null> = {
    industryMatch: c.pcbRelated === true ? (['PCB Manufacturer', 'PCB Buyer'].includes(c.companyType ?? '') ? 20 : 16) : c.pcbRelated === false ? 4 : null,
    purchasingEvidence: pcb.length ? Math.min(20, 8 + pcb.length * 3) : null,
    purchaseFrequency: pcb.length ? Math.min(15, yr * 4) : null,
    companySize: c.employeeSize ? Math.min(10, 2 + ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'].indexOf(c.employeeSize) * 2) : null,
    contactPosition: best != null && Number.isFinite(best) ? Math.max(2, 10 - best * 1.2) : null,
    emailQuality: cts.some((x) => x.emailStatus === 'VALID') ? 9 : cts.some((x) => x.emailStatus === 'UNVERIFIED') ? 5 : null,
    recentPurchase: last ? (at - last < 180 * DAY ? 10 : at - last < 365 * DAY ? 5 : 1) : null,
    sourceReliability: c.source === 'CUSTOMS' ? 5 : 4,
  }
  Object.keys(s).forEach((k) => {
    if (s[k] != null) s[k] = Math.round(s[k] as number)
  })
  const known = Object.keys(s).filter((k) => s[k] != null)
  const knownW = known.reduce((a, k) => a + W8[k], 0)
  const total = known.reduce((a, k) => a + (s[k] as number), 0)
  const confidence = knownW >= 80 ? 'High' : knownW >= 55 ? 'Medium' : 'Low'
  const evid = [
    ...pcb.slice(0, 3).map((t) => ({
      kind: 'TRADE' as const,
      id: t.id,
      text: `${t.shipmentDate} · HS ${t.hsCode} · ${t.description ?? ''} · from ${t.exporter ?? '—'}`,
    })),
    ...(c.website ? [{ kind: 'URL' as const, id: c.website, text: 'Company website products page (fixture)' }] : []),
  ]
  const missing = Object.keys(s)
    .filter((k) => s[k] == null)
    .map((k) => W_LABEL[k])
    .concat(c.annualRevenue == null ? ['Annual revenue'] : [])
  const nm = c.companyName.replace('[DEMO] ', '')
  data.seq.AI = (data.seq.AI ?? 0) + 1
  const analysis: MockAnalysis = {
    id: `AI-${pad(data.seq.AI, 5)}`,
    companyId: c.id,
    createdAt: at,
    model: data.settings.ai.model,
    promptVersion: `company-analysis ${data.settings.ai.promptVersion}`,
    type,
    result: {
      businessOverview: `[DEMO] ${c.companyType || 'Company'} in ${c.city || c.countryName}; products: ${products || 'unknown'}.${description ? ' Description on record.' : ''}`,
      pcbRelevance:
        c.pcbRelated === true
          ? 'Likely — company type and products reference PCB / PCBA'
          : c.pcbRelated === false
            ? 'Unlikely from available data'
            : 'Unknown — not enough evidence',
      pcbaRelevance: ['PCBA Manufacturer', 'EMS Provider', 'ODM'].includes(c.companyType ?? '')
        ? 'Likely — assembly services listed'
        : 'Unknown',
      potentialProducts: pcb.length ? ['Multilayer rigid PCB', 'Quick-turn prototypes'] : ['Unknown — no purchasing evidence yet'],
      purchasingEvidence: evid.filter((e) => e.kind === 'TRADE'),
      outreachAngle: pcb.length
        ? 'Reference recent PCB imports; offer second-source quote for multilayer boards.'
        : 'Start with capability introduction; ask about current PCB sourcing.',
      missingInformation: missing,
      evidence: evid,
    },
    score: {
      total,
      knownWeight: knownW,
      breakdown: Object.keys(W8).map((k) => ({ key: k, label: W_LABEL[k], weight: W8[k], score: s[k] })),
    },
    confidence: confidence as 'High' | 'Medium' | 'Low',
    suggestedGrade: suggestedGradeOf(total, knownW),
    inputs: inputsOf(c, q, tr.length),
  }
  analysis.reasoning = reasoningOf(analysis)
  data.crm.analyses.push(analysis)
  setLeadScore(data, c, total)
  const runId = addRun(data, type, c.id, nm, sharedFor(c, includeTrades, tr.length), `${analysis.id} · score ${total}/100`)
  analysis.inputs = { ...analysis.inputs, run: runId } as MockAnalysis['inputs']
  addActivity(data, c.id, 'AI', type === 'LEAD_SCORE' ? `AI lead score ${analysis.id}` : `AI company analysis ${analysis.id}`, `Score ${total}/100 · ${confidence} confidence`, { kind: 'ANALYSIS', id: analysis.id }, at)
  return analysis
}

function setLeadScore(data: Db, c: MockCompany, total: number): void {
  const view = c as MockCompany & { leadScore?: number }
  view.leadScore = total
  void data
}

function analysisView(a: MockAnalysis): Record<string, unknown> {
  return {
    ...a,
    suggestedGrade: a.suggestedGrade ?? suggestedGradeOf(a.score.total, a.score.knownWeight),
    reasoning: a.reasoning ?? reasoningOf(a),
  }
}

/** Prototype `tradesOf` for the trade-count checkbox label. */
function tradeCounts(data: Db, companyId: number): { total: number; pcb: number } {
  const tr = data.crm.trades.filter((t) => t.companyId === companyId)
  return { total: tr.length, pcb: tr.filter((t) => t.pcbRelevance === 'PCB_HS').length }
}

export function registerAiHandlers(router: MockRouter): void {
  const db = (): Db => getMockDb().data
  const bump = (): void => getMockDb().bump()

  // ------------------------------------------------------------- AI settings (banner)

  router.register('GET', /^\/ai\/meta$/, () => {
    const data = db()
    const ai = data.settings.ai
    return ok({
      emailTypes: EMAIL_TYPES.slice(),
      tones: TONES.slice(),
      thresholds: THRESHOLDS,
      settings: {
        provider: ai.provider,
        model: ai.model,
        dataSharing: ai.dataSharing,
        maxDailyRuns: ai.maxDailyRuns,
        temperature: ai.temperature,
        promptVersion: ai.promptVersion,
        runsToday: data.ai.runs.filter((r) => r.at >= sod(Date.now())).length,
      },
    })
  })

  // ------------------------------------------------------------- Company analysis / lead scoring

  router.register('POST', /^\/ai\/companies\/(\d+)\/analyze$/, (req) => {
    const data = db()
    guard(data)
    const c = getCompany(data, req.params[0])
    const q = payload(req)
    const desc = one(q.description)
    if (desc.length > 2000) throw fail(400, 'Description is limited to 2,000 characters')
    const products = one(q.products)
    if (products.length > 300) throw fail(400, 'Products are limited to 300 characters')
    const a = analyzeCompany(data, c, q, 'COMPANY_ANALYSIS')
    bump()
    return ok(analysisView(a))
  })

  router.register('POST', /^\/ai\/companies\/(\d+)\/score$/, (req) => {
    const data = db()
    guard(data)
    const c = getCompany(data, req.params[0])
    const a = analyzeCompany(data, c, payload(req), 'LEAD_SCORE')
    bump()
    return ok(analysisView(a))
  })

  router.register('GET', /^\/ai\/companies\/(\d+)\/history$/, (req) => {
    const data = db()
    const companyId = toInt(req.params[0], 0)
    const q = req.query
    let rows = analysesOf(data, companyId)
    if (q.type) rows = rows.filter((a) => a.type === q.type)
    const size = toInt(q.size, 20)
    const recs = rows.slice(0, size)
    return ok({ records: recs, total: rows.length })
  })

  router.register('GET', /^\/ai\/analysis\/([A-Za-z0-9-]+)$/, (req) => {
    const data = db()
    const a = data.crm.analyses.find((x) => x.id === req.params[0])
    if (!a) throw fail(404, `Analysis ${req.params[0]} not found`)
    return ok(analysisView(a))
  })

  router.register('POST', /^\/ai\/companies\/(\d+)\/apply-grade$/, (req) => {
    const data = db()
    const c = getCompany(data, req.params[0])
    const q = payload(req)
    const a = data.crm.analyses.find((x) => x.id === String(q.analysisId ?? '') && x.companyId === c.id)
    if (!a) throw fail(400, 'Select the analysis whose grade you apply')
    const g = a.suggestedGrade ?? suggestedGradeOf(a.score.total, a.score.knownWeight)
    if (!g) throw fail(409, 'This analysis has too little data for a grade — add information first')
    if (q.confirmed !== true) throw fail(422, 'Applying a grade requires an explicit confirmation by the Owner')
    if (Date.now() - a.createdAt > 30 * DAY) throw fail(409, 'Analysis is older than 30 days — score again first')
    const from = c.leadGrade && c.leadGrade !== ('UNKNOWN' as StoredGrade) ? c.leadGrade : null
    if (from === g) {
      return ok({ changed: false, from, leadGrade: g, analysisId: a.id })
    }
    c.leadGrade = g
    c.version = (c.version ?? 0) + 1
    c.updatedAt = new Date(Date.now()).toISOString()
    c.history = c.history ?? []
    c.history.push({ at: Date.now(), event: `Grade applied from Lead Scoring (${a.id})` })
    addActivity(data, c.id, 'GRADE', `Lead grade ${from ?? 'Unknown'} → ${g}`, `Based on ${a.id} (score ${a.score.total}/100)`, { kind: 'ANALYSIS', id: a.id })
    bump()
    return ok({ changed: true, from, leadGrade: g, analysisId: a.id })
  })

  router.register('GET', /^\/ai\/scoring-config$/, () => {
    const data = db()
    return ok({
      weights: Object.keys(W8).map((k) => ({ key: k, label: W_LABEL[k], weight: W8[k] })),
      thresholds: THRESHOLDS,
      note: 'Weights from the spec; grade thresholds are demo values (TBD-16).',
      provider: data.settings.ai.provider,
    })
  })

  // ------------------------------------------------------------- Recent runs

  router.register('GET', /^\/ai\/runs$/, (req) => {
    const data = db()
    const q = req.query
    let rows = data.ai.runs.slice().reverse()
    if (q.type) rows = rows.filter((r) => r.type === q.type)
    if (q.companyId) rows = rows.filter((r) => r.companyId === toInt(q.companyId, -1))
    const page = paginate(rows, q.page, q.size, 20)
    return ok({
      ...page,
      settings: {
        provider: data.settings.ai.provider,
        model: data.settings.ai.model,
        promptVersion: data.settings.ai.promptVersion,
        maxDailyRuns: data.settings.ai.maxDailyRuns,
        runsToday: data.ai.runs.filter((r) => r.at >= sod(Date.now())).length,
      },
    })
  })

  // ------------------------------------------------------------- Email generator

  function latestAnalysisOf(data: Db, companyId: number | null): MockAnalysis | undefined {
    return companyId ? analysesOf(data, companyId)[0] : undefined
  }

  function buildDraft(data: Db, c: MockCompany, x: MockContact | undefined, q: Record<string, unknown>): MockGenDraft {
    const type = one(q.emailType)
    if (!EMAIL_TYPES.includes(type as (typeof EMAIL_TYPES)[number])) throw fail(400, 'Select an email type')
    if (x && x.companyId !== c.id) throw fail(400, 'The contact does not belong to this company')
    const tone = TONES.includes(one(q.tone) as (typeof TONES)[number]) ? one(q.tone) : 'Professional'
    const background = one(q.background)
    if (background.length > 2000) throw fail(400, 'Customer background is limited to 2,000 characters')
    const product = one(q.product) || data.settings.productName || 'PCB / PCBA'
    const nm = c.companyName.replace('[DEMO] ', '')
    const trades = data.crm.trades
      .filter((t) => t.companyId === c.id && t.pcbRelevance === 'PCB_HS')
      .sort((a, b) => Date.parse(b.shipmentDate) - Date.parse(a.shipmentDate))
    const an = latestAnalysisOf(data, c.id)
    const evidence: { text: string; source: string; ref: string }[] = []
    if (c.products) evidence.push({ text: `Products on record: ${c.products}`, source: 'Company', ref: `/crm/companies/${c.id}?tab=overview` })
    if (c.website) evidence.push({ text: `Website: ${c.website}`, source: 'Company', ref: `/crm/companies/${c.id}?tab=overview` })
    if (trades[0])
      evidence.push({
        text: `Latest PCB shipment: ${trades[0].shipmentDate} · HS ${trades[0].hsCode}`,
        source: 'Trade records',
        ref: `/crm/trade-records?id=${trades[0].id}`,
      })
    if (x?.jobTitle) evidence.push({ text: `Recipient: ${x.fullName} · ${x.jobTitle}`, source: 'Contact', ref: `/crm/companies/${c.id}?tab=contacts` })
    if (background) evidence.push({ text: 'Customer background you entered', source: 'You', ref: '' })
    if (an?.result.outreachAngle) evidence.push({ text: `Suggested angle: ${an.result.outreachAngle}`, source: 'Analysis', ref: `/ai/company-analysis?company=${c.id}` })
    const first = x ? x.fullName.split(/\s+/)[0] : null
    const greet = x
      ? tone === 'Friendly'
        ? `Hi ${first ?? x.fullName},`
        : `Dear ${x.fullName},`
      : 'Dear Sir or Madam,'
    const hook = trades[0]
      ? `I noticed that ${nm} sources printed circuit boards internationally`
      : c.products
        ? `I saw that ${nm} works on ${c.products.split(/[;,]/)[0].trim()}`
        : `I came across ${nm} on ${c.website ?? 'the web'}`
    const CAP = '[Insert your verified capabilities — layer count, materials, finishes, certifications, lead times]'
    const T: Record<string, [string, string]> = {
      'First Outreach': [
        `PCB manufacturing partner for ${nm}`,
        `${hook}. We produce ${product} for international electronics brands.\n\n${CAP}\n\nWould it be useful to compare our offer with your current supplier? I can send a quotation for one of your running products.`,
      ],
      'Short Follow-up': [
        `Following up — ${nm}`,
        `${hook} earlier. Have you had a chance to review our ${product} offer?\n\n${CAP}\n\nHappy to answer any open questions.`,
      ],
      'Product / Process Introduction': [
        `${product} process overview — ${nm}`,
        `${hook}. A short overview of our process:\n\n[Insert your verified process steps — imaging, plating, test, inspection]\n\n${CAP}\n\nIf any of this matches your requirements, I can share the full process document.`,
      ],
      'Case Study / Advantages': [
        `How similar buyers source ${product} — case for ${nm}`,
        `${hook}. A recent case:\n\n[Insert one verified customer case — region, layer count, result]\n\n${CAP}\n\nI can send the full case study if it looks relevant.`,
      ],
      'Quotation Cover': [
        `Quotation — ${product} for ${nm}`,
        `${hook}. Attached is our quotation for ${product}.\n\n[Prices — insert the approved quotation lines]\n\n${CAP}\n\nThe quotation is valid for 30 days — happy to walk through the details.`,
      ],
      'Reply to Customer': [
        `Re: your inquiry — ${nm}`,
        `Thank you for your reply.\n\n[Answer the customer's question directly — no assumptions]\n\n${CAP}\n\nIf anything else is open, I am happy to help.`,
      ],
    }
    const [subj, bodyBase] = T[type]
    let body = bodyBase
    if (tone === 'Concise') {
      body = body
        .split('\n\n')
        .filter((p) => !/^\[Insert your verified process/.test(p.trim()))
        .slice(0, 3)
        .join('\n\n')
    }
    body = `${greet}\n\n${body}\n\n${tone === 'Friendly' ? 'Thanks,' : 'Best regards,'}\n{{sender_name}}`
    const warnings: string[] = []
    if (/\[Insert|\[Prices|\[Answer/.test(body)) warnings.push('The draft contains [placeholders] — replace them before approving.')
    if (!x) warnings.push('No contact selected — greeting is generic.')
    else if (x.emailStatus && x.emailStatus !== 'VALID')
      warnings.push(`Contact email is ${x.emailStatus} — pre-send checks may block sending.`)
    if (['DO_NOT_CONTACT', 'WON', 'LOST'].includes(c.leadStatus ?? ''))
      warnings.push(`Company is ${c.leadStatus} — marketing email is blocked or stopped.`)
    const zh = [
      `【中文说明】这是一封${ZH_TYPE[type] ?? type}（${tone} 语气），收件人：${x ? `${x.fullName}${x.jobTitle ? `（${x.jobTitle}）` : ''}` : '未选择联系人（通用称呼）'}。`,
      an?.result.outreachAngle ? `个性化切入来自最近的 AI 分析建议。` : '',
      evidence.length ? `个性化依据：${evidence.map((e) => e.source).join('、')}。` : '个性化依据不足，仅使用了公司名称。',
      warnings.length ? `注意：${warnings.join(' ')}` : '草稿无占位符或风险提示。',
    ]
      .filter(Boolean)
      .join('\n')
    const draftId = nextSeqId(data, 'GEN', 4)
    const runId = addRun(data, 'EMAIL_GENERATION', c.id, nm, ['company name', 'products', 'website', 'contact name & title', 'PCB trade records', 'your background text'], `${draftId} · ${type}`)
    const draft: MockGenDraft = {
      id: draftId,
      companyId: c.id,
      contactId: x?.id ?? null,
      emailType: type,
      tone,
      subject: subj,
      body,
      chineseExplanation: zh,
      personalizationEvidence: evidence,
      warnings,
      createdAt: Date.now(),
      runId,
    }
    data.ai.drafts.push(draft)
    if (data.ai.drafts.length > 200) data.ai.drafts.splice(0, data.ai.drafts.length - 200)
    return draft
  }

  router.register('POST', /^\/ai\/emails\/generate$/, (req) => {
    const data = db()
    guard(data)
    const q = payload(req)
    const c = getCompany(data, q.companyId)
    const x = contactOf(data, q.contactId)
    const d = buildDraft(data, c, x, q)
    bump()
    return ok({ ...d })
  })

  router.register('GET', /^\/ai\/emails\/drafts$/, (req) => {
    const data = db()
    const q = req.query
    let rows = data.ai.drafts.slice().reverse()
    if (q.companyId) rows = rows.filter((d) => d.companyId === toInt(q.companyId, -1))
    return ok({ records: rows.slice(0, 20), total: rows.length })
  })

  // ------------------------------------------------------------- Reply analysis (wrap email engine)

  router.register('POST', /^\/ai\/emails\/analyze$/, (req) => {
    const data = db()
    guard(data)
    const q = payload(req)
    const e = q.emailId
      ? data.emails.find((x): x is Extract<Db['emails'][number], { direction: 'INBOUND' }> => x.direction === 'INBOUND' && x.id === toInt(q.emailId, -1))
      : null
    const tx = e ? (e.body ?? e.subject ?? '') : String(q.text ?? '')
    if (!one(tx)) throw fail(400, 'No email text to analyze')
    const res = analyzeText(tx)
    const runId = addRun(
      data,
      'REPLY_ANALYSIS',
      e?.companyId ?? null,
      e ? (data.companies.find((c) => c.id === e.companyId)?.companyName ?? e.from ?? null) : null,
      ['the selected email subject and body only'],
      res.intent,
    )
    if (e) {
      e.analysis = { ...res, createdAt: Date.now(), emailId: e.id }
      bump()
    } else {
      bump()
    }
    return ok({ ...res, createdAt: Date.now(), emailId: e ? e.id : null, run: runId })
  })

  // The inbox preview route used by the reply tool (re-export of the email view for type safety).
  void inView
  void visible
}
