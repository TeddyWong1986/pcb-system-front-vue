/**
 * T18: settings, backup and export handlers (prototype mock-settings.js).
 *
 * Locked rules:
 * - Secrets are write-only: only a masked hint (`••••1234`) is stored and returned (SECURITY.md).
 * - Human approval of every email cannot be switched off — the API answers 422 (PRD §11, EMAIL-FLOW §3).
 * - Backups are simulated; no database exists in the demo (TBD-19).
 */
import type { MockBackup, MockData } from '../types'
import type { MockRouter } from '../adapter'
import { getMockDb } from '../db'
import { clean, fail, ok, pad, toInt } from '../util'

type Db = () => MockData

const PROVIDERS = ['NONE', 'DEMO_FIXTURE', 'OPENAI_COMPATIBLE', 'AZURE_OPENAI', 'OTHER']

/** Prototype `PRIVATE(h)` — SSRF guard for the AI base URL (SECURITY.md). */
const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1)/i
const PRIVATE_SUFFIX = /\.(local|internal|lan)$/i
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

/** Numeric query value, NaN when missing (prototype `+q.x`). */
function num(value: unknown): number {
  if (typeof value === 'number') return value
  if (typeof value === 'string' && value.trim() !== '') return Number(value)
  return Number.NaN
}

/** Prototype `view()` — one object for all five settings pages. */
function view(data: MockData) {
  const st = data.settings
  const ai = st.ai
  return {
    version: st.settingsVersion,
    general: { productName: st.productName },
    followup: {
      defaultIntervalDays: st.followupIntervalDays,
      defaultDailyLimit: st.defaultDailyLimit,
      workingHours: { ...st.workingHours },
      autoCreateTasks: st.autoCreateTasks !== false,
      requireApprovalTemplates: true,
      requireApprovalAI: true,
      approvalLocked:
        'Human approval of every email (template or AI) is required by PRD §11 / EMAIL-FLOW §3 and cannot be switched off. Batch-approval granularity: TBD-09.',
    },
    ai: {
      provider: ai.provider,
      baseUrl: ai.baseUrl,
      apiKeyHint: ai.apiKeyHint,
      model: ai.model,
      temperature: ai.temperature,
      maxTokens: ai.maxTokens,
      maxDailyRuns: ai.maxDailyRuns,
      dataSharing: ai.dataSharing,
      promptVersion: ai.promptVersion,
      lastTest: ai.lastTest ?? null,
    },
    history: st.settingsHistory.slice(-15).reverse(),
  }
}

/** Prototype `audit()` — every save appends one versioned entry (max 100). */
function audit(data: MockData, area: string, detail: string): void {
  const st = data.settings
  st.settingsVersion++
  st.settingsHistory.push({ at: Date.now(), area, detail, by: 'Owner', version: st.settingsVersion })
  if (st.settingsHistory.length > 100) st.settingsHistory.shift()
}

function payload(req: { body: unknown }): Record<string, unknown> {
  const b = req.body
  return b !== null && typeof b === 'object' ? (b as Record<string, unknown>) : {}
}

/** Prototype `GET /exports/*` row builders. */
function exportRows(data: MockData, dataset: string): Record<string, string | number | boolean | null>[] {
  const iso = (at: number): string => new Date(at).toISOString()
  switch (dataset) {
    case 'companies':
      return data.companies.map((c) => ({
        id: c.id,
        companyName: c.companyName,
        country: c.countryCode,
        website: c.website,
        leadGrade: c.leadGrade,
        leadStatus: c.leadStatus,
        source: c.source,
        createdAt: c.createdAt,
      }))
    case 'contacts':
      return data.crm.contacts
        .filter((x) => !x.archived)
        .map((x) => ({
          id: x.id,
          companyId: x.companyId,
          fullName: x.fullName,
          jobTitle: x.jobTitle,
          email: x.email,
          emailStatus: x.emailStatus,
        }))
    case 'emails':
      return data.emails.map((e) => ({
        id: e.id,
        companyId: e.companyId,
        direction: e.direction,
        kind: 'kind' in e ? (e.kind ?? '') : '',
        subject: e.subject ?? '',
        from: 'from' in e ? (e.from ?? '') : '',
        to: e.to ?? '',
        smtpStatus: 'smtpStatus' in e ? e.smtpStatus : '',
        at: iso(e.at),
      }))
    case 'followups':
      return data.tasks.map((t) => ({
        id: t.id,
        companyId: t.companyId,
        type: t.type,
        state: t.state ?? '',
        dueAt: iso(t.dueAt),
        stopReason: t.stopReason ?? '',
      }))
    case 'opportunities':
      return data.sales.opps.map((o) => ({
        id: o.id,
        companyId: o.companyId,
        name: o.name,
        stage: o.stage,
        value: o.value,
        currency: o.currency,
      }))
    case 'suppressions':
      return data.email.suppressions
        .filter((s) => s.active !== false)
        .map((s) => ({ id: s.id, type: s.type, value: s.value, reason: s.reason, addedAt: iso(s.addedAt) }))
    default:
      return []
  }
}

export function registerSettingsHandlers(router: MockRouter): void {
  const db: Db = () => getMockDb().data
  const bump = (): void => getMockDb().bump()

  router.register('GET', /^\/settings$/, () => ok(view(db())))

  router.register('PUT', /^\/settings\/general$/, (req) => {
    const data = db()
    const st = data.settings
    const productName = clean(payload(req).productName)
    if (!productName) throw fail(400, 'Product name is required ({{product_name}})')
    if (productName.length > 80) throw fail(400, 'Product name is limited to 80 characters')
    if (productName !== st.productName) {
      audit(data, 'General', `productName: ${st.productName} → ${productName}`)
      st.productName = productName
      bump()
    }
    return ok(view(data))
  })

  router.register('PUT', /^\/settings\/followup$/, (req) => {
    const data = db()
    const st = data.settings
    const q = payload(req)
    if (q.version != null && num(q.version) !== st.settingsVersion) {
      throw fail(409, `Settings were changed (now v${st.settingsVersion}) — reload and try again`)
    }
    // PRD §11 / EMAIL-FLOW §3: the approval switches are locked on.
    if (q.requireApprovalTemplates === false || q.requireApprovalAI === false) {
      throw fail(422, 'Human approval cannot be switched off (PRD §11 / EMAIL-FLOW §3)')
    }
    const interval = num(q.defaultIntervalDays)
    if (!Number.isInteger(interval) || interval < 1 || interval > 90) {
      throw fail(400, 'Default interval must be 1–90 days')
    }
    const limit = num(q.defaultDailyLimit)
    if (!Number.isInteger(limit) || limit < 1 || limit > 2000) {
      throw fail(400, 'Daily email limit must be 1–2000 (TBD-21)')
    }
    const wh = (q.workingHours ?? {}) as Record<string, unknown>
    const start = clean(wh.start)
    const end = clean(wh.end)
    if (!TIME_PATTERN.test(start) || !TIME_PATTERN.test(end)) throw fail(400, 'Working hours must be HH:MM')
    if (start >= end) throw fail(400, 'Working hours end must be after start')
    const days = (Array.isArray(wh.days) ? wh.days : [])
      .map((d) => num(d))
      .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    if (!days.length) throw fail(400, 'Select at least one working day')
    const timezone = clean(wh.timezone) || 'UTC'
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: timezone })
    } catch {
      throw fail(400, `Unknown time zone ${timezone}`)
    }

    const changed: string[] = []
    const set = <K extends 'followupIntervalDays' | 'defaultDailyLimit' | 'workingHours' | 'autoCreateTasks'>(
      key: K,
      value: MockData['settings'][K],
      label: string,
    ): void => {
      if (JSON.stringify(st[key]) !== JSON.stringify(value)) {
        changed.push(label)
        st[key] = value
      }
    }
    set('followupIntervalDays', interval, 'default interval')
    set('defaultDailyLimit', limit, 'daily limit for new accounts')
    set(
      'workingHours',
      { start, end, days: [...new Set(days)].sort((a, b) => a - b), timezone },
      'working hours',
    )
    set('autoCreateTasks', q.autoCreateTasks !== false, 'auto-create next tasks')
    if (changed.length) {
      audit(data, 'Follow-up', changed.join(', '))
      bump()
    }
    return ok({ ...view(data), changed })
  })

  router.register('PUT', /^\/settings\/ai$/, (req) => {
    const data = db()
    const ai = data.settings.ai
    const q = payload(req)
    const provider = clean(q.provider)
    if (!PROVIDERS.includes(provider)) throw fail(400, 'Select a provider')

    const next: {
      provider: string
      baseUrl: string | null
      model: string
      temperature: number
      maxTokens: number
      maxDailyRuns: number
    } = { provider, baseUrl: null, model: '', temperature: 0, maxTokens: 0, maxDailyRuns: 0 }

    if (provider !== 'NONE' && provider !== 'DEMO_FIXTURE') {
      const raw = clean(q.baseUrl)
      let url: URL
      try {
        url = new URL(raw)
      } catch {
        throw fail(400, 'API Base URL must be a valid https URL')
      }
      if (url.protocol !== 'https:') throw fail(400, 'API Base URL must use https')
      if (PRIVATE_HOST.test(url.hostname) || PRIVATE_SUFFIX.test(url.hostname) || IPV4.test(url.hostname)) {
        throw fail(400, 'Private hosts and IP addresses are not accepted (SSRF protection)')
      }
      next.baseUrl = url.origin + url.pathname.replace(/\/+$/, '')
      if (!clean(q.apiKey) && !ai.apiKeyHint) throw fail(400, 'API key is required')
      const model = clean(q.model)
      if (!model) throw fail(400, 'Model is required')
      next.model = model
    } else {
      next.baseUrl = null
      next.model = provider === 'DEMO_FIXTURE' ? 'demo-fixture (rule-based)' : '—'
    }

    const temperature = Number(q.temperature)
    if (!Number.isFinite(temperature) || temperature < 0 || temperature > 1) {
      throw fail(400, 'Temperature must be between 0 and 1')
    }
    next.temperature = Math.round(temperature * 100) / 100
    const maxTokens = num(q.maxTokens)
    if (!Number.isInteger(maxTokens) || maxTokens < 128 || maxTokens > 8192) {
      throw fail(400, 'Max tokens must be 128–8192')
    }
    next.maxTokens = maxTokens
    const maxDailyRuns = num(q.maxDailyRuns)
    if (!Number.isInteger(maxDailyRuns) || maxDailyRuns < 1 || maxDailyRuns > 5000) {
      throw fail(400, 'Daily run limit must be 1–5000')
    }
    next.maxDailyRuns = maxDailyRuns

    const changed = (Object.keys(next) as (keyof typeof next)[]).filter(
      (k) => String(ai[k]) !== String(next[k]),
    ) as string[]
    const apiKey = clean(q.apiKey)
    if (apiKey) {
      if (apiKey.length < 12) throw fail(400, 'API key looks too short')
      ai.apiKeyHint = `••••${apiKey.slice(-4)}`
      changed.push('apiKey (replaced)')
    }
    Object.assign(ai, next)
    if (changed.length) {
      ai.lastTest = null
      audit(data, 'AI', changed.join(', '))
      bump()
    }
    return ok({ ...view(data), changed })
  })

  router.register('POST', /^\/settings\/ai\/test$/, () => {
    const data = db()
    const ai = data.settings.ai
    let result: { status: string; message: string }
    if (ai.provider === 'NONE') {
      result = { status: 'NOT_CONFIGURED', message: 'AI is switched off' }
    } else if (ai.provider === 'DEMO_FIXTURE') {
      result = { status: 'CONNECTED', message: 'Demo fixture answers locally — no external call' }
    } else {
      result = {
        status: 'CONFIGURED',
        message: `Configuration saved for ${ai.baseUrl}. The prototype never calls external APIs, so the connection is not verified (TBD-23).`,
      }
    }
    ai.lastTest = { at: Date.now(), ...result }
    bump()
    return ok(ai.lastTest)
  })

  // ---------------------------------------------------------------- backups

  router.register('GET', /^\/backups$/, () => {
    const data = db()
    const records = data.backups.slice().reverse()
    const last = records.find((b) => b.status === 'COMPLETED')
    return ok({
      records,
      lastSuccessful: last ? last.finishedAt : null,
      schedule: 'Daily at 02:00 (demo — schedule and retention TBD-19)',
      retentionDays: 30,
      target: 'Encrypted object storage (TBD-19)',
      simulated: true,
    })
  })

  router.register('POST', /^\/backups$/, (req) => {
    const data = db()
    if (data.backups.some((b) => b.status === 'RUNNING')) throw fail(409, 'A backup is already running')
    const record: MockBackup = {
      id: `BK-${pad(++data.seq.BK, 4)}`,
      type: 'MANUAL',
      startedAt: Date.now(),
      finishedAt: null,
      status: 'RUNNING',
      sizeMb: null,
      error: null,
      checksum: null,
      retentionDays: 30,
      by: 'Owner',
      note: clean(payload(req).note) || 'Manual backup (simulated — no database in the prototype)',
    }
    data.backups.push(record)
    // Simulated run: completes after 2.2 s with a demo size and checksum.
    setTimeout(() => {
      record.status = 'COMPLETED'
      record.finishedAt = Date.now()
      record.sizeMb =
        Math.round(((JSON.stringify(data.companies).length + JSON.stringify(data.emails).length) / 1_048_576) * 1000) /
          1000 +
        40
      record.checksum = `sha256:demo${Date.now().toString(16)}`
      bump()
    }, 2200)
    bump()
    return ok({ ...record })
  })

  // ---------------------------------------------------------------- exports

  router.register(
    'GET',
    /^\/exports\/(companies|contacts|emails|followups|opportunities|suppressions)$/,
    (req) => {
      const dataset = req.params[0]
      const records = exportRows(db(), dataset)
      return ok({
        dataset,
        records,
        total: records.length,
        note: 'Demo data only. Credentials and secrets are never exported.',
      })
    },
  )
}
