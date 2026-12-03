/**
 * T14: Follow-up engine — port of prototype mock-followup.js.
 *
 * Business rules carried over (EMAIL-FLOW §11–§12, ui/TASKS.md #35–#39):
 * - Plan FR-1..FR-5 (Day 0/3/7/14/30); DUE / OVERDUE are derived, not stored (TBD-26).
 * - Completing a task requires an outcome; EMAIL_SENT is only selectable when an SMTP accepted
 *   send job exists for the task. The next step is generated from the plan anchor (first accepted
 *   email + delayDays; never before tomorrow 10:00 — TBD-26) unless the company blocks it or the
 *   "auto-create next task" setting is off (T18 wiring; defaults to on until then).
 * - Pause / resume re-checks stop conditions; resume never clears suppression entries; an overdue
 *   paused task resumes to today (TBD-26). Rescheduling cannot be before today and postponing
 *   more than 14 days needs a reason (prototype rule, #38). Bulk reschedule / pause reports
 *   per-item failures.
 * - Email tasks without a contact email cannot be sent — addresses are never guessed (#39).
 * - History keeps who did what; auto-stops from other modules (reply, status, archive,
 *   suppression) are synthesized into the activity history so nothing is lost.
 *
 * Demo fixture only: `[DEMO]` names, `*.example` domains, no personal data.
 */
import type {
  MockCompany,
  MockContact,
  MockData,
  MockFollowupRule,
  MockSendJob,
  MockTask,
  MockTaskHistory,
} from '../types'
import type {
  FollowupCalendar,
  FollowupEventCounts,
  FollowupHistoryItem,
  FollowupListResponse,
  FollowupRulesResponse,
  FollowupStats,
  FollowupStopCondition,
  FollowupTask,
  FollowupTaskFull,
  NewFollowupTaskPayload,
  RescheduleResult,
  BulkResult,
} from '@/types'
import { getMockDb } from '../db'
import { DAY, clean, fail, ok, paginate, sod, toInt } from '../util'
import { addActivity, anyCompany, isEmail } from '../crm'
import { onEmailAccepted } from './email'
import { visible } from '../state'

type Db = MockData

const STOP_STATUS = new Set(['WON', 'LOST', 'DO_NOT_CONTACT'])
/** Blocker email statuses (prototype `blockers`). */
const BAD_EMAIL_STATUS = new Set(['BOUNCED', 'UNSUBSCRIBED', 'INVALID'])

/** Prototype `OUTCOMES`. */
const OUTCOMES = ['EMAIL_SENT', 'CALLED', 'HANDLED_OUTSIDE', 'OTHER'] as const

/** Prototype `STOP_MATRIX` (EMAIL-FLOW §12) — shown verbatim on the Rules page. */
const STOP_MATRIX: FollowupStopCondition[] = [
  { condition: 'Customer replied', effect: 'No further automatic follow-up for that contact until the reply is handled manually', tbd: 'TBD-11/12' },
  { condition: 'Explicit unsubscribe', effect: 'Address stops receiving marketing and is suppressed', tbd: 'TBD-13' },
  { condition: 'Email bounced', effect: 'Address is invalid — sending is blocked until re-verified', tbd: 'TBD-11/12' },
  { condition: 'Won / deal closed', effect: 'Default prospecting follow-up stops', tbd: 'TBD-12/18' },
  { condition: 'Lost', effect: 'Default prospecting follow-up stops', tbd: 'TBD-12/18' },
  { condition: 'Do not contact', effect: 'All marketing sending is forbidden', tbd: 'TBD-12/13' },
  { condition: 'Manual pause / cancel', effect: 'Unsent tasks of the plan are not executed', tbd: 'TBD-12/26' },
  { condition: 'Mailbox disabled', effect: 'No new sending from that account', tbd: 'TBD-09/12' },
]

function payload(req: { query: Record<string, unknown>; body?: unknown }): Record<string, unknown> {
  return { ...req.query, ...(typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {}) }
}

/** Free single-line text (prototype `one`). */
function one(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim() : ''
}

function iso(at: number | null | undefined): string | null {
  return at ? new Date(at).toISOString() : null
}

const stateOf = (t: MockTask): MockTask['state'] => t.state ?? 'PENDING'

/** Prototype `derived`: display state is computed, never stored (TBD-26). */
export function displayOf(t: MockTask, now: number): 'DUE' | 'OVERDUE' | 'UPCOMING' | 'PAUSED' | 'COMPLETED' | 'CANCELLED' {
  const s = stateOf(t)
  if (s === 'PAUSED') return 'PAUSED'
  if (s === 'COMPLETED') return 'COMPLETED'
  if (s === 'CANCELLED') return 'CANCELLED'
  return sod(t.dueAt) < sod(now) ? 'OVERDUE' : sod(t.dueAt) === sod(now) ? 'DUE' : 'UPCOMING'
}

const isSuppressed = (db: Db, email: string): boolean => {
  const v = email.toLowerCase()
  return db.email.suppressions.some(
    (s) => s.active && ((s.type === 'EMAIL' && s.value === v) || (s.type === 'DOMAIN' && v.endsWith('.' + s.value))),
  )
}

const contactOf = (db: Db, id: string | null | undefined): MockContact | undefined =>
  id ? db.crm.contacts.find((x) => x.id === id) : undefined

const bestContact = (db: Db, companyId: number, name: string): MockContact | undefined => {
  const list = db.crm.contacts.filter((x) => x.companyId === companyId && !x.archived)
  return list.find((x) => x.email && x.emailStatus === 'VALID' && x.fullName === name) ?? list.find((x) => x.email && x.fullName === name) ?? list[0]
}

const taskCompany = (db: Db, t: MockTask): MockCompany | undefined => anyCompany(db, t.companyId)

/**
 * Prototype `blockers`: why this task cannot run right now. EMAIL tasks check the contact email;
 * CALL / TASK tasks only check company-level stops (EMAIL-FLOW §12).
 */
export function blockersOf(db: Db, t: MockTask): string[] {
  const out: string[] = []
  const c = taskCompany(db, t)
  if (!c) return ['Company record not found']
  if (c.archivedAt) out.push('Company is archived')
  if (STOP_STATUS.has(c.leadStatus)) out.push(`Lead status is ${c.leadStatus} — follow-up stops (EMAIL-FLOW §12)`)
  const ct = contactOf(db, t.contactId)
  if (t.kind === 'EMAIL') {
    if (!ct?.email) out.push('No business email on record — addresses are never guessed')
    else {
      if (ct.emailStatus && BAD_EMAIL_STATUS.has(ct.emailStatus)) out.push(`Contact email is ${ct.emailStatus.toLowerCase()} — sending blocked`)
      if (isSuppressed(db, ct.email)) out.push('Contact address is on the suppression list')
    }
  }
  const reply = db.emails.find((e) => e.direction === 'INBOUND' && e.companyId === c.id && !e.handled)
  if (reply && stateOf(t) === 'PENDING') out.push('Unhandled customer reply is waiting for manual handling')
  return out
}

/** The accepted send job produced by this task, if any (EMAIL_SENT outcome evidence). */
function acceptedJobOf(db: Db, t: MockTask): MockSendJob | undefined {
  return db.email.jobs.find((j) => j.followupTaskId === t.id && j.status === 'ACCEPTED')
}

/** Latest related email: the job's email, the stored one, or the company's latest outbound. */
function relatedEmailOf(db: Db, t: MockTask): { id: number; subject: string | null; at: number; status: string } | null {
  const job = db.email.jobs.find((j) => j.followupTaskId === t.id && j.emailId)
  const id = job?.emailId ?? t.emailId
  const e = id ? db.emails.find((x) => x.id === id) : undefined
  const latest = e ?? [...db.emails].filter((x) => x.direction === 'OUTBOUND' && x.companyId === t.companyId).sort((a, b) => b.at - a.at)[0]
  if (!latest || latest.direction !== 'OUTBOUND') return null
  return { id: latest.id, subject: latest.subject ?? null, at: latest.at, status: latest.smtpStatus }
}

export function taskView(db: Db, t: MockTask, now: number): FollowupTask {
  const c = taskCompany(db, t)
  const rule = t.ruleId ? db.followup.rules.find((r) => r.id === t.ruleId) : undefined
  const ct = contactOf(db, t.contactId)
  const rel = relatedEmailOf(db, t)
  const d = displayOf(t, now)
  return {
    id: t.id,
    companyId: t.companyId,
    companyName: c?.companyName ?? t.companyName,
    companyGrade: c?.leadGrade ?? t.grade ?? 'UNKNOWN',
    countryCode: c?.countryCode ?? t.countryCode,
    companyArchived: !!c?.archivedAt,
    contactId: t.contactId ?? null,
    contactName: ct?.fullName ?? t.contact ?? null,
    contactEmail: ct?.email ?? null,
    contactEmailStatus: ct?.emailStatus ?? null,
    kind: t.kind ?? 'EMAIL',
    ruleId: t.ruleId ?? null,
    ruleName: rule?.name ?? null,
    type: t.type,
    dueAt: t.dueAt,
    display: d,
    state: stateOf(t) ?? 'PENDING',
    stopReason: t.stopReason ?? null,
    stoppedAt: iso(t.stoppedAt),
    completedAt: iso(t.completedAt),
    outcome: t.outcome ?? null,
    note: t.note ?? null,
    overdueDays: d === 'OVERDUE' ? Math.max(1, Math.round((sod(now) - sod(t.dueAt)) / DAY)) : 0,
    relatedEmail: rel ? { id: rel.id, subject: rel.subject, at: iso(rel.at), status: rel.status } : null,
    canSend: (t.kind ?? 'EMAIL') === 'EMAIL' && !!ct?.email && !c?.archivedAt && !STOP_STATUS.has(c?.leadStatus ?? ''),
  }
}

function taskFull(db: Db, t: MockTask, now: number): FollowupTaskFull {
  const blockers = stateOf(t) === 'PAUSED' ? blockersOf(db, t) : []
  const rule = t.ruleId ? db.followup.rules.find((r) => r.id === t.ruleId) : undefined
  return {
    ...taskView(db, t, now),
    history: (t.history ?? []).slice().sort((a, b) => b.at - a.at).map((h) => ({ at: iso(h.at), event: h.event, detail: h.detail ?? null, by: h.by ?? 'System' })),
    blockers,
    rule: rule ? { id: rule.id, name: rule.name, delayDays: rule.delayDays, kind: rule.kind, enabled: rule.enabled } : null,
  }
}

/** Prototype `syncCo`: keep the company's next follow-up pointer on the earliest open task. */
function syncCompanyPointer(db: Db, companyId: number): void {
  const c = anyCompany(db, companyId)
  if (!c) return
  const next = db.tasks
    .filter((t) => t.companyId === companyId && stateOf(t) === 'PENDING')
    .sort((a, b) => a.dueAt - b.dueAt)[0]
  c.nextFollowupAt = next ? new Date(next.dueAt).toISOString() : null
}

function addTaskHistory(t: MockTask, at: number, event: string, detail?: string, by = 'Owner'): void {
  const h: MockTaskHistory = { at, event, by }
  if (detail) h.detail = detail
  ;(t.history ??= []).push(h)
}

function activity(db: Db, t: MockTask, title: string, detail?: string, at?: number): void {
  addActivity(db, t.companyId, 'FOLLOWUP', title, detail ?? null, { kind: 'task', id: t.id }, at)
}

/** Next task id (numeric, continues the seed counter). */
function nextTaskId(db: Db): number {
  return Math.max(0, ...db.tasks.map((t) => t.id)) + 1
}

/** Prototype `parseDue`: not in the past, at most 366 days out. Returns epoch ms at 10:00. */
function parseDue(value: unknown, now: number): number {
  const s = clean(value)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw fail(400, 'A due date (YYYY-MM-DD) is required')
  const d = new Date(s + 'T10:00:00')
  if (Number.isNaN(d.getTime())) throw fail(400, `"${s}" is not a valid date`)
  const due = d.getTime()
  if (due < sod(now)) throw fail(422, 'The due date cannot be in the past')
  if (due > sod(now) + 366 * DAY) throw fail(422, 'The due date cannot be more than 366 days out')
  return due
}

/**
 * Prototype `nextStep`: the next enabled rule with a delay greater than the completed one.
 * #36: rule changes only affect newly generated tasks — open tasks keep their due date.
 */
function nextRuleOf(db: Db, ruleId: string | null): MockFollowupRule | undefined {
  const current = ruleId ? db.followup.rules.find((r) => r.id === ruleId) : undefined
  const floor = current?.delayDays ?? -1
  return db.followup.rules
    .filter((r) => r.enabled && r.kind === 'EMAIL' && r.delayDays > floor)
    .sort((a, b) => a.delayDays - b.delayDays)[0]
}

/**
 * Prototype `scheduleNext` anchor: #35 — first SMTP-accepted email of the company + rule
 * delayDays; never before tomorrow 10:00 (TBD-26).
 */
function anchorOf(db: Db, companyId: number): number {
  const first = db.emails
    .filter((e) => e.direction === 'OUTBOUND' && e.companyId === companyId && e.smtpStatus === 'ACCEPTED')
    .sort((a, b) => a.at - b.at)[0]
  return first?.at ?? Date.now()
}

function createTask(
  db: Db,
  c: MockCompany,
  p: Record<string, unknown>,
  now: number,
  opts: { seedRule?: MockFollowupRule; seedDue?: number; seedHistory?: MockTaskHistory[]; seedType?: string } = {},
): MockTask {
  const kindRaw = clean(p.kind) || 'EMAIL'
  if (kindRaw !== 'EMAIL' && kindRaw !== 'CALL' && kindRaw !== 'TASK') throw fail(400, `Unknown task kind "${kindRaw}"`)
  const kind = kindRaw
  const manual = kind === 'EMAIL' ? !clean(p.ruleId) : true
  const note = one(p.note)
  let rule: MockFollowupRule | undefined
  if (!manual) {
    rule = db.followup.rules.find((r) => r.id === clean(p.ruleId))
    if (!rule) throw fail(404, `Plan step "${clean(p.ruleId)}" not found`)
    if (!rule.enabled) throw fail(409, `Plan step "${rule.name}" is disabled`)
    if (rule.kind !== kind) throw fail(400, `Plan step "${rule.name}" is a ${rule.kind.toLowerCase()} step`)
  }
  if (manual && kind === 'EMAIL' && !opts.seedRule) {
    // Prototype: a manual EMAIL task without a plan step makes no sense — steps carry templates.
    throw fail(400, 'An email task must use a plan step (the template lives on the step)')
  }
  if (manual && kind !== 'EMAIL' && note.length < 3) throw fail(400, 'A manual task needs a note (at least 3 characters)')

  const contactId = clean(p.contactId) || null
  let contact: MockContact | undefined
  if (contactId) {
    contact = contactOf(db, contactId)
    if (!contact || contact.companyId !== c.id || contact.archived) throw fail(404, `Contact #${contactId} not found on this company`)
  } else if (kind === 'EMAIL') {
    throw fail(400, 'An email task needs a contact with a business email')
  }
  if (kind === 'EMAIL' && !contact?.email) throw fail(409, 'The contact has no business email on record — addresses are never guessed')

  const dueAt = opts.seedDue ?? parseDue(p.dueAt, now)
  const t: MockTask = {
    id: nextTaskId(db),
    companyId: c.id,
    companyName: c.companyName,
    contact: contact?.fullName ?? '',
    contactId: contact?.id ?? null,
    type: opts.seedType ?? (rule ? rule.name : `Manual ${kind.toLowerCase()} · ${note.slice(0, 40)}`),
    dueAt,
    grade: c.leadGrade,
    countryCode: c.countryCode,
    state: 'PENDING',
    stopReason: null,
    stoppedAt: null,
    ruleId: (rule ?? opts.seedRule)?.id ?? null,
    kind,
    note: note || null,
    completedAt: null,
    outcome: null,
    jobId: null,
    emailId: null,
    createdAt: now,
    history: opts.seedHistory ?? [{ at: now, event: 'Created', detail: rule ? `From plan step ${rule.name}` : 'Manual task', by: 'Owner' }],
  }
  db.tasks.push(t)
  getMockDb().bump()
  syncCompanyPointer(db, c.id)
  if (!opts.seedHistory) activity(db, t, 'Follow-up task created', t.type)
  return t
}

function duplicateOpen(db: Db, c: MockCompany, rule: MockFollowupRule): boolean {
  return db.tasks.some(
    (t) => t.companyId === c.id && t.ruleId === rule.id && (!t.state || t.state === 'PENDING' || t.state === 'PAUSED'),
  )
}

/** Prototype `stopCompanyTasks` in mock-crm — used by other modules; here only for resume. */
function taskById(db: Db, id: string): MockTask {
  const t = db.tasks.find((x) => String(x.id) === id)
  if (!t) throw fail(404, `Task #${id} not found`)
  return t
}

/**
 * Prototype `scheduleNext`: auto-complete path and "next step" scheduling. `by = 'System'` when
 * triggered by an accepted email; the auto-create setting (T18) can turn generation off.
 */
function scheduleNext(db: Db, c: MockCompany, completed: MockTask, at: number): MockTask | null {
  // Prototype `R.settings.autoCreateTasks === false` skips generation (T18 wires the setting).
  const autoCreate = (db as Db & { settings?: { autoCreateTasks?: boolean } }).settings?.autoCreateTasks !== false
  if (!autoCreate) return null
  const rule = nextRuleOf(db, completed.ruleId ?? null)
  if (!rule) return null
  if (c.archivedAt || STOP_STATUS.has(c.leadStatus)) return null
  if (duplicateOpen(db, c, rule)) return null
  // Anchor: first accepted email + delayDays; never before tomorrow 10:00 (TBD-26).
  const anchor = anchorOf(db, c.id)
  const due = Math.max(sod(at) + DAY + 10 * 60 * 60 * 1000, sod(anchor + rule.delayDays * DAY) + 10 * 60 * 60 * 1000)
  const contact = completed.contactId ? contactOf(db, completed.contactId) : bestContact(db, c.id, completed.contact)
  if (rule.kind === 'EMAIL' && !contact?.email) return null
  const t: MockTask = {
    id: nextTaskId(db),
    companyId: c.id,
    companyName: c.companyName,
    contact: contact?.fullName ?? completed.contact,
    contactId: contact?.id ?? null,
    type: rule.name,
    dueAt: due,
    grade: c.leadGrade,
    countryCode: c.countryCode,
    state: 'PENDING',
    stopReason: null,
    stoppedAt: null,
    ruleId: rule.id,
    kind: rule.kind,
    note: null,
    completedAt: null,
    outcome: null,
    jobId: null,
    emailId: null,
    createdAt: at,
    history: [{ at, event: 'Created', detail: `Next step after "${completed.type}"`, by: 'System' }],
  }
  db.tasks.push(t)
  syncCompanyPointer(db, c.id)
  return t
}

function statsOf(db: Db, now: number): FollowupStats {
  const d0 = sod(now)
  const open = db.tasks.filter((t) => stateOf(t) === 'PENDING')
  const dueToday = open.filter((t) => sod(t.dueAt) === d0).length
  const overdue = open.filter((t) => sod(t.dueAt) < d0).length
  const next7 = open.filter((t) => sod(t.dueAt) > d0 && sod(t.dueAt) <= d0 + 7 * DAY).length
  const completed7 = db.tasks.filter((t) => stateOf(t) === 'COMPLETED' && (t.completedAt ?? 0) > d0 - 7 * DAY).length
  const completedToday = db.tasks.filter((t) => stateOf(t) === 'COMPLETED' && sod(t.completedAt ?? -1) === d0).length
  const paused = db.tasks.filter((t) => stateOf(t) === 'PAUSED').length
  return { dueToday, overdue, next7, completed7, completedToday, paused, open: dueToday + overdue + next7 }
}

/** Prototype `/followups` handler: views, filters, sorting, pagination, stats. */
function listTasks(db: Db, q: Record<string, unknown>, now: number): FollowupListResponse {
  const view = clean(q.view) || 'open'
  const d0 = sod(now)
  let rows = db.tasks.slice()
  if (view === 'today') rows = rows.filter((t) => stateOf(t) === 'PENDING' && sod(t.dueAt) === d0)
  else if (view === 'next7') rows = rows.filter((t) => stateOf(t) === 'PENDING' && sod(t.dueAt) > d0 && sod(t.dueAt) <= d0 + 7 * DAY)
  else if (view === 'upcoming') rows = rows.filter((t) => stateOf(t) === 'PENDING' && sod(t.dueAt) >= d0)
  else if (view === 'open') rows = rows.filter((t) => stateOf(t) === 'PENDING')
  else if (view === 'paused') rows = rows.filter((t) => stateOf(t) === 'PAUSED')
  else if (view === 'completed') rows = rows.filter((t) => stateOf(t) === 'COMPLETED')
  else if (view === 'cancelled') rows = rows.filter((t) => stateOf(t) === 'CANCELLED')
  else if (view === 'closed') rows = rows.filter((t) => stateOf(t) !== 'PENDING')
  else if (view !== 'all') throw fail(400, `Unknown view "${view}"`)

  const companyId = toInt(q.companyId, 0)
  if (companyId) rows = rows.filter((t) => t.companyId === companyId)
  const grade = clean(q.grade).toUpperCase()
  if (grade) rows = rows.filter((t) => (t.grade ?? 'UNKNOWN') === grade)
  const country = clean(q.country).toUpperCase()
  if (country) rows = rows.filter((t) => t.countryCode === country)
  const kind = clean(q.kind).toUpperCase()
  if (kind) rows = rows.filter((t) => (t.kind ?? 'EMAIL') === kind)
  const ruleId = clean(q.ruleId)
  if (ruleId === 'MANUAL') rows = rows.filter((t) => !t.ruleId)
  else if (ruleId) rows = rows.filter((t) => t.ruleId === ruleId)
  const overdue = clean(q.overdue)
  if (overdue) {
    const range: Record<string, [number, number]> = { '1-3': [1, 3], '4-7': [4, 7], '8-30': [8, 30], '31+': [31, Number.POSITIVE_INFINITY] }
    const [min, max] = range[overdue] ?? [0, Number.POSITIVE_INFINITY]
    rows = rows.filter((t) => {
      const days = Math.round((d0 - sod(t.dueAt)) / DAY)
      return stateOf(t) === 'PENDING' && days >= min && days <= max
    })
  }
  const date = clean(q.date)
  if (date) {
    const d = new Date(date + 'T00:00:00')
    if (!Number.isNaN(d.getTime())) rows = rows.filter((t) => sod(t.dueAt) === d.getTime())
  }
  const kw = clean(q.keyword).toLowerCase()
  if (kw) {
    rows = rows.filter(
      (t) =>
        t.companyName.toLowerCase().includes(kw) ||
        (t.contact ?? '').toLowerCase().includes(kw) ||
        String(t.id).includes(kw) ||
        t.type.toLowerCase().includes(kw),
    )
  }

  const sort = clean(q.sort) || 'due'
  rows.sort((a, b) => {
    if (sort === 'company') return a.companyName.localeCompare(b.companyName)
    if (sort === '-due') return b.dueAt - a.dueAt
    return a.dueAt - b.dueAt
  })

  const visibleRows = visible(rows)
  const page = paginate(visibleRows.map((t) => taskView(db, t, now)), q.page, q.size, view === 'today' ? 20 : 10)
  return { ...page, stats: statsOf(db, now) }
}

function calendarOf(db: Db, q: Record<string, unknown>, now: number): FollowupCalendar {
  // TBD-26: day boundaries use the browser time zone.
  const month = clean(q.month)
  if (!/^\d{4}-\d{2}$/.test(month)) throw fail(400, 'A month (YYYY-MM) is required')
  const first = new Date(month + '-01T00:00:00')
  if (Number.isNaN(first.getTime())) throw fail(400, `"${month}" is not a valid month`)
  const days: FollowupCalendar['days'] = {}
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  for (let i = 1; i <= daysInMonth; i++) {
    const key = `${month}-${String(i).padStart(2, '0')}`
    days[key] = { open: 0, overdue: 0, completed: 0, paused: 0 }
  }
  for (const t of db.tasks) {
    if (stateOf(t) === 'CANCELLED') continue
    const key = new Date(t.dueAt)
    const k = `${key.getFullYear()}-${String(key.getMonth() + 1).padStart(2, '0')}-${String(key.getDate()).padStart(2, '0')}`
    const cell = days[k]
    if (!cell) continue
    const s = stateOf(t)
    if (s === 'COMPLETED') cell.completed++
    else if (s === 'PAUSED') cell.paused++
    else if (sod(t.dueAt) < sod(now)) cell.overdue++
    else cell.open++
  }
  return { month, days }
}

/** Prototype history synthesis: auto-stops carried no task history — surface them as events. */
function historyOf(db: Db, q: Record<string, unknown>, now: number): { records: FollowupHistoryItem[]; counts: FollowupEventCounts } {
  const items: FollowupHistoryItem[] = []
  for (const t of db.tasks) {
    const c = taskCompany(db, t)
    for (const h of t.history ?? []) {
      items.push({
        at: iso(h.at) ?? '',
        companyId: t.companyId,
        companyName: c?.companyName ?? t.companyName,
        contactName: t.contact ?? null,
        taskId: t.id,
        type: t.type,
        event: h.event,
        detail: h.detail ?? null,
        by: h.by ?? 'System',
      })
    }
    // Synthesize the auto-stop (status change / archive / suppression stopped the task).
    const s = stateOf(t)
    if ((s === 'PAUSED' || s === 'CANCELLED') && t.stopReason && !(t.history ?? []).some((h) => h.event === (s === 'PAUSED' ? 'Paused' : 'Cancelled'))) {
      items.push({
        at: iso(t.stoppedAt) ?? '',
        companyId: t.companyId,
        companyName: c?.companyName ?? t.companyName,
        contactName: t.contact ?? null,
        taskId: t.id,
        type: t.type,
        event: s === 'PAUSED' ? 'Paused' : 'Cancelled',
        detail: t.stopReason,
        by: 'System (auto)',
      })
    }
  }
  const kw = clean(q.keyword).toLowerCase()
  if (kw) {
    for (const x of items.slice()) {
      const hit = x.companyName.toLowerCase().includes(kw) || (x.contactName ?? '').toLowerCase().includes(kw) || x.detail?.toLowerCase().includes(kw) === true
      if (!hit) items.splice(items.indexOf(x), 1)
    }
  }
  const companyId = toInt(q.companyId, 0)
  if (companyId) for (const x of items.slice()) if (x.companyId !== companyId) items.splice(items.indexOf(x), 1)
  const ruleId = clean(q.ruleId)
  if (ruleId === 'MANUAL') {
    for (const x of items.slice()) if (taskByIdSafe(db, x.taskId)?.ruleId) items.splice(items.indexOf(x), 1)
  } else if (ruleId) {
    for (const x of items.slice()) if (taskByIdSafe(db, x.taskId)?.ruleId !== ruleId) items.splice(items.indexOf(x), 1)
  }
  const event = clean(q.event)
  if (event === 'AUTO') {
    for (const x of items.slice()) if (x.by !== 'System (auto)') items.splice(items.indexOf(x), 1)
  } else if (event) {
    for (const x of items.slice()) if (x.event.toLowerCase() !== event.toLowerCase()) items.splice(items.indexOf(x), 1)
  }
  const from = clean(q.from) ? new Date(clean(q.from) + 'T00:00:00').getTime() : null
  const to = clean(q.to) ? new Date(clean(q.to) + 'T23:59:59.999').getTime() : null
  if (from !== null && !Number.isNaN(from)) for (const x of items.slice()) if (new Date(x.at).getTime() < from) items.splice(items.indexOf(x), 1)
  if (to !== null && !Number.isNaN(to)) for (const x of items.slice()) if (new Date(x.at).getTime() > to) items.splice(items.indexOf(x), 1)

  items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
  const counts: FollowupEventCounts = {
    all: items.length,
    created: items.filter((x) => x.event === 'Created').length,
    completed: items.filter((x) => x.event === 'Completed').length,
    rescheduled: items.filter((x) => x.event === 'Rescheduled').length,
    paused: items.filter((x) => x.event === 'Paused').length,
    resumed: items.filter((x) => x.event === 'Resumed').length,
    cancelled: items.filter((x) => x.event === 'Cancelled').length,
    auto: items.filter((x) => x.by === 'System (auto)').length,
  }
  const size = toInt(q.size, 20)
  const page = paginate(items, q.page, size, 20)
  return { ...page, counts }
}

function taskByIdSafe(db: Db, id: number): MockTask | undefined {
  return db.tasks.find((t) => t.id === id)
}

/** Prototype `rulesView`: plan steps with order + usage counts, meta, stop matrix, templates. */
function rulesView(db: Db, now: number): FollowupRulesResponse {
  const sorted = db.followup.rules.slice().sort((a, b) => a.delayDays - b.delayDays)
  const records = sorted.map((r, i) => {
    const tpl = r.templateId ? db.email.templates.find((t) => t.id === r.templateId) : undefined
    return {
      id: r.id,
      name: r.name,
      order: i + 1,
      delayDays: r.delayDays,
      kind: r.kind,
      templateId: r.templateId,
      templateName: tpl?.name ?? null,
      templateEnabled: tpl?.enabled ?? null,
      templateVersion: tpl?.version ?? null,
      enabled: r.enabled,
      openTasks: db.tasks.filter((t) => t.ruleId === r.id && stateOf(t) === 'PENDING').length,
      completedTasks: db.tasks.filter((t) => t.ruleId === r.id && stateOf(t) === 'COMPLETED').length,
      createdAt: iso(r.createdAt),
      updatedAt: iso(r.updatedAt),
      version: r.version,
    }
  })
  return {
    records,
    version: db.followup.meta.version,
    updatedAt: iso(db.followup.meta.updatedAt),
    history: db.followup.meta.history.slice(-20).reverse().map((h) => ({ at: iso(h.at), event: h.event, detail: h.detail ?? null })),
    stopConditions: STOP_MATRIX,
    templates: db.email.templates.filter((t) => t.enabled).map((t) => ({ id: t.id, name: t.name, category: t.category, version: t.version })),
    today: iso(sod(now)),
  }
}

function bumpPlan(db: Db, event: string, detail: string, at: number): void {
  db.followup.meta.version++
  db.followup.meta.updatedAt = at
  db.followup.meta.history.push({ at, event, detail })
}

/** Bump every rule's version marker so concurrent edits conflict (prototype `bumpRules`). */
function bumpAllRules(db: Db, event: string, at: number): void {
  for (const r of db.followup.rules) {
    r.version++
    r.updatedAt = at
    r.history.push({ at, event })
  }
}

/** ---------------------------------------------------------------- handlers */

export function registerFollowupHandlers(router: import('../adapter').MockRouter): void {
  const db = () => getMockDb().data

  router.register('GET', /^\/followups$/, (req) => {
    const data = db()
    return ok(listTasks(data, req.query, Date.now()))
  })

  router.register('GET', /^\/followups\/today$/, (req) => {
    const data = db()
    return ok(listTasks(data, { ...req.query, view: 'today' }, Date.now()))
  })

  router.register('GET', /^\/followups\/overdue$/, (req) => {
    const data = db()
    return ok(listTasks(data, { ...req.query, view: 'open' }, Date.now()))
  })

  router.register('GET', /^\/followups\/calendar$/, (req) => {
    const data = db()
    return ok(calendarOf(data, req.query, Date.now()))
  })

  router.register('GET', /^\/followup-history$/, (req) => {
    const data = db()
    return ok(historyOf(data, req.query, Date.now()))
  })

  router.register('GET', /^\/followup-rules$/, () => {
    const data = db()
    return ok(rulesView(data, Date.now()))
  })

  router.register('POST', /^\/followup-rules$/, (req) => {
    const data = db()
    const p = payload(req)
    const now = Date.now()
    const name = one(p.name)
    if (!name) throw fail(400, 'A step name is required')
    if (name.length > 80) throw fail(400, 'The step name is limited to 80 characters')
    const delayDays = toInt(p.delayDays, NaN)
    if (!Number.isInteger(delayDays) || delayDays < 0 || delayDays > 365) {
      throw fail(400, 'delayDays must be an integer between 0 and 365')
    }
    if (data.followup.rules.some((r) => r.delayDays === delayDays)) {
      throw fail(409, `Another step already uses Day ${delayDays} — day offsets must stay unique`)
    }
    if (data.followup.rules.length >= 12) throw fail(409, 'The plan is limited to 12 steps')
    const kind = clean(p.kind) || 'EMAIL'
    if (kind !== 'EMAIL' && kind !== 'CALL' && kind !== 'TASK') throw fail(400, `Unknown step kind "${kind}"`)
    let templateId: number | null = toInt(p.templateId, 0) || null
    if (kind === 'EMAIL') {
      const tpl = templateId ? data.email.templates.find((t) => t.id === templateId) : undefined
      if (!tpl || !tpl.enabled) throw fail(400, 'An email step needs an enabled template')
    } else {
      templateId = null
    }
    const rule: MockFollowupRule = {
      id: `FR-${data.followup.rules.length + 1}-${now % 10000}`,
      name,
      delayDays,
      templateId,
      kind,
      enabled: p.enabled !== false,
      createdAt: now,
      updatedAt: now,
      version: 1,
      history: [{ at: now, event: 'Created', detail: `v1 · ${name}` }],
    }
    data.followup.rules.push(rule)
    bumpPlan(data, 'Step added', `${rule.name} (Day ${delayDays})`, now)
    bumpAllRules(data, `Step added: ${rule.name}`, now)
    getMockDb().bump()
    return ok(rulesView(data, now), `Step "${name}" added`)
  })

  router.register('PUT', /^\/followup-rules\/([^/]+)$/, (req) => {
    const data = db()
    const p = payload(req)
    const now = Date.now()
    const rule = data.followup.rules.find((r) => r.id === decodeURIComponent(req.params[0]))
    if (!rule) throw fail(404, `Plan step "${req.params[0]}" not found`)
    const clientVersion = toInt(p.version, rule.version)
    if (clientVersion !== rule.version) {
      throw fail(409, `The plan was changed (now v${rule.version}) — reload and try again`)
    }
    const changes: string[] = []
    const name = one(p.name)
    if (name && name !== rule.name) {
      if (name.length > 80) throw fail(400, 'The step name is limited to 80 characters')
      changes.push(`name → "${name}"`)
      rule.name = name
    }
    if (p.delayDays !== undefined) {
      const delayDays = toInt(p.delayDays, NaN)
      if (!Number.isInteger(delayDays) || delayDays < 0 || delayDays > 365) {
        throw fail(400, 'delayDays must be an integer between 0 and 365')
      }
      if (data.followup.rules.some((r) => r !== rule && r.delayDays === delayDays)) {
        throw fail(409, `Another step already uses Day ${delayDays} — day offsets must stay unique`)
      }
      // Prototype guard: the Day 0 anchor step cannot move (it is the first send).
      if (rule.delayDays === 0 && delayDays !== 0) {
        throw fail(400, 'The Day 0 step cannot be moved — it anchors the plan to the first send')
      }
      if (delayDays !== rule.delayDays) {
        changes.push(`day ${rule.delayDays} → ${delayDays}`)
        rule.delayDays = delayDays
      }
    }
    if (p.kind !== undefined) {
      const kind = clean(p.kind)
      if (kind !== 'EMAIL' && kind !== 'CALL' && kind !== 'TASK') throw fail(400, `Unknown step kind "${kind}"`)
      if (kind !== rule.kind) {
        if (rule.kind === 'EMAIL' && data.tasks.some((t) => t.ruleId === rule.id && (!t.state || t.state === 'PENDING'))) {
          throw fail(409, 'The step has open email tasks — complete or reschedule them first')
        }
        changes.push(`kind → ${kind}`)
        rule.kind = kind
        if (kind !== 'EMAIL') rule.templateId = null
      }
    }
    if (p.templateId !== undefined) {
      const templateId = toInt(p.templateId, 0) || null
      if (rule.kind === 'EMAIL') {
        const tpl = templateId ? data.email.templates.find((t) => t.id === templateId) : undefined
        if (!tpl || !tpl.enabled) throw fail(400, 'An email step needs an enabled template')
        if (templateId !== rule.templateId) {
          changes.push(`template → "${tpl?.name ?? '—'}"`)
          rule.templateId = templateId
        }
      }
    }
    if (p.enabled !== undefined) {
      const enabled = p.enabled !== false
      if (enabled !== rule.enabled) {
        changes.push(enabled ? 'enabled' : 'disabled')
        rule.enabled = enabled
      }
    }
    if (!changes.length) return ok(rulesView(data, now), 'Nothing to change')
    rule.version++
    rule.updatedAt = now
    rule.history.push({ at: now, event: 'Updated', detail: `v${rule.version} · ${changes.join(', ')}` })
    bumpPlan(data, 'Step updated', `${rule.name}: ${changes.join(', ')}`, now)
    bumpAllRules(data, `Step updated: ${rule.name}`, now)
    // #36: open tasks keep their due date — the change only affects newly generated tasks.
    const openTasksKept = data.tasks.filter((t) => t.ruleId === rule.id && stateOf(t) === 'PENDING').length
    getMockDb().bump()
    return ok({ ...rulesView(data, now), openTasksKept }, 'Step saved')
  })

  router.register('DELETE', /^\/followup-rules\/([^/]+)$/, (req) => {
    const data = db()
    const now = Date.now()
    const rule = data.followup.rules.find((r) => r.id === decodeURIComponent(req.params[0]))
    if (!rule) throw fail(404, `Plan step "${req.params[0]}" not found`)
    if (rule.delayDays === 0) throw fail(400, 'The Day 0 step cannot be deleted — disable it instead')
    const openTasks = data.tasks.filter((t) => t.ruleId === rule.id && stateOf(t) === 'PENDING').length
    if (openTasks > 0) {
      // Prototype: a step with open tasks is kept and disabled, not deleted.
      if (rule.enabled) {
        rule.enabled = false
        rule.version++
        rule.updatedAt = now
        rule.history.push({ at: now, event: 'Disabled', detail: `v${rule.version} · has ${openTasks} open task(s)` })
        bumpPlan(data, 'Step disabled', `${rule.name} (has open tasks)`, now)
        bumpAllRules(data, `Step disabled: ${rule.name}`, now)
        getMockDb().bump()
        return ok({ ...rulesView(data, now), disabled: true, deleted: false, openTasksKept: openTasks }, `"${rule.name}" has open tasks — it was disabled instead`)
      }
      return ok({ ...rulesView(data, now), disabled: true, deleted: false, openTasksKept: openTasks }, `"${rule.name}" already is disabled and still has open tasks`)
    }
    data.followup.rules = data.followup.rules.filter((r) => r !== rule)
    bumpPlan(data, 'Step deleted', rule.name, now)
    bumpAllRules(data, `Step deleted: ${rule.name}`, now)
    getMockDb().bump()
    return ok(rulesView(data, now), `Step "${rule.name}" deleted`)
  })

  router.register('POST', /^\/followups$/, (req) => {
    const data = db()
    const p = payload(req)
    const now = Date.now()
    const companyId = toInt(p.companyId, 0)
    if (!companyId) throw fail(400, 'A company is required')
    const c = data.companies.find((x) => x.id === companyId)
    if (!c) throw fail(404, `Company #${companyId} not found`)
    if (c.archivedAt) throw fail(409, 'The company is archived — restore it first')
    if (c.leadStatus === 'DO_NOT_CONTACT') throw fail(409, 'The company is DO_NOT_CONTACT — follow-up tasks are blocked (EMAIL-FLOW §12)')
    const kind = clean(p.kind) || 'EMAIL'
    const ruleId = clean(p.ruleId)
    if (kind === 'EMAIL' && (ruleId ? STOP_STATUS.has(c.leadStatus) : false)) {
      throw fail(409, `Lead status is ${c.leadStatus} — create a call or task instead (TBD-12/18)`)
    }
    const rule = ruleId ? data.followup.rules.find((r) => r.id === ruleId) : undefined
    if (rule && duplicateOpen(data, c, rule)) {
      throw fail(409, `An open "${rule.name}" task already exists for this company`)
    }
    const t = createTask(data, c, p, now)
    if (kind === 'EMAIL' && ruleId) {
      const blockers = blockersOf(data, t)
      if (blockers.length) {
        data.tasks = data.tasks.filter((x) => x !== t)
        throw fail(409, 'This task cannot run yet', { blockers })
      }
    }
    return ok(taskFull(data, t, now), 'Follow-up task created')
  })

  router.register('GET', /^\/followups\/(\d+)$/, (req) => {
    const data = db()
    return ok(taskFull(data, taskById(data, req.params[0]), Date.now()))
  })

  router.register('PUT', /^\/followups\/(\d+)$/, (req) => {
    const data = db()
    const p = payload(req)
    const now = Date.now()
    const t = taskById(data, req.params[0])
    const s = stateOf(t)
    if (s === 'COMPLETED' || s === 'CANCELLED') throw fail(409, `The task is already ${s.toLowerCase()}`)
    if (p.dueAt !== undefined) {
      const due = parseDue(p.dueAt, now)
      if (sod(due) === sod(t.dueAt)) throw fail(422, 'The task is already due on that day')
      const postpone = Math.round((sod(due) - sod(t.dueAt)) / DAY)
      const reason = one(p.reason)
      if (postpone > 14 && reason.length < 3) {
        throw fail(422, 'Postponing more than 14 days needs a reason (at least 3 characters) (#38)')
      }
      const from = t.dueAt
      t.dueAt = due
      addTaskHistory(t, now, 'Rescheduled', `${new Date(from).toISOString().slice(0, 10)} → ${new Date(due).toISOString().slice(0, 10)}${reason ? ` · ${reason}` : ''}`)
      activity(data, t, 'Follow-up rescheduled', t.type)
      syncCompanyPointer(data, t.companyId)
      getMockDb().bump()
    }
    if (p.note !== undefined && stateOf(t) === 'PENDING') {
      const note = one(p.note)
      if (t.ruleId && note && note !== (t.note ?? '')) throw fail(400, 'Only manual tasks can carry a free-form note')
      t.note = note || null
    }
    return ok(taskFull(data, t, now), 'Task updated')
  })

  router.register('POST', /^\/followups\/(\d+)\/complete$/, (req) => {
    const data = db()
    const p = payload(req)
    const now = Date.now()
    const t = taskById(data, req.params[0])
    const s = stateOf(t)
    if (s === 'COMPLETED') throw fail(409, 'The task is already completed')
    if (s === 'CANCELLED') throw fail(409, 'The task was cancelled — it cannot be completed')
    if (s === 'PAUSED') throw fail(409, 'The task is paused — resume it first')
    const outcome = clean(p.outcome)
    if (!OUTCOMES.includes(outcome as (typeof OUTCOMES)[number])) {
      throw fail(400, `An outcome is required (one of ${OUTCOMES.join(', ')})`)
    }
    const c = taskCompany(data, t)
    if (!c) throw fail(404, 'Company record not found')
    if (outcome === 'EMAIL_SENT') {
      const job = acceptedJobOf(data, t)
      if (!job) throw fail(409, 'EMAIL_SENT needs an SMTP accepted send job for this task — send the email from the composer first')
    }
    const note = one(p.note)
    if ((outcome === 'HANDLED_OUTSIDE' || outcome === 'OTHER') && note.length < 3) {
      throw fail(400, 'HANDLED_OUTSIDE / OTHER need a short note explaining what happened (at least 3 characters)')
    }
    t.outcome = outcome as (typeof OUTCOMES)[number]
    t.state = 'COMPLETED'
    t.completedAt = now
    const job = acceptedJobOf(data, t)
    t.jobId = job?.id ?? t.jobId ?? null
    t.emailId = job?.emailId ?? t.emailId ?? null
    addTaskHistory(t, now, 'Completed', `${outcome}${note ? ` · ${note}` : ''}`)
    activity(data, t, 'Follow-up completed', `${t.type} · ${outcome}`)
    // Next step: skipped when the company blocks it or the step already has an open task.
    let next: MockTask | null = null
    if (clean(p.scheduleNext) !== 'false' && p.scheduleNext !== false) {
      next = scheduleNext(data, c, t, now)
      if (next) addTaskHistory(t, now, 'Next step scheduled', `${next.type} · due ${new Date(next.dueAt).toISOString().slice(0, 10)}`, 'System')
    }
    syncCompanyPointer(data, t.companyId)
    getMockDb().bump()
    return ok({ task: taskFull(data, t, now), next: next ? taskView(data, next, now) : null }, 'Task completed')
  })

  router.register('POST', /^\/followups\/(\d+)\/pause$/, (req) => {
    const data = db()
    const p = payload(req)
    const now = Date.now()
    const t = taskById(data, req.params[0])
    const s = stateOf(t)
    if (s === 'PAUSED') throw fail(409, 'The task is already paused')
    if (s !== 'PENDING') throw fail(409, `Only open tasks can be paused (current: ${(s ?? 'PENDING').toLowerCase()})`)
    const reason = one(p.reason)
    if (reason.length < 3) throw fail(400, 'A reason is required to pause a task (at least 3 characters)')
    t.state = 'PAUSED'
    t.stopReason = `Manual pause — ${reason}`
    t.stoppedAt = now
    addTaskHistory(t, now, 'Paused', reason)
    activity(data, t, 'Follow-up paused', reason)
    syncCompanyPointer(data, t.companyId)
    getMockDb().bump()
    return ok(taskFull(data, t, now), 'Task paused')
  })

  router.register('POST', /^\/followups\/(\d+)\/resume$/, (req) => {
    const data = db()
    const now = Date.now()
    const t = taskById(data, req.params[0])
    if (stateOf(t) !== 'PAUSED') throw fail(409, 'Only paused tasks can be resumed')
    const c = taskCompany(data, t)
    if (!c) throw fail(404, 'Company record not found')
    // Resume re-checks every stop condition; suppression entries are never cleared by a resume.
    const blockers = blockersOf(data, t)
    if (blockers.length) throw fail(409, 'The task cannot be resumed yet', { blockers })
    t.state = 'PENDING'
    const wasStop = t.stopReason
    t.stopReason = null
    t.stoppedAt = null
    // #37: an overdue paused task resumes to today (TBD-26).
    let moved = false
    if (t.dueAt < sod(now)) {
      t.dueAt = sod(now) + 10 * 60 * 60 * 1000
      moved = true
    }
    addTaskHistory(t, now, 'Resumed', `${wasStop ?? ''}${moved ? ' · due moved to today (TBD-26)' : ''}`)
    activity(data, t, 'Follow-up resumed', wasStop ?? undefined)
    syncCompanyPointer(data, t.companyId)
    getMockDb().bump()
    return ok(taskFull(data, t, now), moved ? 'Task resumed — the due date moved to today' : 'Task resumed')
  })

  router.register('POST', /^\/followups\/(\d+)\/cancel$/, (req) => {
    const data = db()
    const p = payload(req)
    const now = Date.now()
    const t = taskById(data, req.params[0])
    const s = stateOf(t)
    if (s === 'CANCELLED') throw fail(409, 'The task is already cancelled')
    if (s === 'COMPLETED') throw fail(409, 'The task is completed — it stays completed')
    const reason = one(p.reason)
    if (reason.length < 3) throw fail(400, 'A reason is required to cancel a task (at least 3 characters)')
    t.state = 'CANCELLED'
    t.stopReason = `Manual cancel — ${reason}`
    t.stoppedAt = now
    addTaskHistory(t, now, 'Cancelled', reason)
    activity(data, t, 'Follow-up cancelled', reason)
    syncCompanyPointer(data, t.companyId)
    getMockDb().bump()
    return ok(taskFull(data, t, now), 'Task cancelled')
  })

  router.register('POST', /^\/followups\/bulk$/, (req) => {
    const data = db()
    const p = payload(req)
    const now = Date.now()
    const ids = Array.isArray(p.ids) ? p.ids.map((x) => toInt(x, 0)).filter(Boolean) : []
    const action = clean(p.action)
    if (!ids.length) throw fail(400, 'Select at least one task')
    if (ids.length > 200) throw fail(400, 'Bulk actions are limited to 200 tasks at a time')
    if (action !== 'reschedule' && action !== 'pause') throw fail(400, 'Bulk supports reschedule and pause')
    const due = action === 'reschedule' ? parseDue(p.dueAt, now) : 0
    const reason = one(p.reason)
    if (action === 'pause' && reason.length < 3) throw fail(400, 'A reason is required to pause tasks (at least 3 characters)')
    let done = 0
    const failed: BulkResult['failed'] = []
    for (const id of ids) {
      try {
        const t = taskById(data, String(id))
        const s = stateOf(t)
        if (action === 'reschedule') {
          if (s !== 'PENDING') throw fail(409, `Only open tasks can be rescheduled (current: ${(s ?? 'PENDING').toLowerCase()})`)
          if (sod(due) === sod(t.dueAt)) throw fail(422, 'Already due on that day')
          const postpone = Math.round((sod(due) - sod(t.dueAt)) / DAY)
          if (postpone > 14 && reason.length < 3) throw fail(422, 'Postponing more than 14 days needs a reason')
          const from = t.dueAt
          t.dueAt = due
          addTaskHistory(t, now, 'Rescheduled', `${new Date(from).toISOString().slice(0, 10)} → ${new Date(due).toISOString().slice(0, 10)}`)
          activity(data, t, 'Follow-up rescheduled', t.type)
        } else {
          if (s !== 'PENDING') throw fail(409, `Only open tasks can be paused (current: ${(s ?? 'PENDING').toLowerCase()})`)
          t.state = 'PAUSED'
          t.stopReason = `Manual pause — ${reason}`
          t.stoppedAt = now
          addTaskHistory(t, now, 'Paused', reason)
          activity(data, t, 'Follow-up paused', reason)
        }
        syncCompanyPointer(data, t.companyId)
        done++
      } catch (e) {
        const status = typeof e === 'object' && e !== null && 'status' in e ? (e as { status: number }).status : 400
        const message = e instanceof Error ? e.message : 'Failed'
        failed.push({ id, status, message })
      }
    }
    getMockDb().bump()
    const res: RescheduleResult = { done, failed }
    return ok(res, `${done} task(s) ${action === 'pause' ? 'paused' : 'rescheduled'}${failed.length ? `, ${failed.length} failed` : ''}`)
  })

  // T14 hook: an email accepted by SMTP auto-completes its follow-up task and schedules the next
  // step (prototype `M.onEmailAccepted`). Fires once per job because acceptance happens once.
  onEmailAccepted((j, e) => {
    if (!j.followupTaskId) return
    const d = db()
    const t = d.tasks.find((x) => x.id === j.followupTaskId)
    if (!t || stateOf(t) !== 'PENDING') return
    const c = taskCompany(d, t)
    if (!c) return
    const now = e.at
    t.state = 'COMPLETED'
    t.outcome = 'EMAIL_SENT'
    t.completedAt = now
    t.jobId = j.id
    t.emailId = e.id
    addTaskHistory(t, now, 'Completed', `Email accepted by SMTP (${j.messageId || `JOB-${j.id}`})`, 'System')
    activity(d, t, 'Follow-up completed', `${t.type} · EMAIL_SENT`, now)
    const next = scheduleNext(d, c, t, now)
    if (next) addTaskHistory(t, now, 'Next step scheduled', `${next.type} · due ${new Date(next.dueAt).toISOString().slice(0, 10)}`, 'System')
    syncCompanyPointer(d, t.companyId)
    getMockDb().markDirty()
  })
}
