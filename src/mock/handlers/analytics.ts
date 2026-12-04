/**
 * T17 Analytics handlers (port of prototype mock-sales.js `/analytics/*`). DEV mock mode only.
 *
 * Business rules carried over:
 * - Primary-source attribution only: a company belongs to exactly one source, so the source
 *   rows always add up to the cohort size (multi-source attribution TBD-17).
 * - "Stage reached" is the highest of lead status, real email events (SMTP-accepted outbound =
 *   contacted, real customer reply = replied) and opportunity stage (TBD-18).
 * - No fabricated rates: a 0 / unknown denominator yields null ("—"), never 0%.
 * - SMTP "accepted" is not delivery; delivered / opened / clicked stay null (EMAIL-FLOW §7,
 *   TBD-13/14). Reply rate = real customer replies ÷ accepted in the period (TBD-17).
 */
import type { MockRouter } from '../adapter'
import type {
  AnalyticsAccountRow,
  AnalyticsConversion,
  AnalyticsEmailPerformance,
  AnalyticsFunnelStage,
  AnalyticsSourcePerformance,
  AnalyticsTemplateRow,
  AnalyticsTrendBucket
} from '@/types'
import type { LeadGrade, LeadStatus, SourceType } from '@/types'
import type { MockCompany, MockData, MockEmail, MockInboundEmail, MockOutboundEmail } from '../types'
import { getMockDb } from '../db'
import { DAY, fail, ok, sod } from '../util'
import { visible } from '../state'
import { SOURCE_LABEL } from '../seed/core'

/** Every source a company can come from, in prototype order. */
const SRC: SourceType[] = ['GOOGLE', 'CUSTOMS', 'LINKEDIN', 'WEBSITE', 'B2B', 'EXHIBITION', 'CSV_IMPORT', 'MANUAL']
/** Sources that always get a row even with no lead in the period (prototype behaviour). */
const ALWAYS_SHOWN: SourceType[] = ['GOOGLE', 'CUSTOMS', 'LINKEDIN', 'WEBSITE', 'B2B', 'EXHIBITION']

/** Stage index reached by a lead status (prototype `REACH`); unknown status = -1. */
const REACH: Record<string, number> = {
  NEW: 0,
  VERIFIED: 0,
  CONTACTED: 1,
  REPLIED: 2,
  QUALIFIED: 3,
  INTERESTED: 4,
  QUOTATION: 5,
  SAMPLE: 6,
  NEGOTIATION: 6,
  WON: 7
}

const FUNNEL = ['Leads', 'Contacted', 'Replied', 'Qualified', 'RFQ', 'Quotation', 'Sample / Negotiation', 'Won']

/** Opportunity stage → funnel index (prototype mapping). */
const OPP_STAGE: Record<string, number> = {
  RFQ_RECEIVED: 4,
  QUOTATION_SENT: 5,
  SAMPLE_REQUESTED: 6,
  SAMPLE_SENT: 6,
  NEGOTIATION: 6,
  WON: 7
}

const OFF_FUNNEL: LeadStatus[] = ['LOST', 'NURTURE', 'DO_NOT_CONTACT']

const isOutbound = (e: MockEmail): e is MockOutboundEmail => e.direction === 'OUTBOUND'
const isInbound = (e: MockEmail): e is MockInboundEmail => e.direction === 'INBOUND'
/** Real customer reply: INBOUND without a kind (legacy) or kind = REPLY. */
const isReply = (e: MockInboundEmail): boolean => !e.kind || e.kind === 'REPLY'

const round1 = (v: number): number => Math.round(v * 1000) / 10

/** Prototype `scope(q)`: period + country / source / grade filter, plus the period membership test. */
function scope(db: MockData, q: Record<string, unknown>) {
  const now = Date.now()
  const fromStr = typeof q.from === 'string' ? q.from : ''
  const toStr = typeof q.to === 'string' ? q.to : ''
  let from: number | null = null
  let to: number | null = null

  if (fromStr || toStr) {
    from = fromStr ? new Date(`${fromStr}T00:00:00`).getTime() : null
    to = toStr ? new Date(`${toStr}T00:00:00`).getTime() + DAY : null
    if (from !== null && to !== null && from >= to) throw fail(400, 'Start date must be before end date')
  } else if (q.days !== undefined && q.days !== '' && q.days !== 'all') {
    const d = Number(q.days)
    if (!Number.isInteger(d) || d < 1 || d > 3650) throw fail(400, 'days must be 1–3650')
    from = sod(now) - (d - 1) * DAY
  }

  const inR = (t: number | null | undefined): boolean => t != null && (from === null || t >= from) && (to === null || t < to)

  const country = typeof q.country === 'string' ? q.country : ''
  const source = typeof q.source === 'string' ? q.source : ''
  const grade = typeof q.grade === 'string' ? q.grade : ''

  let cs = visible(db.companies).filter((c) => inR(Date.parse(c.createdAt)))
  if (country) cs = cs.filter((c) => c.countryCode === country)
  if (source) cs = cs.filter((c) => c.source === source)
  if (grade) cs = cs.filter((c) => (grade === 'UNKNOWN' ? !c.leadGrade : c.leadGrade === grade))

  return { cs, from, to, inR }
}

/** Source performance rows: one row per source, one company counted once (TBD-17). */
export function sourcePerformanceRows(
  companies: readonly MockCompany[],
  emails: readonly MockEmail[],
  opps: readonly MockData['sales']['opps'][number][],
  capabilityOf: (source: SourceType) => AnalyticsSourcePerformance['rows'][number]['capability']
): AnalyticsSourcePerformance['rows'] {
  const replied = (id: number): boolean => emails.some((e) => e.companyId === id && isInbound(e) && isReply(e))
  const contacted = (id: number): boolean =>
    emails.some((e) => e.companyId === id && isOutbound(e) && e.smtpStatus === 'ACCEPTED')

  return SRC.filter((s) => companies.some((c) => c.source === s) || ALWAYS_SHOWN.includes(s)).map((s) => {
    const g = companies.filter((c) => c.source === s)
    const ids = new Set(g.map((c) => c.id))
    const mine = opps.filter((o) => ids.has(o.companyId))
    const won = g.filter((c) => c.leadStatus === 'WON' || mine.some((o) => o.companyId === c.id && o.stage === 'WON')).length
    return {
      source: s,
      label: SOURCE_LABEL[s] ?? s,
      capability: capabilityOf(s),
      leads: g.length,
      qualified: g.filter((c) => (REACH[c.leadStatus] ?? -1) >= 3).length,
      contacted: g.filter((c) => contacted(c.id)).length,
      replied: g.filter((c) => replied(c.id)).length,
      opportunities: mine.length,
      won,
      conversionRate: g.length ? round1(won / g.length) : null
    }
  })
}

/** Funnel stage counts with step / overall conversion (null when the denominator is 0). */
export function buildStages(reached: readonly number[]): AnalyticsFunnelStage[] {
  const stages: AnalyticsFunnelStage[] = FUNNEL.map((label, i) => ({
    label,
    count: reached.filter((r) => r >= i).length,
    fromPrev: null,
    fromTop: null
  }))
  stages.forEach((s, i) => {
    if (i === 0) return
    const prev = stages[i - 1].count
    s.fromPrev = prev ? round1(s.count / prev) : null
    s.fromTop = stages[0].count ? round1(s.count / stages[0].count) : null
  })
  return stages
}

/** Stage reached by a company: highest of lead status, real email events, opportunity stage. */
export function stageReached(
  c: MockCompany,
  companyOpps: readonly { stage: string }[],
  contacted: boolean,
  replied: boolean
): number {
  let r: number | null = REACH[c.leadStatus] ?? null
  const so = Math.max(-1, ...companyOpps.map((o) => OPP_STAGE[o.stage] ?? -1))
  if (contacted) r = Math.max(r ?? 0, 1)
  if (replied) r = Math.max(r ?? 0, 2)
  return Math.max(r ?? 0, so)
}

/** Period buckets for the email trend; step widens with the span (day → week → month). */
function trendOf(
  out: readonly MockOutboundEmail[],
  replies: readonly MockInboundEmail[],
  from: number | null,
  to: number | null
): { trend: AnalyticsTrendBucket[]; step: 'day' | 'week' | 'month' } {
  const now = Date.now()
  const firstAt = out.length ? Math.min(...out.map((e) => e.at)) : now
  const startMs = sod(from ?? Math.min(firstAt, now))
  const endMs = to ?? now + 1
  const span = endMs - startMs
  const stepMs = span > 120 * DAY ? 30 * DAY : span > 35 * DAY ? 7 * DAY : DAY

  const trend: AnalyticsTrendBucket[] = []
  for (let t = startMs; t < endMs; t += stepMs) {
    const e2 = t + stepMs
    const inB = (at: number): boolean => at >= t && at < e2
    trend.push({
      from: t,
      label: new Date(t).toISOString().slice(5, 10),
      sent: out.filter((e) => inB(e.at)).length,
      accepted: out.filter((e) => e.smtpStatus === 'ACCEPTED' && inB(e.at)).length,
      replies: replies.filter((e) => inB(e.at)).length
    })
    if (trend.length > 400) break
  }
  return { trend, step: stepMs === DAY ? 'day' : stepMs === 7 * DAY ? 'week' : 'month' }
}

/**
 * DECISION (T17): OUTBOUND emails carry no accountId in the mock (only jobs and inbound emails do),
 * so filtering outbound by account would always give 0. Prototype `e.accountId` is therefore read
 * with a fallback to the default sending account (1001), which is what seeds every outbound email.
 */
const outboundAccount = (e: MockOutboundEmail, fallback: number): number =>
  (e as MockOutboundEmail & { accountId?: number | null }).accountId ?? fallback

export function registerAnalyticsHandlers(router: MockRouter): void {
  const db = getMockDb()

  const capabilityOf = (source: SourceType): AnalyticsSourcePerformance['rows'][number]['capability'] =>
    db.data.leadgen.sources.find((s) => s.id === source)?.capability ?? null

  // --- /analytics/source-performance ---
  router.register('GET', '/analytics/source-performance', (req) => {
    const { cs } = scope(db.data, req.query)
    const rows = sourcePerformanceRows(cs, visible(db.data.emails), db.data.sales.opps, capabilityOf)
    const res: AnalyticsSourcePerformance = {
      rows,
      // One company counts for one source, so this equals the sum of rows[].leads (TBD-17).
      total: cs.length,
      attribution: 'Primary source only — one company counts for one source (multi-source attribution TBD-17)',
      demo: 'All numbers come from [DEMO] fixtures'
    }
    return ok(res)
  })

  // --- /analytics/email-performance ---
  router.register('GET', '/analytics/email-performance', (req) => {
    const { from, to, inR } = scope(db.data, req.query)
    const acc = req.query.accountId ? Number(req.query.accountId) : null
    const fallbackAccount = db.data.email.accounts[0]?.id ?? 1001
    const emails = visible(db.data.emails)
    const jobs = visible(db.data.email.jobs)

    const periodJobs = jobs.filter(
      (j) => (!acc || j.accountId === acc) && ['ACCEPTED', 'FAILED', 'UNKNOWN'].includes(j.status) && inR(j.finishedAt)
    )
    const out = emails.filter(
      (e): e is MockOutboundEmail => isOutbound(e) && (!acc || outboundAccount(e, fallbackAccount) === acc) && inR(e.at)
    )
    const accepted = out.filter((e) => e.smtpStatus === 'ACCEPTED')
    const failed = out.filter((e) => e.smtpStatus === 'FAILED')
    const unknown = periodJobs.filter((j) => j.status === 'UNKNOWN').length

    const inb = emails.filter(
      (e): e is MockInboundEmail => isInbound(e) && (!acc || !e.accountId || e.accountId === acc) && inR(e.at)
    )
    const replies = inb.filter(isReply)
    const bounced = out.filter((e) => e.bounced).length
    const auto = inb.filter((e) => e.kind === 'AUTO_REPLY').length
    const unsub = db.data.email.suppressions.filter((s) => s.reason === 'UNSUBSCRIBED' && inR(s.addedAt)).length

    const { trend, step } = trendOf(out, replies, from, to)

    const byTemplate: AnalyticsTemplateRow[] = db.data.email.templates
      .map((t) => {
        const js = jobs.filter((j) => j.templateId === t.id && inR(j.finishedAt) && (!acc || j.accountId === acc))
        const a = js.filter((j) => j.status === 'ACCEPTED')
        const rp = a.filter((j) =>
          emails.some(
            (e) => isInbound(e) && isReply(e) && e.companyId === j.companyId && e.at > (j.finishedAt ?? 0)
          )
        ).length
        return { id: t.id, name: t.name, sent: js.length, accepted: a.length, replies: rp, replyRate: a.length ? round1(rp / a.length) : null }
      })
      .filter((r) => r.sent)

    const byAccount: AnalyticsAccountRow[] = db.data.email.accounts.map((a) => {
      const o = out.filter((e) => outboundAccount(e, fallbackAccount) === a.id)
      const ac = o.filter((e) => e.smtpStatus === 'ACCEPTED').length
      const rp = replies.filter((e) => e.accountId === a.id).length
      return {
        id: a.id,
        email: a.email,
        sent: o.length,
        accepted: ac,
        failed: o.filter((e) => e.smtpStatus === 'FAILED').length,
        replies: rp,
        replyRate: ac ? round1(rp / ac) : null
      }
    })

    const res: AnalyticsEmailPerformance = {
      sent: out.length,
      accepted: accepted.length,
      failed: failed.length,
      unknown,
      bounced,
      replies: replies.length,
      autoReplies: auto,
      unsubscribes: unsub,
      // null (shown as "—") when nothing was accepted in the period — never a fake 0%.
      replyRate: accepted.length ? round1(replies.length / accepted.length) : null,
      delivered: null,
      opened: null,
      clicked: null,
      tracking: {
        delivery: false,
        open: false,
        click: false,
        note: 'No reliable delivery / open / click events are configured — shown as N/A (EMAIL-FLOW §7, TBD-13/14)'
      },
      trend,
      step,
      byTemplate,
      byAccount,
      definition:
        'Reply rate = real customer replies ÷ emails accepted by SMTP in the period (auto-replies and bounces excluded; cohort TBD-17)'
    }
    return ok(res)
  })

  // --- /analytics/conversion ---
  router.register('GET', '/analytics/conversion', (req) => {
    const { cs } = scope(db.data, req.query)
    const emails = visible(db.data.emails)
    const opps = db.data.sales.opps

    const reached = cs.map((c) => {
      const contacted = emails.some((e) => e.companyId === c.id && isOutbound(e) && e.smtpStatus === 'ACCEPTED')
      const replied = emails.some((e) => e.companyId === c.id && isInbound(e) && isReply(e))
      return stageReached(c, opps.filter((o) => o.companyId === c.id), contacted, replied)
    })

    const res: AnalyticsConversion = {
      stages: buildStages(reached),
      off: OFF_FUNNEL.map((status) => ({ status, count: cs.filter((c) => c.leadStatus === status).length })),
      byGrade: (['A', 'B', 'C', 'D', null] as (LeadGrade | null)[]).map((g) => {
        const g2 = cs.filter((c) => (c.leadGrade || null) === g)
        return {
          grade: g ?? 'Unknown',
          leads: g2.length,
          won: g2.filter((c) => {
            const contacted = emails.some((e) => e.companyId === c.id && isOutbound(e) && e.smtpStatus === 'ACCEPTED')
            const replied = emails.some((e) => e.companyId === c.id && isInbound(e) && isReply(e))
            return stageReached(c, opps.filter((o) => o.companyId === c.id), contacted, replied) >= 7
          }).length
        }
      }),
      mapping: 'Stage reached = highest of lead status, real email events and opportunity stage (mapping TBD-18)',
      cohort: 'Companies created in the selected period (cohort TBD-17)'
    }
    return ok(res)
  })
}
