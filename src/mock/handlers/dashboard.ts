/**
 * T07: Dashboard mock handlers.
 *
 * Ports prototype mock.js `dashboard` object and `/activities` handler.
 * All 8 dashboard endpoints + activities + activities count.
 *
 * Key business rules carried over:
 * - activeOpportunities: when sales data exists (T16) use real opp count; until then
 *   fall back to companies with STAGE_OF >=4 and <=6 (TBD-18, same comment as prototype).
 * - emailsDelivered is always null and deliveryEventsReliable is always false (SMTP ACCEPTED ≠
 *   DELIVERED — EMAIL-FLOW §7).
 * - pendingReplies: only inbound with kind=REPLY (or absent kind) that are not handled.
 * - Replies for the reply-rate denominator: SMTP-ACCEPTED in period (TBD-17).
 * - Activities: last 8 events sorted by time descending.
 */
import type { MockRouter } from '../adapter'
import type { MockEmail } from '../types'
import { getMockDb } from '../db'
import { ok, DAY } from '../util'
import { visible } from '../state'
import { FUNNEL, STAGE_OF, SOURCE_LABEL, SPEC_SOURCES } from '../seed/core'

function sod(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

function pct(cur: number, base: number): number | null {
  return base ? Math.round(((cur - base) / base) * 1000) / 10 : null
}

function inR(t: number, a: number, b?: number): boolean {
  return t >= a && (b == null || t < b)
}

function win(days: number, now: number): { from: number; prevFrom: number } {
  const today0 = sod(now)
  const from = today0 - (days - 1) * DAY
  return { from, prevFrom: from - days * DAY }
}

export function registerDashboardHandlers(router: MockRouter): void {
  const db = getMockDb()

  // --- /dashboard/overview ---
  router.register('GET', '/dashboard/overview', (req) => {
    const days = Math.max(1, Number(req.query.days) || 30)
    const now = Date.now()
    const { from, prevFrom } = win(days, now)
    // "Empty dataset" switch (prototype C() / E()): every count becomes 0 so the page shows empty states.
    const cs = visible(db.data.companies)
    const es = visible(db.data.emails)

    const t = (c: { createdAt: string }): number => Date.parse(c.createdAt)
    const total = cs.length
    const newCur = cs.filter((c) => inR(t(c), from)).length
    const newPrev = cs.filter((c) => inR(t(c), prevFrom, from)).length
    const contacts = cs.reduce((s, c) => s + c.contacts, 0)
    const contactsNew = cs.filter((c) => inR(t(c), from)).reduce((s, c) => s + c.contacts, 0)

    const outbound = es.filter((e): e is Extract<MockEmail, { direction: 'OUTBOUND' }> => e.direction === 'OUTBOUND')
    const inbound = es.filter((e): e is Extract<MockEmail, { direction: 'INBOUND' }> => e.direction === 'INBOUND' && (!('kind' in e) || !e.kind || e.kind === 'REPLY'))

    const sentCur = outbound.filter((e) => inR(e.at, from))
    const sentPrev = outbound.filter((e) => inR(e.at, prevFrom, from))
    const accCur = sentCur.filter((e) => e.smtpStatus === 'ACCEPTED')
    const repCur = inbound.filter((e) => inR(e.at, from)).length
    const repPrev = inbound.filter((e) => inR(e.at, prevFrom, from)).length

    // T16: count real open opportunities; keep the lead-status fallback when no sales data exists.
    const activeOpportunities =
      db.data.sales.opps.filter((o) => o.stage !== 'WON' && o.stage !== 'LOST').length ||
      cs.filter((c) => {
        const s = STAGE_OF[c.leadStatus]
        return s !== undefined && s >= 4 && s <= 6
      }).length

    return ok({
      days,
      from: new Date(from).toISOString(),
      totalCompanies: total,
      totalCompaniesDelta: pct(total, total - newCur),
      totalContacts: contacts,
      totalContactsDelta: pct(contacts, contacts - contactsNew),
      newLeads: newCur,
      newLeadsDelta: pct(newCur, newPrev),
      qualifiedLeads: cs.filter((c) => (STAGE_OF[c.leadStatus] ?? -1) >= 3).length,
      activeOpportunities,
      emailsSent: sentCur.length,
      emailsSentDelta: pct(sentCur.length, sentPrev.length),
      emailsAccepted: accCur.length,
      emailsFailed: sentCur.length - accCur.length,
      // SMTP ACCEPTED ≠ DELIVERED (EMAIL-FLOW §7) — always null until reliable delivery events exist
      emailsDelivered: null,
      deliveryEventsReliable: false,
      emailsReplied: repCur,
      emailsRepliedDelta: pct(repCur, repPrev),
      pendingReplies: inbound.filter((e) => !e.handled).length,
      definitions: {
        replyRate: 'replies / SMTP-accepted in period (TBD-17)',
        qualified: 'status Qualified or later, snapshot (TBD-17)'
      }
    })
  })

  // --- /dashboard/leads-trend ---
  router.register('GET', '/dashboard/leads-trend', (req) => {
    const days = Math.max(1, Number(req.query.days) || 30)
    const now = Date.now()
    const { from } = win(days, now)
    const cs = visible(db.data.companies)
    const pts: { date: string; count: number }[] = []
    for (let i = 0; i < days; i++) {
      const a = from + i * DAY
      pts.push({
        date: new Date(a).toISOString(),
        count: cs.filter((c) => inR(Date.parse(c.createdAt), a, a + DAY)).length
      })
    }
    return ok({ days, points: pts, total: pts.reduce((s, p) => s + p.count, 0) })
  })

  // --- /dashboard/country-stats (candidate endpoint) ---
  router.register('GET', '/dashboard/country-stats', () => {
    const cs = visible(db.data.companies)
    const m: Record<string, { countryCode: string; countryName: string; count: number }> = {}
    cs.forEach((c) => {
      if (!m[c.countryCode]) {
        m[c.countryCode] = { countryCode: c.countryCode, countryName: c.countryName, count: 0 }
      }
      m[c.countryCode].count++
    })
    return ok({
      items: Object.values(m).sort((a, b) => b.count - a.count),
      total: cs.length
    })
  })

  // --- /dashboard/source-stats ---
  router.register('GET', '/dashboard/source-stats', () => {
    const cs = visible(db.data.companies)
    const m: Record<string, number> = {}
    cs.forEach((c) => {
      const k = (SPEC_SOURCES as readonly string[]).includes(c.source) ? c.source : 'OTHER'
      m[k] = (m[k] || 0) + 1
    })
    const items: Array<{ source: string; label: string; count: number }> = SPEC_SOURCES.map((k) => ({
      source: k as string,
      label: SOURCE_LABEL[k],
      count: m[k] || 0
    }))
    if (m['OTHER']) items.push({ source: 'OTHER', label: 'Other (CSV / manual)', count: m['OTHER'] })
    return ok({ items, total: cs.length, attribution: 'primary source only — multi-source attribution TBD-17' })
  })

  // --- /dashboard/grade-stats (candidate endpoint) ---
  router.register('GET', '/dashboard/grade-stats', () => {
    const cs = visible(db.data.companies)
    const items = (['A', 'B', 'C', 'D', 'UNKNOWN'] as const).map((g) => ({
      grade: g,
      count: cs.filter((c) => (c.leadGrade || 'UNKNOWN') === g).length
    }))
    return ok({ items, total: cs.length })
  })

  // --- /dashboard/conversion ---
  router.register('GET', '/dashboard/conversion', () => {
    const cs = visible(db.data.companies)
    const stages = cs.map((c) => STAGE_OF[c.leadStatus]).filter((s): s is number => s !== undefined)
    const funnelStages = FUNNEL.map((label, i) => ({
      label,
      count: stages.filter((s) => s >= i).length
    }))
    return ok({
      stages: funnelStages,
      excluded: cs.length - stages.length,
      mapping: 'demo mapping, TBD-18',
      cohort: 'current snapshot, TBD-17'
    })
  })

  // --- /dashboard/followup-stats ---
  router.register('GET', '/dashboard/followup-stats', () => {
    const now = Date.now()
    const today0 = sod(now)
    const end = today0 + DAY
    const ts = [...visible(db.data.tasks)].sort((a, b) => a.dueAt - b.dueAt)
    const todayTasks = ts.filter((t) => inR(t.dueAt, today0, end))
    const overdueTasks = ts.filter((t) => t.dueAt < today0)
    const next7Tasks = ts.filter((t) => inR(t.dueAt, end, end + 7 * DAY))
    return ok({
      today: todayTasks,
      overdue: [...overdueTasks].reverse(),
      next7: next7Tasks,
      counts: {
        today: todayTasks.length,
        overdue: overdueTasks.length,
        next7: next7Tasks.length
      }
    })
  })

  // --- /dashboard/pending-replies (candidate endpoint) ---
  router.register('GET', '/dashboard/pending-replies', () => {
    const count = visible(db.data.emails).filter(
      (e): e is Extract<MockEmail, { direction: 'INBOUND' }> =>
        e.direction === 'INBOUND' && !e.handled && (!('kind' in e) || !e.kind || e.kind === 'REPLY')
    ).length
    return ok({ count })
  })

  // --- /activities ---
  router.register('GET', '/activities', () => {
    const cs = visible(db.data.companies)
    const byId = Object.fromEntries(cs.map((c) => [c.id, c]))
    const list: Array<{ type: string; text: string; at: number; route: string }> = []

    cs.forEach((c) => {
      list.push({
        type: 'company',
        text: `Company added from ${SOURCE_LABEL[c.source] || c.source} · ${c.companyName}`,
        at: Date.parse(c.createdAt),
        route: `/crm/companies/${c.id}`
      })
    })

    visible(db.data.emails).forEach((e) => {
      const c = byId[e.companyId]
      if (!c) return
      if (e.direction === 'OUTBOUND') {
        list.push({
          type: e.smtpStatus === 'ACCEPTED' ? 'email' : 'stop',
          text: (e.smtpStatus === 'ACCEPTED' ? 'Email accepted by SMTP' : 'Email send failed') + ' · ' + c.companyName,
          at: e.at,
          route: '/email/sent'
        })
      } else if (!('kind' in e) || !e.kind || e.kind === 'REPLY') {
        list.push({
          type: 'reply',
          text: 'Reply received' + (e.handled ? '' : ' — pending manual handling') + ' · ' + c.companyName,
          at: e.at,
          route: `/email/inbox?id=${e.id}`
        })
      }
    })

    return ok(list.sort((a, b) => b.at - a.at).slice(0, 8))
  })
}
