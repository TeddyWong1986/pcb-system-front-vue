/**
 * T14: follow-up plan seed — port of prototype mock-followup.js seed sections.
 *
 * - Rules FR-1..FR-5 (Day 0/3/7/14/30) with the plan templates from seed/email.ts.
 * - Normalizes the generic demo tasks seeded by seed/core.ts (rule id, kind, created history).
 * - Seeds completed demo tasks: one per company whose first outbound email was accepted by SMTP
 *   (due = that morning 09:00, outcome EMAIL_SENT) — prototype `R.followup.completed` seeding.
 *
 * Demo fixture only: `[DEMO]` names, RFC 2606 `*.example` domains, no personal data.
 */
import type { MockData, MockFollowupRule, MockTaskHistory, MockOutboundEmail } from '../types'
import { DAY, sod } from '../util'

/** Prototype `RULES`: id / name / delayDays / template name prefix / kind. */
const RULE_SEED: [string, string, number, string, 'EMAIL' | 'CALL' | 'TASK'][] = [
  ['FR-1', 'Day 0 · first outreach', 0, 'First outreach', 'EMAIL'],
  ['FR-2', 'Day 3 · short follow-up', 3, 'Day 3', 'EMAIL'],
  ['FR-3', 'Day 7 · PCB capability', 7, 'Day 7', 'EMAIL'],
  ['FR-4', 'Day 14 · case study', 14, 'Day 14', 'EMAIL'],
  ['FR-5', 'Day 30 · final follow-up', 30, 'Day 30', 'EMAIL'],
]

/** Prototype `TYPE_TO_RULE`: seeded task type prefix → rule id (null = manual). */
export function ruleIdOfType(type: string): string | null {
  const m = /^Day (\d+)/.exec(type)
  if (!m) return null
  const rule = RULE_SEED.find((r) => r[2] === Number(m[1]))
  return rule ? rule[0] : null
}

export function seedFollowup(data: MockData, now: number): void {
  const created = now - 60 * DAY
  const templateByName = (prefix: string): number | null =>
    data.email.templates.find((t) => t.name.startsWith(prefix))?.id ?? null

  const rules: MockFollowupRule[] = RULE_SEED.map(([id, name, delayDays, prefix, kind]) => ({
    id,
    name,
    delayDays,
    templateId: kind === 'EMAIL' ? templateByName(prefix) : null,
    kind,
    enabled: true,
    createdAt: created,
    updatedAt: created,
    version: 1,
    history: [{ at: created, event: 'Plan created', detail: 'v1 · seeded demo plan' }],
  }))
  data.followup = {
    rules,
    meta: { version: 1, updatedAt: created, history: [{ at: created, event: 'Plan created', detail: 'v1 · seeded demo plan' }] },
  }

  // Normalize the generic seeded tasks (seed/core.ts) into full follow-up tasks.
  for (const t of data.tasks) {
    if (t.createdAt !== undefined) continue // already normalized (restore / re-seed)
    t.ruleId = ruleIdOfType(t.type)
    t.kind = 'EMAIL'
    t.note = null
    t.createdAt = t.dueAt - 3 * DAY
    t.completedAt = null
    t.outcome = null
    t.jobId = null
    t.emailId = null
    t.contactId = null
    const history: MockTaskHistory[] = [{ at: t.createdAt, event: 'Created', detail: 'Seeded from the demo plan', by: 'System' }]
    if (t.state === 'COMPLETED') {
      t.outcome = 'OTHER'
      t.completedAt = t.dueAt + 2 * 60 * 60 * 1000
      history.push({ at: t.completedAt, event: 'Completed', detail: 'Seeded demo outcome', by: 'Owner' })
    }
    t.history = history
  }

  // Completed demo tasks: first accepted outbound email per company → "Day 0 · first outreach"
  // completed with EMAIL_SENT (prototype completed seeding).
  const acceptedFirst = new Map<number, MockOutboundEmail>()
  for (const e of data.emails) {
    if (e.direction !== 'OUTBOUND' || e.smtpStatus !== 'ACCEPTED') continue
    const prev = acceptedFirst.get(e.companyId)
    if (!prev || e.at < prev.at) acceptedFirst.set(e.companyId, e)
  }
  let nextId = Math.max(0, ...data.tasks.map((t) => t.id)) + 1
  for (const e of acceptedFirst.values()) {
    const c = data.companies.find((x) => x.id === e.companyId) ?? data.archived.find((x) => x.id === e.companyId)
    if (!c) continue
    const dueAt = sod(e.at) + 9 * 60 * 60 * 1000
    const completedAt = dueAt + 2 * 60 * 60 * 1000
    const createdAt = dueAt - 3 * DAY
    data.tasks.push({
      id: nextId++,
      companyId: c.id,
      companyName: c.companyName,
      contact: e.to ?? '',
      contactId: e.contactId ?? null,
      type: 'Day 0 · first outreach',
      dueAt,
      grade: c.leadGrade,
      countryCode: c.countryCode,
      state: 'COMPLETED',
      stopReason: null,
      stoppedAt: null,
      ruleId: 'FR-1',
      kind: 'EMAIL',
      note: null,
      completedAt,
      outcome: 'EMAIL_SENT',
      jobId: e.jobId ?? null,
      emailId: e.id,
      createdAt,
      history: [
        { at: createdAt, event: 'Created', detail: 'Seeded from the demo plan', by: 'System' },
        { at: completedAt, event: 'Completed', detail: 'Email accepted by SMTP', by: 'System' },
      ],
    })
  }
  data.seq.task = Math.max(data.seq.task ?? 0, nextId - 1)
}
