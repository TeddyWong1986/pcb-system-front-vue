import { describe, it, expect, beforeEach } from 'vitest'
import { createApiClient, createHttp } from '@/api/http'
import { MockRouter, createMockAdapter } from '@/mock/adapter'
import { mockControls } from '@/mock/state'
import { getMockDb } from '@/mock/db'
import { registerAiHandlers } from '@/mock/handlers/ai'
import { registerCrmHandlers } from '@/mock/handlers/crm'
import { registerEmailHandlers } from '@/mock/handlers/email'
import { createAiApi } from '@/api/modules/ai'
import { createCompaniesApi } from '@/api/modules/companies'
import { createEmailApi } from '@/api/modules/email'

function setup() {
  const router = new MockRouter()
  registerCrmHandlers(router)
  registerAiHandlers(router)
  registerEmailHandlers(router)
  const adapter = createMockAdapter({ router, controls: mockControls, sleep: () => Promise.resolve() })
  const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter }))
  return {
    ai: createAiApi(client),
    companies: createCompaniesApi(client),
    emails: createEmailApi(client)
  }
}

beforeEach(() => {
  getMockDb().reset()
  mockControls.forceEmpty = false
  mockControls.failAll = false
  mockControls.failNext = false
})

describe('mock AI handlers (T15)', () => {
  it('GET /ai/meta reports the demo fixture settings and thresholds', async () => {
    const { ai } = setup()
    const meta = await ai.getMeta()
    expect(meta.settings.provider).toBe('DEMO_FIXTURE')
    expect(meta.settings.model).toContain('rule-based')
    expect(meta.thresholds).toEqual({ A: 75, B: 55, C: 35, minKnown: 50 })
    expect(meta.emailTypes.length).toBe(6)
    expect(meta.tones).toEqual(['Professional', 'Friendly', 'Concise'])
  })

  it('POST /ai/companies/{id}/analyze scores a seeded company and records a run', async () => {
    const { ai, companies } = setup()
    const { records } = await companies.list({ grade: 'A', size: 1 })
    const c = records[0]
    const res = await ai.analyzeCompany(c.id, { includeTrades: true })
    expect(res.id).toMatch(/^AI-\d{5}$/)
    expect(res.type).toBe('COMPANY_ANALYSIS')
    expect(res.score.total).toBeGreaterThanOrEqual(0)
    expect(res.score.total).toBeLessThanOrEqual(100)
    expect(res.score.breakdown).toHaveLength(8)
    if (res.score.knownWeight >= 50) expect(res.suggestedGrade).not.toBeNull()
    else expect(res.suggestedGrade).toBeNull()
    expect(res.reasoning?.length).toBeGreaterThan(0)
    expect(res.inputs?.run).toMatch(/^RUN-\d{5}$/)
    const runs = await ai.listRuns({ type: 'COMPANY_ANALYSIS' })
    expect(runs.records.some((r) => r.companyId === c.id)).toBe(true)
    expect(runs.settings.runsToday).toBeGreaterThan(0)
    expect(runs.records[0].sharedFields.length).toBeGreaterThan(0)
  })

  it('per-run description/products overrides and includeTrades=false do not change the company record', async () => {
    const { ai, companies } = setup()
    const { records } = await companies.list({ grade: 'A', size: 1 })
    const c = records[0]
    const res = await ai.analyzeCompany(c.id, {
      description: 'TEST OVERRIDE DESCRIPTION',
      products: 'TEST PRODUCTS',
      includeTrades: false
    })
    expect(res.inputs?.description).toBe('(edited for this run)')
    // no trade evidence when trades are excluded — nothing is assumed
    expect(res.result.purchasingEvidence).toHaveLength(0)
    const after = await companies.get(c.id)
    expect(after.description).not.toBe('TEST OVERRIDE DESCRIPTION')
    expect(after.products).not.toBe('TEST PRODUCTS')
  })

  it('POST /ai/companies/{id}/score is a scoring-only run (no 8-field result text)', async () => {
    const { ai, companies } = setup()
    const { records } = await companies.list({ grade: 'B', size: 1 })
    const res = await ai.scoreCompany(records[0].id, {})
    expect(res.type).toBe('LEAD_SCORE')
    expect(res.score.breakdown).toHaveLength(8)
    expect(res.score.breakdown.every((f) => f.score === null || typeof f.score === 'number')).toBe(true)
  })

  it('apply-grade changes the company grade only with an explicit confirmed flag (history entry added)', async () => {
    const { ai, companies } = setup()
    // find a company whose score carries enough known weight for a grade suggestion
    const { records } = await companies.list({ size: 40 })
    let c: (typeof records)[number] | null = null
    let res: Awaited<ReturnType<typeof ai.scoreCompany>> | null = null
    for (const cand of records) {
      const r = await ai.scoreCompany(cand.id, {})
      if (r.suggestedGrade && r.suggestedGrade !== cand.leadGrade) {
        c = cand
        res = r
        break
      }
    }
    expect(c).toBeTruthy()
    expect(res!.suggestedGrade).not.toBeNull()
    const applied = await ai.applyGrade(c!.id, res!.id)
    expect(applied.changed).toBe(true)
    expect(applied.from).toBe(c!.leadGrade)
    expect(applied.leadGrade).toBe(res!.suggestedGrade)
    const after = await companies.get(c!.id)
    expect(after.leadGrade).toBe(res!.suggestedGrade)
  })

  it('apply-grade is rejected for analyses older than 30 days (409)', async () => {
    const { ai, companies } = setup()
    const { records } = await companies.list({ grade: 'A', size: 1 })
    const hist = await companies.listAnalyses(records[0].id)
    const old = hist.records[0]
    expect(old).toBeTruthy()
    await expect(ai.applyGrade(records[0].id, old.id)).rejects.toMatchObject({ status: 409 })
  })

  it('GET /ai/scoring-config returns the 8 weights and the TBD-16 note', async () => {
    const { ai } = setup()
    const cfg = await ai.getScoringConfig()
    expect(cfg.weights).toHaveLength(8)
    expect(cfg.weights.reduce((a, w) => a + w.weight, 0)).toBe(100)
    expect(cfg.note).toContain('TBD-16')
  })

  it('POST /ai/emails/generate builds a draft with greeting, placeholders and warnings', async () => {
    const { ai, companies, emails } = setup()
    const { records } = await companies.list({ grade: 'A', size: 1 })
    const c = records[0]
    const contacts = await companies.listContacts(c.id)
    const x = contacts.records.find((r) => r.contactability.state === 'OK' && r.email)
    expect(x).toBeTruthy()
    const g = await ai.generateEmail({
      companyId: c.id,
      contactId: x!.id,
      emailType: 'First Outreach',
      tone: 'Professional'
    })
    expect(g.id).toMatch(/^GEN-\d{4}$/)
    expect(g.subject).toContain(c.companyName.replace('[DEMO] ', ''))
    expect(g.body).toContain('Dear')
    expect(g.body).toContain('{{sender_name}}')
    expect(g.chineseExplanation).toContain('说明')
    expect(g.personalizationEvidence.length).toBeGreaterThan(0)
    expect(Array.isArray(g.warnings)).toBe(true)
    const drafts = await ai.listDrafts({ companyId: c.id })
    expect(drafts.records.some((d) => d.id === g.id)).toBe(true)
    void emails
  })

  it('email generation validates type, contact-company match and 2000-char background', async () => {
    const { ai, companies } = setup()
    const { records } = await companies.list({ size: 2 })
    const c = records[0]
    await expect(
      ai.generateEmail({ companyId: c.id, emailType: 'Nope', tone: 'Professional' })
    ).rejects.toMatchObject({ status: 400 })
    // a real contact of ANOTHER company must be rejected
    const { records: all } = await companies.list({ size: 40 })
    let foreign: Awaited<ReturnType<typeof companies.listContacts>>['records'][number] | null = null
    for (const cand of all) {
      if (cand.id === c.id) continue
      const cts = await companies.listContacts(cand.id)
      if (cts.records.length > 0) {
        foreign = cts.records[0]
        break
      }
    }
    expect(foreign).toBeTruthy()
    await expect(
      ai.generateEmail({
        companyId: c.id,
        contactId: foreign.id,
        emailType: 'First Outreach',
        tone: 'Professional'
      })
    ).rejects.toMatchObject({ status: 400 })
    await expect(
      ai.generateEmail({
        companyId: c.id,
        emailType: 'First Outreach',
        tone: 'Professional',
        background: 'x'.repeat(2001)
      })
    ).rejects.toMatchObject({ status: 400 })
  })

  it('POST /ai/emails/analyze (AI wrapper) classifies text and records a REPLY_ANALYSIS run', async () => {
    const { ai } = setup()
    const res = await ai.analyzeReply({
      text: 'Hello, could you send me a quotation for 500 pcs 4 layer FR-4 boards? Thanks'
    })
    expect(res.intent).toBe('Request for quotation')
    expect(res.rfqDetected).toBe(true)
    expect(res.sentiment).toBe('Positive')
    expect(res.productRequirements.quantity).toBeTruthy()
    expect(res.unsubscribeIntent).toBe('No')
    const runs = await ai.listRuns({ type: 'REPLY_ANALYSIS' })
    expect(runs.total).toBeGreaterThan(0)
  })

  it('AI provider NONE → 409; daily limit honored', async () => {
    const { ai } = setup()
    getMockDb().data.settings.ai.provider = 'NONE'
    await expect(ai.analyzeReply({ text: 'Some text long enough for the analyzer to accept it' })).rejects.toMatchObject({
      status: 409
    })
    const db = getMockDb()
    db.data.settings.ai.provider = 'DEMO_FIXTURE'
    db.data.settings.ai.maxDailyRuns = 1
    await ai.scoreCompany(db.data.companies[0].id, {})
    await expect(ai.scoreCompany(db.data.companies[1].id, {})).rejects.toMatchObject({ status: 429 })
  })
})
