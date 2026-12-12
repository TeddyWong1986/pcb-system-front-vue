/**
 * Email mock handlers - T12 (Email Accounts / Email Templates / EmailComposer) +
 * T13 (Campaigns / Sent Emails / Inbox / Suppression List + the sending worker).
 *
 * Behaviour mirrors the prototype `ui/prototype/assets/mock-email.js` (connection tests, the
 * sending worker and inbox synchronisation are simulated - no real mail server is contacted) and
 * the prototype email pages (`pages-email.js`).
 *
 * Deviations from the prototype, all conservative:
 * - `usedByRules` is always `[]`: the Vue mock has no follow-up-rule data.
 * - Seeded send jobs never report `replied`: core inbound emails carry no contactId, so the
 *   prototype's reply match cannot succeed on seed data.
 * - AI analysis is rule-based (`analyzeText`); no LLM is called (AI Configuration stays TBD).
 */
import type { MockRouter, MockRequest } from '../adapter'
import type {
  Association,
  Campaign,
  CampaignCheckResult,
  CampaignCheckRow,
  CampaignStats,
  EmailAccountView,
  EmailTemplateView,
  EmailPreviewResult,
  InboundKind,
  InboxAnalysis,
  InboxMessage,
  InboxStats,
  PrecheckCheck,
  PrecheckResult,
  SendJob,
  SendJobStats,
  SuppressionItem,
  SuppressionReason,
  SuppressionStats,
} from '@/types'
import type {
  MockCompany,
  MockContact,
  MockData,
  MockEmail,
  MockEmailAccount,
  MockEmailCampaign,
  MockEmailTemplate,
  MockInboundEmail,
  MockOutboundEmail,
  MockSendJob,
  MockSuppression,
  MockSync,
  MockTask,
} from '../types'
import { getMockDb } from '../db'
import { DAY, clean, fail, ok, paginate, sod, toInt } from '../util'
import { addActivity, anyCompany, applyStatus, isEmail } from '../crm'
import { VARS, render, varsIn } from '../seed/email'
import { visible } from '../state'

const CATEGORIES = [
  'First Outreach',
  'Follow-up',
  'Product Introduction',
  'PCB Capability Introduction',
  'Quotation',
  'Customer Reply',
] as const

/** SMTP/IMAP hosts are host names, never IPs or private names (prototype `HOST`). */
const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i
const UNSAFE_HOST = /^\d{1,3}(\.\d{1,3}){3}$|^localhost$|\.(local|internal|lan)$/i

type Db = MockData

/** Narrow the email union (inbound rows carry inbox fields, outbound rows carry the SMTP result). */
const isInbound = (e: MockEmail): e is MockInboundEmail => e.direction === 'INBOUND'
const isOutbound = (e: MockEmail): e is MockOutboundEmail => e.direction === 'OUTBOUND'

/** Merge query + body into one flat payload (prototype `payload(req)`). */
function payload(req: MockRequest): Record<string, unknown> {
  return { ...req.query, ...(typeof req.body === 'object' && req.body !== null ? req.body : {}) }
}

/** Free text as the prototype stores it (single line, control characters removed). */
function one(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim() : ''
}

/** Multi-line body text (keeps newlines, drops control characters). */
function text(value: unknown): string {
  return typeof value === 'string'
    ? value.replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F]/g, '').trim()
    : ''
}

function iso(at: number | null | undefined): string | null {
  return at ? new Date(at).toISOString() : null
}

function acct(db: Db, id: unknown): MockEmailAccount | undefined {
  const n = toInt(id, NaN)
  return db.email.accounts.find((a) => a.id === n)
}

function contactOf(db: Db, id: unknown): MockContact | undefined {
  if (id === null || id === undefined || id === '') return undefined
  const key = String(id)
  return db.crm.contacts.find((x) => x.id === key)
}

/** Prototype `sentToday(a)` - accepted / unknown / sending jobs since local midnight. */
function sentToday(a: MockEmailAccount, db: Db): number {
  const d0 = sod(Date.now())
  return db.email.jobs.filter(
    (j) =>
      j.accountId === a.id &&
      (j.status === 'ACCEPTED' || j.status === 'UNKNOWN' || j.status === 'SENDING') &&
      (j.finishedAt ?? 0) >= d0,
  ).length
}

/** Prototype `suppressionFor`. */
function suppressionFor(db: Db, email: string | null | undefined) {
  if (!email) return null
  const e = email.toLowerCase()
  const d = e.split('@')[1]
  return (
    db.email.suppressions.find(
      (s) =>
        s.active !== false &&
        ((s.type === 'EMAIL' && s.value === e) ||
          (s.type === 'DOMAIN' && (d === s.value || d.endsWith('.' + s.value)))),
    ) ?? null
  )
}

/** Prototype `acView` - mock record to view type. */
function acView(a: MockEmailAccount, db: Db): EmailAccountView {
  return {
    id: String(a.id),
    accountName: a.name,
    emailAddress: a.email,
    senderName: a.senderName,
    smtpHost: a.smtpHost,
    smtpPort: a.smtpPort,
    smtpSecurity: a.smtpSecurity,
    smtpUser: a.smtpUser,
    imapHost: a.imapHost,
    imapPort: a.imapPort,
    imapSecurity: a.imapSecurity,
    imapUser: a.imapUser,
    username: a.smtpUser,
    dailyLimit: a.dailyLimit,
    sentToday: sentToday(a, db),
    smtpStatus: a.smtpStatus,
    imapStatus: a.imapStatus,
    enabled: a.enabled,
    lastSyncAt: iso(a.lastSyncAt),
    createdAt: iso(a.createdAt) ?? new Date(0).toISOString(),
    credentialHint: a.credentialHint,
    smtpMessage: a.smtpMessage,
    imapMessage: a.imapMessage,
    authType: a.authType,
    lastTestAt: a.lastTestAt,
    queued: db.email.jobs.filter((j) => j.accountId === a.id && j.status === 'QUEUED').length,
    checkpoint: a.checkpoint ? { ...a.checkpoint } : null,
  }
}

/** Prototype `tplView`. */
function tplView(t: MockEmailTemplate, db: Db): EmailTemplateView {
  const usedByCampaigns = db.email.campaigns
    .filter((c) => c.templateId === t.id && c.status !== 'COMPLETED' && c.status !== 'CANCELLED')
    .map((c) => c.id)
  return {
    id: String(t.id),
    templateName: t.name,
    category: t.category as EmailTemplateView['category'],
    language: t.language,
    subject: t.subject,
    body: t.body,
    variables: [...new Set([...varsIn(t.subject), ...varsIn(t.body)])],
    enabled: t.enabled,
    createdAt: iso(t.createdAt) ?? new Date(0).toISOString(),
    updatedAt: iso(t.updatedAt) ?? new Date(0).toISOString(),
    version: t.version,
    history: t.history.map((h) => ({ ...h })),
    usedByCampaigns,
    // DECISION: prototype also counts follow-up rules; the Vue mock has no rule data (T13).
    usedByRules: [],
  }
}

/** Prototype `jobView` (fields the composer and Sent Emails surface consume). */
export function jobView(j: MockSendJob, db: Db): SendJob {
  const account = acct(db, j.accountId)
  const contact = contactOf(db, j.contactId)
  const company = contact ? anyCompany(db, contact.companyId) : undefined
  const reply = db.emails.find(
    (e) =>
      isInbound(e) &&
      e.companyId === j.companyId &&
      (!e.kind || e.kind === 'REPLY') &&
      (!contact || !e.contactId || e.contactId === contact.id) &&
      e.at > (j.finishedAt ?? Infinity),
  )
  const bouncedRecord = db.emails.find(
    (e) => isOutbound(e) && e.jobId === j.id && e.bounced,
  )
  const campaign = j.campaignId ? db.email.campaigns.find((c) => c.id === j.campaignId) : undefined
  return {
    id: String(j.id),
    campaignId: j.campaignId == null ? null : String(j.campaignId),
    accountId: j.accountId,
    companyId: j.companyId,
    contactId: j.contactId,
    to: j.to,
    subject: j.subject,
    body: j.body,
    templateId: j.templateId,
    templateVersion: j.templateVersion,
    aiGenerated: j.aiGenerated,
    approvedAt: j.approvedAt,
    approvedBy: j.approvedBy,
    approvalNote: j.approvalNote,
    scheduleAt: j.scheduleAt,
    createdAt: j.createdAt,
    status: j.status as SendJob['status'],
    messageId: j.messageId,
    replyToEmailId: j.replyToEmailId,
    replyToMessageId: j.replyToMessageId,
    followupTaskId: j.followupTaskId,
    checks: (j.checks as SendJob['checks']) ?? null,
    idempotencyKey: j.idempotencyKey,
    events: (j.events as SendJob['events']) ?? [],
    companyName: company?.companyName ?? null,
    contactName: contact?.fullName ?? null,
    accountEmail: account?.email ?? null,
    campaignName: campaign?.name ?? null,
    replied: !!reply,
    replyId: reply?.id ?? null,
    bounced: !!bouncedRecord,
    sentAt: j.finishedAt ?? null,
    error: j.error ?? null,
    permanent: !!j.permanent,
    reconcile: j.reconcile ?? null,
    workerChecks: (j.workerChecks as SendJob['workerChecks']) ?? null,
    emailId: j.emailId ?? null,
  }
}

/** Prototype `campView` - campaign roll-up used by the Campaigns page. */
export function campView(cp: MockEmailCampaign, db: Db): Campaign {
  const tpl = cp.templateId ? db.email.templates.find((t) => t.id === cp.templateId) : undefined
  const a = acct(db, cp.accountId)
  const targets = cp.targets ?? []
  const statusOf = (t: { status: string }): string => t.status
  const accepted = targets.filter((t) => statusOf(t) === 'ACCEPTED').length
  const failed = targets.filter((t) => statusOf(t) === 'FAILED').length
  const unknown = targets.filter((t) => statusOf(t) === 'UNKNOWN').length
  const blocked = targets.filter((t) => statusOf(t) === 'BLOCKED').length
  const queued = targets.filter((t) => ['QUEUED', 'SENDING'].includes(statusOf(t))).length
  const paused = targets.filter((t) => statusOf(t) === 'PAUSED').length
  const cancelled = targets.filter((t) => statusOf(t) === 'CANCELLED').length
  const sentEmails = db.emails.filter(
    (e): e is MockInboundEmail =>
      isInbound(e) &&
      (!e.kind || e.kind === 'REPLY') &&
      targets.some((t) => t.companyId === e.companyId && (!t.contactId || !e.contactId || e.contactId === t.contactId)),
  )
  const replies = targets.filter((t) => {
    const job = db.email.jobs.find((j) => j.id === t.jobId)
    if (!job) return false
    return sentEmails.some(
      (e) => e.companyId === t.companyId && e.at > (job.finishedAt ?? 0) && (!t.contactId || !e.contactId || e.contactId === t.contactId),
    )
  }).length
  return {
    id: String(cp.id),
    name: cp.name,
    targetLeads: targets.length,
    templateId: cp.templateId,
    templateName: tpl?.name ?? null,
    templateVersion: tpl?.version ?? null,
    templateCurrentVersion: tpl?.version ?? null,
    accountId: cp.accountId,
    accountName: a?.name ?? null,
    accountEmail: a?.email ?? null,
    sentCount: accepted + failed + unknown,
    replyCount: replies,
    replyRate: accepted ? (replies / accepted) * 100 : 0,
    status: cp.status as Campaign['status'],
    scheduledAt: iso(cp.scheduleAt),
    createdAt: iso(cp.createdAt) ?? new Date(0).toISOString(),
    accepted,
    failed,
    unknown,
    blocked,
    queued,
    paused,
    cancelled,
    replies,
    startedAt: iso(cp.startedAt),
    pausedAt: iso(cp.pausedAt),
    completedAt: iso(cp.completedAt),
    approvedAt: iso(cp.approvedAt),
    approvedBy: cp.approvedBy,
  }
}

/** Prototype `inView` - one inbox row. */
export function inView(e: MockInboundEmail, db: Db): InboxMessage {
  const c = e.companyId ? anyCompany(db, e.companyId) : undefined
  const x = e.contactId ? contactOf(db, e.contactId) : undefined
  const a = e.accountId ? acct(db, e.accountId) : undefined
  const kind = (e.kind ?? 'REPLY') as InboundKind
  const preview = (one(e.body || '')).replace(/^\[DEMO\] /, '').slice(0, 110)
  return {
    id: String(e.id),
    accountId: e.accountId ?? null,
    accountName: a?.name ?? null,
    fromName: null,
    fromEmail: e.from ?? '',
    to: e.to ?? null,
    companyId: e.companyId || null,
    companyName: c?.companyName ?? null,
    contactId: e.contactId ?? null,
    contactName: x?.fullName ?? null,
    subject: e.subject ?? '',
    preview,
    body: e.body ?? '',
    receivedAt: iso(e.at) ?? new Date(0).toISOString(),
    at: e.at,
    isRead: !!e.read,
    handled: !!e.handled,
    handledAt: e.handledAt ? iso(e.handledAt) : null,
    handledNote: e.handledNote ?? null,
    kind,
    association: (e.association ?? (e.companyId ? 'MATCHED' : 'UNMATCHED')) as Association,
    matchedBy: e.matchedBy ?? null,
    inReplyTo: e.inReplyTo ?? null,
    messageId: e.messageId ?? null,
    hasAnalysis: !!e.analysis,
    rfqId: e.rfqId ?? null,
    suppressed: x ? !!suppressionFor(db, x.email) : false,
    suppressedReason: x && suppressionFor(db, x.email) ? suppressionFor(db, x.email)!.reason : null,
  }
}

/** Prototype `ctxFor`. */
function ctxFor(
  c: MockCompany | undefined,
  x: MockContact | undefined,
  a: MockEmailAccount | undefined,
): Record<string, string | null> {
  return {
    company_name: c?.companyName ?? null,
    contact_name: x?.fullName ?? null,
    product_name: 'PCB / PCBA',
    sender_name: a?.senderName ?? null,
    company_website: c?.website ?? null,
  }
}

// --------------------------------------------------------------------------- precheck

interface PrecheckInput {
  accountId?: unknown
  companyId?: unknown
  contactId?: unknown
  to?: unknown
  subject?: unknown
  body?: unknown
  replyToEmailId?: unknown
  excludeJobId?: unknown
  worker?: boolean
}

/** Prototype `precheck` - the nine pre-send checks (EMAIL-FLOW 3). */
export function precheck(db: Db, q: PrecheckInput): PrecheckResult {
  const checks: PrecheckCheck[] = []
  const add = (key: string, label: string, state: PrecheckCheck['state'], message: string): void => {
    checks.push({ key, label, state, message })
  }
  const a = acct(db, q.accountId)
  const c = q.companyId ? anyCompany(db, q.companyId as number) : undefined
  const x = contactOf(db, q.contactId)
  const rcpt = String(q.to || x?.email || '').toLowerCase()
  const replyTo = q.replyToEmailId ? String(q.replyToEmailId) : null

  // 1. sending account
  if (!a) add('account', 'Sending account', 'block', 'Select a sending account')
  else if (!a.enabled) add('account', 'Sending account', 'block', `${a.email} is disabled`)
  else if (a.smtpStatus !== 'CONNECTED') {
    add('account', 'Sending account', 'block', `${a.email}: SMTP ${a.smtpStatus.replace('_', ' ').toLowerCase()} - test SMTP in Email Accounts`)
  } else add('account', 'Sending account', 'ok', `${a.email} - SMTP connected (demo)`)

  // 2. daily limit (TBD-17: day boundary and counting rules are not frozen)
  if (a) {
    const n = sentToday(a, db)
    const queued = q.worker
      ? 0
      : db.email.jobs.filter(
          (j) =>
            j.accountId === a.id &&
            j.status === 'QUEUED' &&
            sod(j.scheduleAt) === sod(Date.now()) &&
            j.id !== q.excludeJobId,
        ).length
    if (n + queued >= a.dailyLimit) {
      add('limit', 'Daily limit', 'block', `${n} sent + ${queued} queued today of ${a.dailyLimit} - limit reached (day boundary & counting TBD-17)`)
    } else add('limit', 'Daily limit', 'ok', `${n} sent + ${queued} queued today of ${a.dailyLimit}`)
  }

  // 3. company
  if (!c) {
    add(
      'company',
      'Company',
      'block',
      q.companyId && anyCompany(db, q.companyId as number) ? 'Company is archived' : 'Select an active company',
    )
  } else if (c.leadStatus === 'DO_NOT_CONTACT') {
    add('company', 'Do-not-contact', 'block', 'Company is DO_NOT_CONTACT')
  } else if ((c.leadStatus === 'WON' || c.leadStatus === 'LOST') && !replyTo) {
    add('company', 'Lead status', 'warn', `Company is ${c.leadStatus} - default marketing stopped; make sure this email is not marketing`)
  } else add('company', 'Do-not-contact', 'ok', 'Company is not on the do-not-contact list')

  // 4-6. recipient / suppression / address validity
  if (!rcpt) add('recipient', 'Recipient', 'block', 'Select a recipient with a business email')
  else if (!isEmail(rcpt)) add('recipient', 'Recipient', 'block', `"${rcpt}" is not a valid address`)
  else {
    add('recipient', 'Recipient', 'ok', rcpt)
    const s = suppressionFor(db, rcpt)
    if (s) add('suppression', 'Suppression list', 'block', `${rcpt} is suppressed (${s.reason.toLowerCase()}, ${s.id})`)
    else add('suppression', 'Suppression list', 'ok', 'Not unsubscribed, bounced or suppressed')
    if (x && (x.emailStatus === 'BOUNCED' || x.emailStatus === 'UNSUBSCRIBED' || x.emailStatus === 'INVALID')) {
      add('validity', 'Email validity', 'block', `Contact email is ${x.emailStatus}`)
    } else if (x && x.emailStatus === 'UNVERIFIED') {
      add('validity', 'Email validity', 'warn', 'Address is UNVERIFIED - sending policy TBD-06/11')
    } else add('validity', 'Email validity', 'ok', x ? 'Address VALID' : 'Address format valid')
  }

  // 7. unhandled reply from the same company / contact
  if (c) {
    const pending = db.emails.find(
      (e) =>
        isInbound(e) &&
        (!e.kind || e.kind === 'REPLY') &&
        !e.handled &&
        e.companyId === c.id &&
        (!x || !e.contactId || e.contactId === x.id) &&
        String(e.id) !== replyTo,
    )
    if (pending) {
      add(
        'reply',
        'Unhandled reply',
        'block',
        `Unhandled customer reply #${pending.id} ("${one(pending.subject).slice(0, 40)}") - handle it in Inbox first`,
      )
    } else {
      add('reply', 'Unhandled reply', 'ok', replyTo ? 'Replying to the customer message' : 'No unhandled replies from this contact')
    }
  }

  // 8. duplicate subject to the same recipient within 7 days (window TBD-07)
  const subject = one(q.subject)
  if (rcpt && subject) {
    const since = Date.now() - 7 * DAY
    const dup = db.email.jobs.find(
      (j) =>
        j.id !== q.excludeJobId &&
        j.to === rcpt &&
        one(j.subject).toLowerCase() === subject.toLowerCase() &&
        ['QUEUED', 'SENDING', 'ACCEPTED', 'UNKNOWN', 'PAUSED'].includes(j.status) &&
        (j.finishedAt ?? j.createdAt) >= since,
    )
    if (dup) {
      add(
        'duplicate',
        'Duplicate subject',
        'block',
        `Same subject already ${dup.status.toLowerCase()} to ${rcpt} (${dup.id}) within 7 days (window TBD-07)`,
      )
    } else add('duplicate', 'Duplicate subject', 'ok', 'No identical subject in the last 7 days')
  }

  // 9. content / variables
  const used = [...new Set([...varsIn(String(q.subject ?? '')), ...varsIn(String(q.body ?? ''))])]
  const unknown = used.filter((v) => !VARS.includes(v))
  if (!subject || !text(q.body)) add('content', 'Content', 'block', 'Subject and body are required')
  else if (unknown.length) add('content', 'Content', 'block', `Unknown variable(s): ${unknown.map((v) => `{{${v}}}`).join(', ')}`)
  else if (used.length) add('content', 'Content', 'block', `Unresolved variable(s): ${used.map((v) => `{{${v}}}`).join(', ')}`)
  else add('content', 'Content', 'ok', 'All variables resolved')

  return {
    checks,
    blocking: checks.filter((k) => k.state === 'block'),
    warnings: checks.filter((k) => k.state === 'warn'),
  }
}

// --------------------------------------------------------------------------- worker

let tickerTimer: ReturnType<typeof setTimeout> | null = null

function jobLog(j: MockSendJob, event: string, detail?: string): void {
  j.events = [...(j.events ?? []), { at: Date.now(), event, detail }]
}

/** Prototype `emailFromJob` - the OUTBOUND history record a send produces. */
function emailFromJob(db: Db, j: MockSendJob, status: 'ACCEPTED' | 'FAILED'): void {
  const id = Math.max(0, ...db.emails.map((e) => e.id)) + 1
  db.emails.push({
    id,
    companyId: j.companyId,
    direction: 'OUTBOUND',
    smtpStatus: status,
    bounced: false,
    at: j.finishedAt ?? Date.now(),
    subject: j.subject,
    to: j.to,
    contactId: j.contactId,
    jobId: j.id,
  })
  j.emailId = id
}

/** Hooks run when an email is accepted by SMTP (T14 hooks into this - prototype `M.onEmailAccepted`). */
const acceptedHooks: Array<(j: MockSendJob, e: MockEmail) => void> = []

/** T14: register a handler that runs right after an email is accepted by SMTP. */
export function onEmailAccepted(fn: (j: MockSendJob, e: MockEmail) => void): void {
  acceptedHooks.push(fn)
}

/** Update the campaign target a job belongs to (prototype `campaignTarget`). */
function campaignTarget(db: Db, j: MockSendJob, status: string, reason?: string | null): void {
  const cp = db.email.campaigns.find((c) => c.id === j.campaignId)
  if (!cp) return
  const t = cp.targets.find((x) => x.jobId === j.id)
  if (t) {
    t.status = status
    t.reason = reason ?? null
  }
  if (cp.status === 'RUNNING' && cp.targets.every((x) => !['QUEUED', 'SENDING'].includes(x.status))) {
    cp.status = 'COMPLETED'
    cp.completedAt = Date.now()
  }
}

/** Prototype `accept` - the ACCEPTED branch of `finishSend`, factored out so hooks can extend it. */
function accept(db: Db, j: MockSendJob, now: number, detail: string): void {
  j.status = 'ACCEPTED'
  j.error = null
  jobLog(j, 'ACCEPTED', detail)
  emailFromJob(db, j, 'ACCEPTED')
  const c = anyCompany(db, j.companyId)
  if (c && (c.leadStatus === 'NEW' || c.leadStatus === 'VERIFIED') && !j.replyToEmailId) {
    const from = c.leadStatus
    c.leadStatus = 'CONTACTED'
    addActivity(
      db,
      c.id,
      'STATUS',
      `Lead status ${from} to CONTACTED`,
      `First email accepted by SMTP (${j.id})`,
      { kind: 'SEND_JOB', id: j.id },
      now,
    )
  }
  const e = db.emails.find((x) => x.id === j.emailId)
  if (e) {
    for (const fn of acceptedHooks) fn(j, e)
  }
  campaignTarget(db, j, 'ACCEPTED')
}

function finishSend(db: Db, j: MockSendJob, now: number): void {
  const a = acct(db, j.accountId)
  // Deterministic per job (prototype `hrand(j.id + 'smtp')()`) so reruns agree.
  const r = seeded(j.id + 'smtp')()
  const res = !a || a.smtpStatus !== 'CONNECTED' ? 'AUTH' : r < 0.9 ? 'ACCEPTED' : r < 0.95 ? 'FAILED' : 'UNKNOWN'
  j.finishedAt = now
  if (res === 'ACCEPTED') {
    accept(db, j, now, '250 2.0.0 OK - SMTP accepted; delivery is not proven')
  } else if (res === 'UNKNOWN') {
    j.status = 'UNKNOWN'
    j.error =
      'Connection timed out after DATA - the server may or may not have accepted the message. Not retried automatically (EMAIL-FLOW 6).'
    jobLog(j, 'UNKNOWN', j.error)
  } else {
    j.status = 'FAILED'
    j.error =
      res === 'AUTH'
        ? '535 5.7.8 Authentication failed (simulated) - account credentials invalid'
        : r < 0.925
          ? '550 5.1.1 Recipient address rejected (simulated, permanent)'
          : '421 4.7.0 Try again later (simulated, temporary)'
    j.permanent = /^5/.test(j.error)
    jobLog(j, 'FAILED', j.error)
    emailFromJob(db, j, 'FAILED')
    campaignTarget(db, j, 'FAILED')
  }
}

/** Prototype `finishSync` - simulated INBOX read that may produce matched replies. */
function finishSync(db: Db, s: MockSync): void {
  const a = acct(db, s.accountId)
  if (!a) return
  const now = Date.now()
  const r = seeded(s.id + 'sync')
  const candidates = db.email.jobs.filter(
    (j) =>
      j.accountId === s.accountId &&
      j.status === 'ACCEPTED' &&
      !j.replyToEmailId &&
      (j.finishedAt ?? 0) > now - 45 * DAY &&
      !db.emails.some(
        (e) =>
          e.direction === 'INBOUND' &&
          e.companyId === j.companyId &&
          (!e.kind || e.kind === 'REPLY') &&
          (!j.contactId || !e.contactId || e.contactId === j.contactId) &&
          e.at > (j.finishedAt ?? 0),
      ),
  )
  const picked = candidates.slice(0, 1 + Math.floor(r() * 2))
  for (const j of picked) {
    const inbound: MockInboundEmail = {
      id: Math.max(0, ...db.emails.map((e) => e.id)) + 1,
      companyId: j.companyId,
      direction: 'INBOUND',
      handled: false,
      kind: 'REPLY',
      at: now,
      subject: `Re: ${j.subject}`,
      from: j.to,
      contactId: j.contactId,
    }
    db.emails.push(inbound as MockEmail)
    applyInbound(db, inbound)
    s.new += 1
    s.matched += 1
    addActivity(
      db,
      j.companyId,
      'EMAIL',
      'New inbound reply',
      `Matched to sent email ${j.id} - handle it in Inbox`,
      { kind: 'EMAIL', id: inbound.id },
      now,
    )
  }
  if (r() < 0.45) {
    s.new += 1
    s.auto += 1
    db.emails.push({
      id: Math.max(0, ...db.emails.map((e) => e.id)) + 1,
      companyId: 0,
      direction: 'INBOUND',
      handled: true,
      kind: 'AUTO_REPLY',
      at: now,
      subject: 'Out of Office',
      from: 'auto@demo.example',
      to: 'sales@demo-seller.example',
      body: 'I am away from my desk. This is an automatic reply.',
    } as MockEmail)
  }
  s.duplicates = Math.floor(r() * 3)
  s.found = s.new + s.duplicates
  s.status = 'COMPLETED'
  s.finishedAt = now
  a.lastSyncAt = now
  if (a.checkpoint) a.checkpoint.lastUid = (a.checkpoint.lastUid ?? 0) + s.found
}

/** Pause a company's open follow-up tasks while a customer reply is handled manually (prototype `stopTasks`). */
function stopTasks(db: Db, companyId: number, state: string, reason: string, at: number): void {
  for (const t of db.tasks) {
    if (t.companyId === companyId && (!t.state || t.state === 'PENDING')) {
      t.state = state as MockTask['state']
      t.stopReason = reason
      t.stoppedAt = at
    }
  }
}

/** Prototype `addSuppression` - record an address/domain and re-verify the contacts it blocks. */
function addSuppression(
  db: Db,
  entry: { type: 'EMAIL' | 'DOMAIN'; value: string; reason: string; source?: string | null; note?: string | null; by?: string },
): { created: boolean; id: number | null; contacts: { id: string; fullName: string; companyId: number }[] } {
  const v = String(entry.value ?? '').trim().toLowerCase()
  if (!v) return { created: false, id: null, contacts: [] }
  const existing = db.email.suppressions.find(
    (s) => s.active && ((s.type === 'EMAIL' && s.value === v) || (s.type === 'DOMAIN' && v.endsWith('.' + s.value))),
  )
  if (existing) return { created: false, id: existing.id, contacts: [] }
  const id = db.seq.SUP++ + 100001
  const sup: MockSuppression = {
    id,
    type: entry.type,
    value: v,
    reason: entry.reason as SuppressionReason,
    source: entry.source ?? 'Manual entry',
    note: entry.note ?? null,
    active: true,
    addedAt: Date.now(),
    removedAt: null,
    removedBy: null,
    history: [{ at: Date.now(), event: `Added (${entry.reason})` }],
  }
  db.email.suppressions.push(sup)
  const contacts: { id: string; fullName: string; companyId: number }[] = []
  for (const x of db.crm.contacts) {
    if (!x.email) continue
    const email = x.email
    const hit = entry.type === 'EMAIL' ? email.toLowerCase() === v : email.toLowerCase().endsWith('.' + v)
    if (!hit) continue
    if (entry.reason === 'UNSUBSCRIBED' || entry.reason === 'BOUNCED') {
      const other = db.email.suppressions.find(
        (s) => s.active && s.id !== sup.id && ((s.type === 'EMAIL' && s.value === email.toLowerCase()) || (s.type === 'DOMAIN' && email.toLowerCase().endsWith('.' + s.value))),
      )
      if (other) continue
      const from = x.emailStatus
      x.emailStatus = entry.reason === 'UNSUBSCRIBED' ? 'UNSUBSCRIBED' : 'INVALID'
      contacts.push({ id: x.id, fullName: x.fullName, companyId: x.companyId })
      // MockTask stores the contact as a display name (no contactId in the core seed).
      const t = db.tasks.find(
        (tk) => tk.companyId === x.companyId && tk.contact === x.fullName && (!tk.state || tk.state === 'PENDING'),
      )
      if (t) {
        t.state = 'CANCELLED'
        t.stopReason = `${entry.reason.toLowerCase()} - ${sup.id}`
        t.stoppedAt = Date.now()
      }
      addActivity(
        db,
        x.companyId,
        'CRM',
        `Contact email ${from} to ${x.emailStatus}`,
        `${entry.reason.toLowerCase()} - suppression ${sup.id}`,
        { kind: 'SUPPRESSION', id: sup.id },
        Date.now(),
      )
    }
  }
  return { created: true, id, contacts }
}

/** Prototype `analyzeText` - rule-based classification (no LLM; AI Configuration stays TBD).
 *  Exported for the T15 AI workspace (reply analysis records a run around the same engine). */
export function analyzeText(tx: string): {
  model: string
  summary: string
  intent: string
  sentiment: 'Positive' | 'Negative' | 'Neutral'
  rfqDetected: boolean
  productRequirements: Record<string, string>
  unsubscribeIntent: string
  autoReply: boolean
  recommendedResponse: string
  evidence: string[]
} {
  const t = String(tx ?? '')
  const lower = t.toLowerCase()
  const evidence: string[] = []
  let intent = 'Other / unclear'
  let sentiment: 'Positive' | 'Negative' | 'Neutral' = 'Neutral'
  let rfqDetected = false
  let unsubscribeIntent = 'No'
  let autoReply = false
  if (/out of office|away from my desk|automatic reply|auto[- ]reply|on vacation|returning on/i.test(t)) {
    intent = 'Out of office (auto-reply)'
    autoReply = true
    evidence.push('Auto-reply / out-of-office keywords detected')
  } else if (/please (remove|unsubscribe)|take me off|no longer wish|unsubscribe me|opt out|remove me/i.test(t)) {
    intent = 'Unsubscribe request'
    unsubscribeIntent = t.includes('Explicit') || /please (remove|unsubscribe)|take me off|opt out/i.test(t) ? 'Explicit' : 'Implied'
    sentiment = 'Neutral'
    evidence.push('Unsubscribe language detected')
  } else if (/quotation|quote for|how much|pricing for|price for|cost of/i.test(t)) {
    intent = 'Request for quotation'
    rfqDetected = true
    sentiment = 'Positive'
    evidence.push('Quotation / pricing keywords detected')
  } else if (/not interested|not looking|don't need|no longer need|not in the market/i.test(t)) {
    intent = 'Not interested'
    sentiment = 'Negative'
    evidence.push('Negative disposition language detected')
  } else if (/specification|requirement|requirements|need|looking for/i.test(t)) {
    intent = 'Information request'
    sentiment = 'Positive'
    evidence.push('Product / specification keywords detected')
  } else {
    evidence.push('No strong intent keywords matched')
  }
  const productRequirements: Record<string, string> = {}
  const qty = t.match(/\b(\d[\d,.]*)\s*(?:pcs|pieces|boards|units)\b/i)
  if (qty) productRequirements.quantity = qty[0]
  for (const [key, re] of [
    ['layers', /\b(\d+)\s*layer(s)?\b/i],
    ['material', /\b(?:fr-?4|fr-?2|cem-?1|polyimide|pi|aluminum|metal[- ]core|mcb)\b/i],
    ['thickness', /\b(\d+(?:\.\d+)?)\s*(?:mm|mil)\b/i],
    ['finish', /\b(?:has|lead[- ]free|immersion silver|ENIG|OSP|hard gold|ENEPIG|flash gold)\b/i],
    ['size', /\b(\d+(?:\.\d+)?)\s*(?:x|ￗ)\s*(\d+(?:\.\d+)?)\s*(?:mm|mil)\b/i],
    ['delivery', /\b(\d+)\s*(?:weeks?|days?)\b/i],
  ] as const) {
    const m = t.match(re)
    if (m) productRequirements[key] = m[0]
  }
  const summary = `${intent}${Object.keys(productRequirements).length ? ` · ${Object.entries(productRequirements).map(([k, v]) => `${k}: ${v}`).join(', ')}` : ''}`
  const recommendedResponse =
    intent === 'Request for quotation'
      ? 'Acknowledge and prepare a quotation based on the stated requirements.'
      : intent === 'Unsubscribe request'
        ? 'Add the address to the suppression list and never email this contact again (opt-out is always honored).'
        : intent === 'Out of office (auto-reply)'
          ? 'Do not treat this as a customer reply - keep waiting for the real contact.'
          : 'Reply with the relevant capability information and ask one clarifying question.'
  return {
    model: 'demo-fixture (rule-based keywords, no LLM - Phase 8 / AI Configuration)',
    summary,
    intent,
    sentiment,
    rfqDetected,
    productRequirements,
    unsubscribeIntent,
    autoReply,
    recommendedResponse,
    evidence,
  }
}

/** Prototype `applyInbound` - classify a completed inbound read and act on it. */
function applyInbound(db: Db, e: MockInboundEmail): void {
  if (e.kind === 'BOUNCE') {
    if (e.bouncedAddress) {
      addSuppression(db, {
        type: 'EMAIL',
        value: e.bouncedAddress,
        reason: 'BOUNCED',
        source: `Bounce DSN #${e.id} (hard bounce, classification TBD-11)`,
        by: 'SYSTEM',
      })
      const o = db.emails.find(
        (x): x is MockOutboundEmail =>
          isOutbound(x) && !!x.jobId && db.email.jobs.some((j) => j.id === x.jobId && j.to === e.bouncedAddress),
      )
      if (o) o.bounced = true
    }
    return
  }
  if (e.kind !== 'REPLY') return
  const c = anyCompany(db, e.companyId)
  if (!c) return
  const x = e.contactId ? contactOf(db, e.contactId) : undefined
  applyStatus(db, c, 'REPLIED', 'Customer reply', 'EMAIL_EVENT')
  stopTasks(db, c.id, 'PAUSED', 'Customer replied - waiting for manual handling (EMAIL-FLOW 9)', e.at)
  addActivity(
    db,
    c.id,
    'EMAIL',
    'Customer replied',
    `${x?.fullName ?? 'Customer'}: ${one(e.subject).slice(0, 60) || '(no subject)'}`,
    { kind: 'EMAIL', id: e.id },
    e.at,
  )
}

/** Deterministic 0-1 value from a string (so a sync task always behaves the same). */
function seeded(key: string): () => number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  let x = h || 1234567
  return (): number => {
    x ^= x << 13
    x >>>= 0
    x ^= x >>> 17
    x ^= x << 5
    x >>>= 0
    return (x % 1000003) / 1000003
  }
}

function emailTick(): void {
  tickerTimer = null
  const db = getMockDb().data
  const now = Date.now()
  let changed = false
  for (const j of db.email.jobs) {
    if (j.status === 'QUEUED' && j.scheduleAt <= now) {
      // Worker re-check right before SMTP (prototype). The account limit is not a blocker here -
      // the worker defers to the next day instead of blocking the whole batch.
      const pc = precheck(db, {
        accountId: j.accountId,
        companyId: j.companyId,
        contactId: j.contactId,
        to: j.to,
        subject: j.subject,
        body: j.body,
        excludeJobId: j.id,
        worker: true,
      })
      j.workerChecks = pc.checks
      if (pc.blocking.length) {
        const limitOnly = pc.blocking.every((b) => b.key === 'limit')
        const msgs = pc.blocking.map((b) => b.message).join('; ')
        if (limitOnly) {
          const at = new Date(sod(now) + DAY)
          at.setHours(9, 0, 0, 0)
          j.scheduleAt = at.getTime()
          j.status = 'QUEUED'
          jobLog(j, 'DEFERRED', `Account limit reached today - deferred to ${at.toISOString().slice(0, 16).replace('T', ' ')} (day boundary TBD-17)`)
        } else {
          j.status = 'BLOCKED'
          j.error = `Blocked by pre-send re-check: ${msgs}`
          jobLog(j, 'BLOCKED', j.error)
          campaignTarget(db, j, 'BLOCKED', 'Blocked by worker re-check')
        }
      } else {
        j.status = 'SENDING'
        jobLog(j, 'SENDING', 'Worker re-check passed · SMTP session opened (simulated)')
      }
      changed = true
    } else if (j.status === 'SENDING') {
      finishSend(db, j, now)
      changed = true
    }
  }
  for (const s of db.email.syncs) {
    if (s.status === 'RUNNING') {
      s.ticks += 1
      if (s.ticks >= 2) {
        finishSync(db, s)
        changed = true
      }
    }
  }
  if (changed) getMockDb().bump()
  if (
    db.email.jobs.some((j) => j.status === 'QUEUED' || j.status === 'SENDING') ||
    db.email.syncs.some((s) => s.status === 'RUNNING')
  ) {
    ensureTicker()
  }
}

/** Prototype `ensureWorker`: keeps ticking while work is outstanding. */
export function ensureTicker(): void {
  if (tickerTimer) return
  tickerTimer = setTimeout(emailTick, 700)
}

/** Test hook: cancel the pending worker tick so timers never leak between tests. */
export function stopTicker(): void {
  if (tickerTimer) clearTimeout(tickerTimer)
  tickerTimer = null
}

// --------------------------------------------------------------------------- validation

/** Prototype `tplFields` - unknown variables, unbalanced braces and scripts are refused. */
function tplFields(
  q: Record<string, unknown>,
): Omit<MockEmailTemplate, 'id' | 'version' | 'createdAt' | 'updatedAt' | 'history'> {
  const f = {
    name: one(q.name),
    category: String(q.category ?? ''),
    language: String(q.language ?? 'EN'),
    subject: one(q.subject),
    body: text(q.body),
    enabled: q.enabled !== false,
  }
  if (!f.name) throw fail(400, 'Template name is required')
  if (!CATEGORIES.includes(f.category as (typeof CATEGORIES)[number])) throw fail(400, 'Select a category')
  if (f.language !== 'EN' && f.language !== 'ZH') throw fail(400, 'Language must be EN or ZH')
  if (!f.subject || !f.body) throw fail(400, 'Subject and body are required')
  if (f.subject.length > 200) throw fail(400, 'Subject is limited to 200 characters')
  if (f.body.length > 20000) throw fail(400, 'Body is limited to 20,000 characters')
  const unknown = [...new Set([...varsIn(f.subject), ...varsIn(f.body)].filter((v) => !VARS.includes(v)))]
  if (unknown.length) {
    throw fail(400, `Unknown variable(s): ${unknown.map((v) => `{{${v}}}`).join(', ')} - supported: ${VARS.join(', ')}`)
  }
  if (/\{\{(?![^{}]*\}\})|(?<!\{\{[^{}]*)\}\}/.test(f.subject + f.body)) throw fail(400, 'Unbalanced {{ }} braces')
  if (/<script|javascript:|on\w+\s*=/i.test(f.body)) throw fail(400, 'Scripts and event handlers are not allowed in email bodies')
  return f
}

type AccountFields = Omit<
  MockEmailAccount,
  | 'id'
  | 'enabled'
  | 'smtpStatus'
  | 'imapStatus'
  | 'smtpMessage'
  | 'imapMessage'
  | 'lastTestAt'
  | 'lastSyncAt'
  | 'checkpoint'
  | 'createdAt'
>

/** Prototype `acctFields` - credentials are write-only (only the last four are kept). */
function acctFields(q: Record<string, unknown>, current?: MockEmailAccount): AccountFields {
  const name = one(q.name)
  if (!name) throw fail(400, 'Account name is required')
  const email = one(q.email).toLowerCase()
  if (!isEmail(email)) throw fail(400, 'A valid sending address is required')
  const senderName = one(q.senderName)
  if (!senderName) throw fail(400, 'Sender name is required ({{sender_name}})')
  const hosts: Record<string, string> = {}
  for (const [key, label] of [
    ['smtpHost', 'SMTP host'],
    ['imapHost', 'IMAP host'],
  ] as const) {
    const h = one(q[key]).toLowerCase()
    if (!HOST.test(h)) throw fail(400, `${label} must be a host name`)
    if (UNSAFE_HOST.test(h)) throw fail(400, `${label}: IP addresses and private hosts are not accepted (SSRF protection)`)
    hosts[key] = h
  }
  const smtpPort = toInt(q.smtpPort, 0)
  if (smtpPort < 1 || smtpPort > 65535) throw fail(400, 'SMTP port must be 1-65535')
  const imapPort = toInt(q.imapPort, 0)
  if (imapPort < 1 || imapPort > 65535) throw fail(400, 'IMAP port must be 1-65535')
  for (const key of ['smtpSecurity', 'imapSecurity'] as const) {
    if (q[key] !== 'SSL/TLS' && q[key] !== 'STARTTLS') {
      throw fail(400, 'Security must be SSL/TLS or STARTTLS - unencrypted connections are not allowed')
    }
  }
  const smtpUser = one(q.smtpUser)
  const imapUser = one(q.imapUser)
  if (!smtpUser || !imapUser) {
    throw fail(400, 'SMTP and IMAP user names are required (IMAP is not assumed to equal SMTP, TBD-20)')
  }
  const dailyLimit = toInt(q.dailyLimit, 0)
  if (dailyLimit < 1 || dailyLimit > 2000) throw fail(400, 'Daily limit must be 1-2000 (TBD-21)')
  const authType = ['App password', 'OAuth 2.0', 'Password'].includes(String(q.authType))
    ? String(q.authType)
    : 'App password'
  const password = String(q.password ?? '')
  if (!password && !current) throw fail(400, 'Password / app password is required for a new account')
  if (password && password.length < 8) throw fail(400, 'Password must be at least 8 characters')
  return {
    name,
    email,
    senderName,
    smtpHost: hosts.smtpHost,
    smtpPort,
    smtpSecurity: q.smtpSecurity as MockEmailAccount['smtpSecurity'],
    smtpUser,
    imapHost: hosts.imapHost,
    imapPort,
    imapSecurity: q.imapSecurity as MockEmailAccount['imapSecurity'],
    imapUser,
    authType,
    dailyLimit,
    credentialHint: password ? `****${password.slice(-4)}` : (current?.credentialHint ?? null),
  }
}

// --------------------------------------------------------------------------- handlers

// ------------------------------------------------------------------ T13 campaigns

const CAMP_EXCL = ['DO_NOT_CONTACT', 'WON', 'LOST'] as const

function jobOf(db: Db, jobId: number): MockSendJob | undefined {
  return db.email.jobs.find((j) => j.id === jobId)
}

function campOf(db: Db, id: number): MockEmailCampaign | undefined {
  return db.email.campaigns.find((c) => c.id === id)
}

interface CampTargetInput {
  companyId: number
  contactId: string
}

/** Prototype `campCheck` - pre-send validation of a whole campaign (EMAIL-FLOW 3). */
function campCheck(db: Db, q: Record<string, unknown>): CampaignCheckRow[] {
  const tp = db.email.templates.find((t) => t.id === toInt(q.templateId, -1))
  const a = acct(db, q.accountId)
  const targets = (q.targets as CampTargetInput[] | undefined) ?? []
  return targets.map((t) => {
    const c = anyCompany(db, t.companyId)
    const x = contactOf(db, t.contactId)
    const ctx = ctxFor(c, x, a)
    const s = tp ? render(tp.subject, ctx) : { text: '', missing: [] as string[] }
    const b = tp ? render(tp.body, ctx) : { text: '', missing: [] as string[] }
    const pc = precheck(db, {
      accountId: q.accountId,
      companyId: t.companyId,
      contactId: t.contactId,
      subject: s.text,
      body: b.text,
      worker: true,
    })
    const blocks = pc.blocking.filter((k) => k.key !== 'limit').map((k) => k.message)
    if (!tp) blocks.push('Select a template')
    if (c && (CAMP_EXCL as readonly string[]).includes(c.leadStatus)) blocks.push(`Lead status ${c.leadStatus}`)
    return {
      companyId: t.companyId,
      contactId: t.contactId,
      companyName: c?.companyName ?? '',
      email: x?.email ?? '',
      ok: blocks.length === 0,
      blocks,
      warnings: pc.warnings.map((w) => w.message),
      subject: s.text,
      body: b.text,
    }
  })
}

/** Prototype `campFields`. */
function campFields(q: Record<string, unknown>): {
  name: string
  templateId: number | null
  accountId: number | null
  targets: CampTargetInput[]
} {
  const name = clean(q.name)
  if (!name) throw fail(400, 'Campaign name is required')
  const targets = (q.targets as CampTargetInput[] | undefined) ?? []
  if (!targets.length) throw fail(400, 'Select at least one recipient')
  if (targets.length > 200) throw fail(400, 'A campaign is limited to 200 recipients (TBD-21)')
  const seen = new Set<number>()
  for (const t of targets) {
    if (seen.has(t.companyId)) throw fail(400, 'A company can appear at most once in a campaign')
    seen.add(t.companyId)
  }
  return {
    name,
    templateId: q.templateId ? toInt(q.templateId, -1) : null,
    accountId: q.accountId ? toInt(q.accountId, -1) : null,
    targets,
  }
}

/** Prototype `launch` - create the send jobs for an approved campaign. */
function launchCampaign(
  db: Db,
  cp: MockEmailCampaign,
  q: Record<string, unknown>,
  now: number,
): { queued: number; rows: CampaignCheckRow[] } {
  const tp = db.email.templates.find((t) => t.id === toInt(q.templateId, -1))
  if (!tp) throw fail(400, 'Select a template')
  const a = acct(db, q.accountId)
  if (!a) throw fail(400, 'Select a sending account')
  if (!a.enabled || a.smtpStatus !== 'CONNECTED') {
    throw fail(409, `${a.email}: SMTP not connected - test SMTP in Email Accounts`)
  }
  if (q.approved !== true) throw fail(422, 'Human approval of the template, preview and recipient list is required')
  const timestamp = Number(q.scheduleAt)
  const sched = q.scheduleAt && Number.isNaN(timestamp) ? Date.parse(String(q.scheduleAt)) : timestamp
  if (q.scheduleAt && (!Number.isFinite(sched) || sched < now - 60_000)) throw fail(400, 'Schedule time must be in the future')
  const rows = campCheck(db, q)
  const targets = cp.targets.map((t, i) => {
    const row = rows[i]
    if (!row) return t
    if (!row.ok) {
      return { ...t, status: 'BLOCKED' as MockSendJob['status'], reason: row.blocks.join('; ') }
    }
    const jid = db.seq.JOB++ + 100001
    const j: MockSendJob = {
      id: jid,
      accountId: a.id,
      companyId: t.companyId,
      contactId: t.contactId || null,
      to: row.email ?? '',
      subject: row.subject,
      body: row.body,
      templateId: tp.id,
      templateVersion: tp.version,
      aiGenerated: false,
      approvedAt: now,
      approvedBy: 'Owner',
      approvalNote: null,
      scheduleAt: sched > now + 60_000 ? sched : now,
      createdAt: now,
      status: 'QUEUED',
      messageId: `<demo-campaign-${jid}.${Math.abs(jid * 7919).toString(16)}@${a.email.split('@')[1]}>`,
      replyToEmailId: null,
      replyToMessageId: null,
      followupTaskId: null,
      campaignId: cp.id,
      contentHash: `${row.subject}|${row.body}`.length.toString(16),
      idempotencyKey: null,
      events: [
        { at: now, event: 'APPROVED', detail: `Campaign ${cp.id} approved (template ${tp.id} v${tp.version})` },
        { at: now, event: 'QUEUED', detail: 'Queued for the sending worker' },
      ],
      checks: null,
      workerChecks: null,
      emailId: null,
      error: null,
      permanent: false,
      reconcile: null,
    }
    db.email.jobs.push(j)
    return { ...t, status: 'QUEUED' as MockSendJob['status'], jobId: j.id, reason: null }
  })
  cp.targets = targets
  const queued = targets.filter((t) => t.status === 'QUEUED').length
  if (queued > 0) ensureTicker() // start the simulated sending worker for this campaign
  cp.templateVersion = tp.version
  cp.approvedAt = now
  cp.approvedBy = 'Owner'
  cp.scheduleAt = sched > now + 60_000 ? sched : null
  cp.status = sched > now + 60_000 ? 'SCHEDULED' : queued ? 'RUNNING' : 'COMPLETED'
  cp.startedAt = cp.startedAt ?? (sched > now + 60_000 ? null : now)
  cp.completedAt = queued ? null : now
  cp.pausedAt = null
  return { queued, rows }
}

export function registerEmailHandlers(router: MockRouter): void {
  const db = (): Db => getMockDb().data
  const bump = (): void => getMockDb().bump()

  // ---------------------------------------------------------------- accounts

  router.register('GET', /^\/email-accounts$/, () => {
    const data = db()
    return ok(visible(data.email.accounts.map((a) => acView(a, data))))
  })

  router.register('POST', /^\/email-accounts$/, (req) => {
    const data = db()
    const f = acctFields(payload(req))
    if (data.email.accounts.some((a) => a.email === f.email)) throw fail(409, `${f.email} is already configured`)
    const account: MockEmailAccount = {
      ...f,
      id: Math.max(1000, ...data.email.accounts.map((x) => x.id)) + 1,
      enabled: true,
      smtpStatus: 'NOT_TESTED',
      imapStatus: 'NOT_TESTED',
      smtpMessage: null,
      imapMessage: null,
      lastTestAt: null,
      lastSyncAt: null,
      checkpoint: null,
      createdAt: Date.now(),
    }
    data.email.accounts.push(account)
    bump()
    return ok(acView(account, data))
  })

  router.register('PUT', /^\/email-accounts\/(\d+)$/, (req) => {
    const data = db()
    const a = acct(data, req.params[0])
    if (!a) throw fail(404, 'Email account not found')
    const q = payload(req)
    const f = acctFields(q, a)
    if (data.email.accounts.some((x) => x.id !== a.id && x.email === f.email)) {
      throw fail(409, `${f.email} is already configured`)
    }
    const conn =
      ['smtpHost', 'smtpPort', 'smtpSecurity', 'smtpUser', 'imapHost', 'imapPort', 'imapSecurity', 'imapUser', 'authType'].some(
        (k) => String(a[k as keyof MockEmailAccount]) !== String(f[k as keyof AccountFields]),
      ) || !!q.password
    Object.assign(a, f)
    if (conn) {
      a.smtpStatus = 'NOT_TESTED'
      a.imapStatus = 'NOT_TESTED'
      a.smtpMessage = 'Connection settings changed - test again'
      a.imapMessage = a.smtpMessage
    }
    bump()
    return ok({ ...acView(a, data), retestRequired: conn })
  })

  router.register('POST', /^\/email-accounts\/(\d+)\/test$/, (req) => {
    const data = db()
    const a = acct(data, req.params[0])
    if (!a) throw fail(404, 'Email account not found')
    const protocol = payload(req).protocol === 'IMAP' ? 'IMAP' : 'SMTP'
    const host = protocol === 'SMTP' ? a.smtpHost : a.imapHost
    const port = protocol === 'SMTP' ? a.smtpPort : a.imapPort
    const sec = protocol === 'SMTP' ? a.smtpSecurity : a.imapSecurity
    let status: MockEmailAccount['smtpStatus'] = 'CONNECTED'
    let message: string
    const okPort =
      protocol === 'SMTP'
        ? sec === 'SSL/TLS'
          ? port === 465
          : port === 587 || port === 25
        : sec === 'SSL/TLS'
          ? port === 993
          : port === 143
    if (/fail|invalid|wrong/.test(host) || ((a.credentialHint ?? '').endsWith('9x7q') && protocol === 'SMTP')) {
      status = 'AUTH_FAILED'
      message =
        (protocol === 'SMTP' ? '535 5.7.8' : 'NO [AUTHENTICATIONFAILED]') +
        ' Authentication failed (simulated) - check the app password / OAuth (TBD-20)'
    } else if (!okPort) {
      status = 'TLS_ERROR'
      message = `TLS mode ${sec} does not match port ${port} (simulated) - usual: ${protocol === 'SMTP' ? '465 SSL/TLS or 587 STARTTLS' : '993 SSL/TLS or 143 STARTTLS'}`
    } else {
      message = `Demo: ${sec} handshake + ${protocol === 'SMTP' ? 'AUTH' : 'LOGIN'} simulated in ${80 + Math.floor(seeded(host + port)() * 300)} ms - no real server contacted. A connection test does not prove delivery.`
    }
    if (protocol === 'SMTP') {
      a.smtpStatus = status
      a.smtpMessage = message
    } else {
      a.imapStatus = status
      a.imapMessage = message
    }
    a.lastTestAt = Date.now()
    if (protocol === 'IMAP' && status === 'CONNECTED' && !a.checkpoint) {
      a.checkpoint = { folder: 'INBOX', uidValidity: 1700000000 + Math.floor(Math.random() * 1000), lastUid: 0 }
    }
    bump()
    return ok({ protocol, status, message, account: acView(a, data) })
  })

  router.register('PUT', /^\/email-accounts\/(\d+)\/enabled$/, (req) => {
    const data = db()
    const a = acct(data, req.params[0])
    if (!a) throw fail(404, 'Email account not found')
    a.enabled = payload(req).enabled !== false
    let pausedJobs = 0
    if (!a.enabled) {
      for (const j of data.email.jobs) {
        if (j.accountId === a.id && j.status === 'QUEUED') {
          j.status = 'PAUSED'
          jobLog(j, 'PAUSED', 'Account disabled')
          pausedJobs++
        }
      }
    }
    bump()
    return ok({ ...acView(a, data), enabled: a.enabled, pausedJobs })
  })

  router.register('DELETE', /^\/email-accounts\/(\d+)$/, (req) => {
    const data = db()
    const a = acct(data, req.params[0])
    if (!a) throw fail(404, 'Email account not found')
    // Prototype: DELETE is a soft delete (enabled=false) - sent history stays auditable.
    a.enabled = false
    bump()
    return ok({ deleted: false, disabled: true })
  })

  // ---------------------------------------------------------------- templates

  router.register('GET', /^\/email-templates$/, (req) => {
    const data = db()
    const q = req.query
    let rows = visible(data.email.templates).map((t) => tplView(t, data))
    if (q.category) rows = rows.filter((t) => t.category === q.category)
    if (String(q.enabled) === '1') rows = rows.filter((t) => t.enabled)
    if (q.keyword) {
      const kw = String(q.keyword).toLowerCase()
      rows = rows.filter((t) => [t.templateName, t.subject, String(t.id)].some((v) => v.toLowerCase().includes(kw)))
    }
    rows.sort((x, y) => (x.category === y.category ? x.templateName.localeCompare(y.templateName) : x.category.localeCompare(y.category)))
    return ok({
      ...paginate(rows, q.page, q.size),
      categories: CATEGORIES.map((key) => ({
        key,
        count: data.email.templates.filter((t) => t.category === key).length,
      })),
      variables: VARS,
    })
  })

  router.register('GET', /^\/email-templates\/(\d+)$/, (req) => {
    const data = db()
    const t = data.email.templates.find((x) => x.id === toInt(req.params[0], -1))
    if (!t) throw fail(404, `Template ${req.params[0]} not found`)
    return ok(tplView(t, data))
  })

  router.register('POST', /^\/email-templates$/, (req) => {
    const data = db()
    const f = tplFields(payload(req))
    const now = Date.now()
    const t: MockEmailTemplate = {
      ...f,
      id: data.seq.TPL++ + 100001,
      version: 1,
      createdAt: now,
      updatedAt: now,
      history: [{ at: now, event: 'Created' }],
    }
    data.email.templates.push(t)
    bump()
    return ok(tplView(t, data))
  })

  router.register('PUT', /^\/email-templates\/(\d+)$/, (req) => {
    const data = db()
    const t = data.email.templates.find((x) => x.id === toInt(req.params[0], -1))
    if (!t) throw fail(404, `Template ${req.params[0]} not found`, { errorKey: 'NOT_FOUND' })
    const q = payload(req)
    if (q.version !== undefined && q.version !== null && toInt(q.version, -1) !== t.version) {
      throw fail(409, `Version conflict - template is now v${t.version}. Reload and try again.`, {
        errorKey: 'STALE_VERSION',
        currentVersion: t.version
      })
    }
    const f = tplFields(q)
    const changed = (['name', 'category', 'language', 'subject', 'body', 'enabled'] as const).filter(
      (k) => String(t[k]) !== String(f[k]),
    )
    if (!changed.length) return ok({ ...tplView(t, data), changed: [] })
    const contentChanged = changed.includes('subject') || changed.includes('body')
    Object.assign(t, f)
    if (contentChanged) t.version += 1
    t.updatedAt = Date.now()
    t.history.push({
      at: t.updatedAt,
      event: contentChanged ? `New version v${t.version}` : 'Updated',
      detail: changed.join(', '),
    })
    const affectedCampaigns = data.email.campaigns
      .filter((c) => c.templateId === t.id && ['DRAFT', 'SCHEDULED', 'PAUSED'].includes(c.status))
      .map((c) => c.id)
    bump()
    return ok({ ...tplView(t, data), changed, contentChanged, affectedCampaigns })
  })

  router.register('POST', /^\/email-templates\/(\d+)\/duplicate$/, (req) => {
    const data = db()
    const src = data.email.templates.find((x) => x.id === toInt(req.params[0], -1))
    if (!src) throw fail(404, `Template ${req.params[0]} not found`)
    const now = Date.now()
    const t: MockEmailTemplate = {
      ...src,
      id: data.seq.TPL++ + 100001,
      name: `${src.name} (copy)`,
      version: 1,
      createdAt: now,
      updatedAt: now,
      history: [{ at: now, event: `Duplicated from ${src.id}` }],
    }
    data.email.templates.push(t)
    bump()
    return ok(tplView(t, data))
  })

  router.register('DELETE', /^\/email-templates\/(\d+)$/, (req) => {
    const data = db()
    const t = data.email.templates.find((x) => x.id === toInt(req.params[0], -1))
    if (!t) throw fail(404, `Template ${req.params[0]} not found`)
    const view = tplView(t, data)
    const usedBy = [...view.usedByCampaigns, ...view.usedByRules]
    if (usedBy.length) {
      throw fail(409, `Template is used by ${usedBy.join(', ')} - disable it instead`, {
        errorKey: 'STATE_CONFLICT',
        usedBy
      })
    }
    if (data.email.jobs.some((j) => j.templateId === t.id)) {
      t.enabled = false
      t.history.push({ at: Date.now(), event: 'Disabled (has send history - kept for audit)' })
      bump()
      return ok({ id: t.id, deleted: false, disabled: true })
    }
    data.email.templates.splice(data.email.templates.indexOf(t), 1)
    bump()
    return ok({ id: t.id, deleted: true })
  })

  // ---------------------------------------------------------------- preview / precheck / send

  router.register('POST', /^\/emails\/preview$/, (req) => {
    const data = db()
    const q = payload(req)
    const c = q.companyId ? anyCompany(data, q.companyId as number) : undefined
    const x = contactOf(data, q.contactId)
    const a = acct(data, q.accountId)
    let subject = String(q.subject ?? '')
    let body = String(q.body ?? '')
    if (q.templateId) {
      const t = data.email.templates.find((v) => v.id === toInt(q.templateId, -1))
      if (!t) throw fail(404, `Template ${q.templateId} not found`)
      subject = t.subject
      body = t.body
    }
    const ctx = ctxFor(c, x, a)
    const s = render(subject, ctx)
    const b = render(body, ctx)
    const result: EmailPreviewResult = {
      subject: s.text,
      body: b.text,
      missing: [...new Set([...s.missing, ...b.missing])],
      unknown: [...new Set([...s.unknown, ...b.unknown])],
      context: ctx,
      to: x?.email ?? null,
    }
    return ok(result)
  })

  router.register('POST', /^\/emails\/precheck$/, (req) => ok(precheck(db(), payload(req) as PrecheckInput)))

  router.register('POST', /^\/emails\/send$/, (req) => {
    const data = db()
    const q = payload(req)
    if (q.idempotencyKey) {
      const existing = data.email.jobs.find((j) => j.idempotencyKey === q.idempotencyKey)
      if (existing) return ok({ ...jobView(existing, data), replayed: true })
    }
    // EMAIL-FLOW 3: human approval of this exact recipient, subject and body cannot be bypassed.
    if (q.approved !== true) {
      throw fail(
        422,
        'Human approval of this exact recipient, subject and body is required (EMAIL-FLOW 3) - requireApproval cannot be bypassed',
      )
    }
    const pc = precheck(data, q as PrecheckInput)
    if (pc.blocking.length) {
      throw fail(409, `Pre-send checks failed: ${pc.blocking.map((b) => b.message).join('; ')}`, pc.blocking.map((b) => b.message))
    }
    const at = Date.now()
    const sched = q.scheduleAt ? new Date(String(q.scheduleAt)).getTime() : at
    if (q.scheduleAt && (!Number.isFinite(sched) || sched < at - 60_000)) throw fail(400, 'Schedule time must be in the future')
    const x = contactOf(data, q.contactId)
    const a = acct(data, q.accountId)
    const tp = q.templateId ? data.email.templates.find((t) => t.id === Number(q.templateId)) : undefined
    const reply = q.replyToEmailId ? data.emails.find((e) => e.id === Number(q.replyToEmailId)) : undefined
    const domain = (a?.email ?? 'demo-seller.example').split('@')[1]
    const id = data.seq.JOB++ + 100001
    const job: MockSendJob = {
      id,
      campaignId: null,
      accountId: a?.id ?? 0,
      companyId: toInt(q.companyId, 0),
      contactId: x?.id ?? null,
      to: String(x?.email || q.to || '').toLowerCase(),
      subject: one(q.subject),
      body: text(q.body),
      templateId: tp?.id ?? null,
      templateVersion: tp?.version ?? null,
      aiGenerated: !!q.aiGenerated,
      approvedAt: at,
      approvedBy: 'Owner',
      approvalNote: one(q.approvalNote) || null,
      scheduleAt: Math.max(at, sched),
      createdAt: at,
      status: 'QUEUED',
      messageId: `<demo-job-${id}.${Math.abs(id * 7919).toString(16)}@${domain}>`,
      replyToEmailId: reply ? String(reply.id) : null,
      replyToMessageId: null,
      followupTaskId: q.followupTaskId ? toInt(q.followupTaskId, 0) || null : null,
      checks: pc,
      idempotencyKey: typeof q.idempotencyKey === 'string' ? q.idempotencyKey : null,
      events: [
        { at, event: 'APPROVED', detail: `Approved by Owner${q.aiGenerated ? ' (AI-generated content)' : ''}` },
        {
          at,
          event: 'QUEUED',
          detail:
            sched > at + 60_000
              ? `Scheduled for ${new Date(sched).toISOString().slice(0, 16).replace('T', ' ')}`
              : 'Queued for immediate sending',
        },
      ],
      contentHash: `${one(q.subject)}|${text(q.body)}`.length.toString(16),
      finishedAt: null,
      error: null,
    }
    data.email.jobs.push(job)
    if (reply && reply.direction === 'INBOUND' && !reply.handled) {
      reply.handled = true
    }
    bump()
    ensureTicker()
    return ok(jobView(job, data))
  })

  // ---------------------------------------------------------------- IMAP sync

  router.register('POST', /^\/emails\/sync$/, (req) => {
    const data = db()
    const q = payload(req)
    const ids = q.accountId
      ? [toInt(q.accountId, -1)]
      : data.email.accounts.filter((a) => a.enabled && a.imapStatus === 'CONNECTED').map((a) => a.id)
    if (!ids.length) throw fail(409, 'No enabled account with a connected IMAP - test IMAP in Email Accounts')
    const tasks: MockSync[] = []
    for (const id of ids) {
      const a = acct(data, id)
      if (!a) throw fail(404, `Email account ${id} not found`)
      if (!a.enabled) throw fail(409, `${a.email} is disabled`)
      if (a.imapStatus !== 'CONNECTED') {
        throw fail(409, `${a.email}: IMAP ${a.imapStatus.replace('_', ' ')} - test IMAP first`)
      }
      const running = data.email.syncs.find((s) => s.accountId === a.id && s.status === 'RUNNING')
      if (running) {
        tasks.push(running)
        continue
      }
      const task: MockSync = {
        id: data.seq.SYNC++ + 100001,
        accountId: a.id,
        status: 'RUNNING',
        startedAt: Date.now(),
        finishedAt: null,
        folder: 'INBOX',
        fromUid: a.checkpoint?.lastUid ?? 0,
        found: 0,
        new: 0,
        matched: 0,
        unmatched: 0,
        auto: 0,
        bounces: 0,
        duplicates: 0,
        ticks: 0,
      }
      data.email.syncs.push(task)
      tasks.push(task)
    }
    bump()
    ensureTicker()
    return ok(tasks)
  })

  router.register('GET', /^\/email-sync-tasks\/(\d+)$/, (req) => {
    const data = db()
    const s = data.email.syncs.find((x) => x.id === toInt(req.params[0], -1))
    if (!s) throw fail(404, 'Sync task not found')
    return ok({ ...s })
  })

  // ---------------------------------------------------------------- T13 sent emails

  /** Sort rows by "key,dir" (prototype `page(rows, q, def)`). */
  const sortRows = <T>(rows: T[], sort: unknown, def: string): T[] => {
    const [key, dir] = String(sort || def).split(',')
    const mul = dir === 'desc' ? -1 : 1
    return rows.slice().sort((a, b) => {
      const x = (a as Record<string, unknown>)[key]
      const y = (b as Record<string, unknown>)[key]
      if (x == null && y == null) return 0
      if (x == null) return 1
      if (y == null) return -1
      const nx = typeof x === 'string' ? x.toLowerCase() : x
      const ny = typeof y === 'string' ? y.toLowerCase() : y
      return (nx > ny ? 1 : nx < ny ? -1 : 0) * mul
    })
  }

  const hasKeyword = (kw: unknown, ...values: unknown[]): boolean =>
    !kw || values.some((v) => v != null && String(v).toLowerCase().includes(String(kw).toLowerCase()))

  router.register('GET', /^\/email-send-jobs$/, (req) => {
    const data = db()
    const q = req.query
    const all = visible(data.email.jobs).map((j) => jobView(j, data))
    const count = (s: string): number => all.filter((j) => j.status === s).length
    const stats: SendJobStats = {
      total: all.length,
      queued: count('QUEUED') + count('SENDING'),
      accepted: count('ACCEPTED'),
      failed: count('FAILED'),
      unknown: count('UNKNOWN'),
      blocked: count('BLOCKED'),
      paused: count('PAUSED'),
      cancelled: count('CANCELLED'),
      replied: all.filter((j) => j.replied).length,
      bounced: all.filter((j) => j.bounced).length,
    }
    let rows = all.filter((j) => hasKeyword(q.keyword, j.id, j.to, j.subject, j.companyName, j.contactName))
    if (q.status) {
      rows = rows.filter((j) =>
        q.status === 'QUEUED' ? j.status === 'QUEUED' || j.status === 'SENDING' : j.status === q.status,
      )
    }
    if (q.accountId) rows = rows.filter((j) => j.accountId === toInt(q.accountId, -1))
    if (q.reply) rows = rows.filter((j) => (q.reply === 'YES' ? !!j.replied : !j.replied))
    if (q.bounce) rows = rows.filter((j) => (q.bounce === 'YES' ? !!j.bounced : !j.bounced))
    if (q.campaignId) rows = rows.filter((j) => String(j.campaignId) === String(q.campaignId))
    if (q.companyId) rows = rows.filter((j) => j.companyId === toInt(q.companyId, -1))
    rows = rows.map((r) => ({ ...r, sortTime: r.sentAt ?? r.scheduleAt }))
    return ok({ ...paginate(sortRows(rows, q.sort, 'sortTime,desc'), q.page, q.size), stats })
  })

  router.register('GET', /^\/email-send-jobs\/(\d+)$/, (req) => {
    const data = db()
    const j = jobOf(data, toInt(req.params[0], -1))
    if (!j) throw fail(404, `Send job ${req.params[0]} not found`)
    const email = j.emailId ? data.emails.find((e) => e.id === j.emailId) ?? null : null
    return ok({
      ...jobView(j, data),
      events: (j.events ?? []).slice(),
      checks: (j.checks as SendJob['checks']) ?? null,
      workerChecks: (j.workerChecks as SendJob['workerChecks']) ?? null,
      email,
    })
  })

  router.register('POST', /^\/email-send-jobs\/(\d+)\/cancel$/, (req) => {
    const data = db()
    const j = jobOf(data, toInt(req.params[0], -1))
    if (!j) throw fail(404, `Send job ${req.params[0]} not found`)
    if (j.status !== 'QUEUED' && j.status !== 'PAUSED') {
      throw fail(409, `Only queued or paused jobs can be cancelled (current: ${j.status}). An email accepted by SMTP cannot be recalled.`)
    }
    j.status = 'CANCELLED'
    j.finishedAt = Date.now()
    jobLog(j, 'CANCELLED', 'Cancelled by Owner')
    campaignTarget(data, j, 'CANCELLED')
    bump()
    return ok(jobView(j, data))
  })

  router.register('POST', /^\/email-send-jobs\/(\d+)\/reconcile$/, (req) => {
    const data = db()
    const j = jobOf(data, toInt(req.params[0], -1))
    if (!j) throw fail(404, `Send job ${req.params[0]} not found`)
    if (j.status !== 'UNKNOWN') throw fail(409, 'Only jobs with an unknown SMTP result can be reconciled')
    const q = payload(req)
    const note = one(q.note)
    if (note.length < 3) throw fail(400, 'Describe how the result was verified (e.g. found in the Sent folder / provider log)')
    if (q.result === 'SENT') {
      accept(data, j, Date.now(), `Confirmed manually: ${note}`)
      j.reconcile = { at: Date.now(), result: 'SENT', note }
    } else if (q.result === 'NOT_SENT') {
      j.status = 'FAILED'
      j.error = `Confirmed not sent: ${note}`
      j.permanent = false
      j.reconcile = { at: Date.now(), result: 'NOT_SENT', note }
      jobLog(j, 'RECONCILED', `Confirmed not sent - ${note}`)
      campaignTarget(data, j, 'FAILED', j.error)
    } else {
      throw fail(400, 'result must be SENT or NOT_SENT')
    }
    bump()
    return ok(jobView(j, data))
  })

  router.register('POST', /^\/email-send-jobs\/(\d+)\/retry$/, (req) => {
    const data = db()
    const j = jobOf(data, toInt(req.params[0], -1))
    if (!j) throw fail(404, `Send job ${req.params[0]} not found`)
    if (j.status !== 'FAILED') throw fail(409, 'Only failed jobs can be retried')
    if (j.permanent) throw fail(409, 'Permanent failure (5xx) - do not retry; check the address or suppress it')
    const q = payload(req)
    if (q.approved !== true) throw fail(422, 'Retrying requires a new human approval')
    const pc = precheck(data, {
      accountId: q.accountId ?? j.accountId,
      companyId: j.companyId,
      contactId: j.contactId,
      to: j.to,
      subject: j.subject,
      body: j.body,
    })
    if (pc.blocking.length) {
      throw fail(409, `Pre-send checks failed: ${pc.blocking.map((b) => b.message).join('; ')}`, pc.blocking.map((b) => b.message))
    }
    const now = Date.now()
    const n: MockSendJob = {
      ...j,
      id: data.seq.JOB++ + 100001,
      status: 'QUEUED',
      scheduleAt: now,
      finishedAt: null,
      error: null,
      permanent: false,
      reconcile: null,
      emailId: null,
      workerChecks: null,
      checks: pc,
      approvedAt: now,
      approvedBy: 'Owner',
      events: [
        { at: now, event: 'APPROVED', detail: `Retry of ${j.id} approved by Owner` },
        { at: now, event: 'QUEUED', detail: 'Queued for the sending worker' },
      ],
    }
    data.email.jobs.push(n)
    jobLog(j, 'RETRIED', `New attempt ${n.id}`)
    if (j.campaignId) {
      const cp = campOf(data, j.campaignId)
      const t = cp?.targets.find((x) => x.jobId === j.id)
      if (t) {
        t.jobId = n.id
        t.status = 'QUEUED'
      }
      if (cp?.status === 'COMPLETED') cp.status = 'RUNNING'
    }
    bump()
    ensureTicker()
    return ok(jobView(n, data))
  })

  // ---------------------------------------------------------------- T13 campaigns

  router.register('GET', /^\/email-campaigns$/, (req) => {
    const data = db()
    const q = req.query
    const all = visible(data.email.campaigns).map((c) => {
      if (c.status === 'SCHEDULED' && c.scheduleAt && c.scheduleAt <= Date.now()) {
        c.status = 'RUNNING'
        c.startedAt = c.scheduleAt
      }
      return campView(c, data)
    })
    const count = (s: string): number => all.filter((c) => c.status === s).length
    const stats: CampaignStats = {
      total: all.length,
      DRAFT: count('DRAFT'),
      SCHEDULED: count('SCHEDULED'),
      RUNNING: count('RUNNING'),
      COMPLETED: count('COMPLETED'),
      PAUSED: count('PAUSED'),
      CANCELLED: count('CANCELLED'),
    }
    let rows = all.filter((c) => hasKeyword(q.keyword, c.id, c.name))
    if (q.status) rows = rows.filter((c) => c.status === q.status)
    return ok({ ...paginate(sortRows(rows, q.sort, 'createdAt,desc'), q.page, q.size), stats })
  })

  router.register('GET', /^\/email-campaigns\/(\d+)$/, (req) => {
    const data = db()
    const cp = campOf(data, toInt(req.params[0], -1))
    if (!cp) throw fail(404, `Campaign ${req.params[0]} not found`)
    const v = campView(cp, data)
    return ok({
      ...v,
      targets: cp.targets.map((t) => {
        const j = t.jobId ? jobOf(data, t.jobId) : undefined
        const x = t.contactId ? contactOf(data, t.contactId) : undefined
        return {
          ...t,
          status: j?.status ?? t.status,
          companyName: anyCompany(data, t.companyId)?.companyName ?? null,
          contactName: x?.fullName ?? null,
          reason: j?.error ?? t.reason ?? null,
          sentAt: j?.finishedAt ?? null,
        }
      }),
    })
  })

  const campaignTargets = (q: Record<string, unknown>, data: Db): MockEmailCampaign['targets'] => {
    const targets = (q.targets as CampTargetInput[] | undefined) ?? []
    return targets.map((t) => {
      const x = contactOf(data, t.contactId)
      return {
        companyId: toInt(t.companyId, 0),
        contactId: t.contactId || null,
        email: x?.email ?? null,
        status: 'DRAFT',
        jobId: null,
        reason: null,
      }
    })
  }

  router.register('POST', /^\/email-campaigns$/, (req) => {
    const data = db()
    const q = payload(req)
    const f = campFields(q)
    const cp: MockEmailCampaign = {
      id: data.seq.CMP++ + 100001,
      name: f.name,
      templateId: f.templateId,
      accountId: f.accountId ?? 0,
      status: 'DRAFT',
      scheduleAt: null,
      createdAt: Date.now(),
      approvedAt: null,
      approvedBy: null,
      targets: campaignTargets(q, data),
    }
    data.email.campaigns.push(cp)
    if (q.approve) {
      if (!cp.templateId || !cp.accountId) throw fail(400, 'Template and account are required to start')
      try {
        launchCampaign(data, cp, q, Date.now())
      } catch (e) {
        data.email.campaigns.splice(data.email.campaigns.indexOf(cp), 1)
        throw e
      }
    }
    bump()
    return ok(campView(cp, data))
  })

  router.register('PUT', /^\/email-campaigns\/(\d+)$/, (req) => {
    const data = db()
    const cp = campOf(data, toInt(req.params[0], -1))
    if (!cp) throw fail(404, `Campaign ${req.params[0]} not found`)
    if (cp.status !== 'DRAFT') throw fail(409, 'Only draft campaigns can be edited')
    const q = payload(req)
    const f = campFields(q)
    cp.name = f.name
    cp.templateId = f.templateId
    cp.accountId = f.accountId ?? 0
    cp.targets = campaignTargets(q, data)
    if (q.approve) {
      if (!cp.templateId || !cp.accountId) throw fail(400, 'Template and account are required to start')
      launchCampaign(data, cp, q, Date.now())
    }
    bump()
    return ok(campView(cp, data))
  })

  router.register('POST', /^\/email-campaigns\/check$/, (req) => {
    const data = db()
    const q = payload(req)
    const rows = campCheck(data, q)
    const a = acct(data, q.accountId)
    const okN = rows.filter((r) => r.ok).length
    const result: CampaignCheckResult = {
      rows,
      sendable: okN,
      blocked: rows.length - okN,
      warnings: rows.filter((r) => r.warnings.length).length,
      account: a
        ? {
            email: a.email,
            limit: a.dailyLimit,
            sentToday: sentToday(a, data),
            daysNeeded: Math.max(1, Math.ceil((okN + sentToday(a, data)) / a.dailyLimit)),
          }
        : { email: '', limit: 0, sentToday: 0, daysNeeded: 0 },
    }
    return ok(result)
  })

  router.register('POST', /^\/email-campaigns\/(\d+)\/pause$/, (req) => {
    const data = db()
    const cp = campOf(data, toInt(req.params[0], -1))
    if (!cp) throw fail(404, `Campaign ${req.params[0]} not found`)
    if (cp.status !== 'RUNNING' && cp.status !== 'SCHEDULED') {
      throw fail(409, 'Only running or scheduled campaigns can be paused')
    }
    let pausedJobs = 0
    for (const t of cp.targets) {
      const j = t.jobId ? jobOf(data, t.jobId) : undefined
      if (j && j.status === 'QUEUED') {
        j.status = 'PAUSED'
        jobLog(j, 'PAUSED', 'Campaign paused by Owner')
        t.status = 'PAUSED'
        pausedJobs += 1
      }
    }
    cp.status = 'PAUSED'
    cp.pausedAt = Date.now()
    bump()
    return ok({ ...campView(cp, data), pausedJobs })
  })

  router.register('POST', /^\/email-campaigns\/(\d+)\/resume$/, (req) => {
    const data = db()
    const cp = campOf(data, toInt(req.params[0], -1))
    if (!cp) throw fail(404, `Campaign ${req.params[0]} not found`)
    if (cp.status !== 'PAUSED') throw fail(409, 'Only paused campaigns can be resumed')
    const a = acct(data, cp.accountId)
    if (!a || !a.enabled || a.smtpStatus !== 'CONNECTED') {
      throw fail(409, `${a?.email ?? 'Account'}: SMTP not connected - fix the account first`)
    }
    let requeued = 0
    let blocked = 0
    for (const t of cp.targets) {
      const j = t.jobId ? jobOf(data, t.jobId) : undefined
      if (!j || j.status !== 'PAUSED') continue
      const pc = precheck(data, {
        accountId: j.accountId,
        companyId: j.companyId,
        contactId: j.contactId,
        to: j.to,
        subject: j.subject,
        body: j.body,
        excludeJobId: j.id,
        worker: true,
      })
      const blocks = pc.blocking.filter((b) => b.key !== 'limit')
      if (blocks.length) {
        j.status = 'BLOCKED'
        j.finishedAt = Date.now()
        j.error = `Blocked on resume: ${blocks.map((b) => b.message).join('; ')}`
        jobLog(j, 'BLOCKED', j.error)
        t.status = 'BLOCKED'
        t.reason = j.error
        blocked += 1
      } else {
        j.status = 'QUEUED'
        j.scheduleAt = Math.max(j.scheduleAt || 0, Date.now())
        jobLog(j, 'RESUMED', 'Re-checked and re-queued')
        t.status = 'QUEUED'
        requeued += 1
      }
    }
    cp.status = requeued ? 'RUNNING' : 'COMPLETED'
    if (!requeued) cp.completedAt = Date.now()
    cp.pausedAt = null
    if (!cp.startedAt) cp.startedAt = Date.now()
    bump()
    ensureTicker()
    return ok({ ...campView(cp, data), requeued, blocked })
  })

  router.register('POST', /^\/email-campaigns\/(\d+)\/cancel$/, (req) => {
    const data = db()
    const cp = campOf(data, toInt(req.params[0], -1))
    if (!cp) throw fail(404, `Campaign ${req.params[0]} not found`)
    if (cp.status === 'COMPLETED' || cp.status === 'CANCELLED') {
      throw fail(409, `Campaign is already ${cp.status.toLowerCase()}`)
    }
    let cancelledJobs = 0
    for (const t of cp.targets) {
      const j = t.jobId ? jobOf(data, t.jobId) : undefined
      if (j && (j.status === 'QUEUED' || j.status === 'PAUSED')) {
        j.status = 'CANCELLED'
        j.finishedAt = Date.now()
        jobLog(j, 'CANCELLED', 'Campaign cancelled by Owner')
        t.status = 'CANCELLED'
        cancelledJobs += 1
      }
      if (!t.jobId && t.status === 'DRAFT') t.status = 'CANCELLED'
    }
    cp.status = 'CANCELLED'
    cp.completedAt = Date.now()
    bump()
    return ok({ ...campView(cp, data), cancelledJobs })
  })

  // ---------------------------------------------------------------- T13 inbox

  router.register('GET', /^\/emails$/, (req) => {
    const data = db()
    const q = req.query
    const all = visible(data.emails)
      .filter((e): e is MockInboundEmail => isInbound(e))
      .map((e) => inView(e, data))
    const stats: InboxStats = {
      all: all.length,
      unread: all.filter((e) => !e.isRead).length,
      unhandled: all.filter((e) => !e.handled && e.kind === 'REPLY').length,
      unmatched: all.filter((e) => e.association === 'UNMATCHED').length,
      system: all.filter((e) => e.kind !== 'REPLY').length,
    }
    let rows = all
    const f = String(q.filter ?? 'ALL')
    if (f === 'UNHANDLED') rows = rows.filter((e) => !e.handled && e.kind === 'REPLY')
    else if (f === 'UNMATCHED') rows = rows.filter((e) => e.association === 'UNMATCHED')
    else if (f === 'SYSTEM') rows = rows.filter((e) => e.kind !== 'REPLY')
    else if (f === 'UNREAD') rows = rows.filter((e) => !e.isRead)
    if (q.accountId) rows = rows.filter((e) => e.accountId === toInt(q.accountId, -1))
    rows = rows.filter((e) => hasKeyword(q.keyword, e.fromEmail, e.subject, e.companyName, e.preview))
    return ok({ ...paginate(sortRows(rows, q.sort, 'at,desc'), q.page, q.size), stats })
  })

  router.register('GET', /^\/emails\/(\d+)$/, (req) => {
    const data = db()
    const e = data.emails.find((x): x is MockInboundEmail => isInbound(x) && x.id === toInt(req.params[0], -1))
    if (!e) throw fail(404, `Email ${req.params[0]} not found`)
    const c = e.companyId ? anyCompany(data, e.companyId) : undefined
    const x = e.contactId ? contactOf(data, e.contactId) : undefined
    const thread = e.companyId
      ? data.emails
          .filter((o) => o.id !== e.id && o.companyId === e.companyId)
          .sort((a, b) => b.at - a.at)
          .slice(0, 12)
          .map((o) => ({
            id: o.id,
            direction: o.direction,
            kind: isInbound(o) ? (o.kind ?? null) : null,
            subject: o.subject ?? '',
            at: o.at,
            from: isInbound(o) ? (o.from ?? null) : null,
            to: o.to ?? null,
            smtpStatus: isOutbound(o) ? o.smtpStatus : null,
            bounced: isOutbound(o) ? !!o.bounced : false,
            body: isInbound(o) ? (o.body ?? '') : '',
          }))
      : []
    const s = suppressionFor(data, e.from)
    return ok({
      ...inView(e, data),
      body: e.body ?? '',
      matchedBy: e.matchedBy ?? null,
      inReplyTo: e.inReplyTo ?? null,
      messageId: e.messageId ?? null,
      handledAt: e.handledAt ? iso(e.handledAt) : null,
      handledNote: e.handledNote ?? null,
      analysis: (e.analysis as InboxAnalysis | null) ?? null,
      thread,
      company: c
        ? {
            id: c.id,
            companyName: c.companyName,
            countryCode: c.countryCode,
            leadStatus: c.leadStatus,
            leadGrade: c.leadGrade ?? 'UNKNOWN',
            website: c.website ?? null,
            archived: !!c.archivedAt,
          }
        : null,
      contact: x
        ? { id: x.id, fullName: x.fullName, jobTitle: x.jobTitle, email: x.email, emailStatus: x.emailStatus }
        : null,
      suppressed: !!s,
      suppressedReason: s?.reason ?? null,
    })
  })

  const mailOf = (data: Db, id: unknown): MockInboundEmail => {
    const e = data.emails.find((x): x is MockInboundEmail => isInbound(x) && x.id === toInt(id, -1))
    if (!e) throw fail(404, `Email ${String(id)} not found`)
    return e
  }

  router.register('POST', /^\/emails\/(\d+)\/read$/, (req) => {
    const data = db()
    const e = mailOf(data, req.params[0])
    if (!e.read) {
      e.read = true
      bump()
    }
    return ok({ id: e.id, read: true })
  })

  router.register('POST', /^\/emails\/(\d+)\/mark-handled$/, (req) => {
    const data = db()
    const e = mailOf(data, req.params[0])
    if (e.direction !== 'INBOUND') throw fail(400, 'Only inbound emails can be handled')
    const q = payload(req)
    if (q.handled === false) {
      e.handled = false
      e.handledAt = null
      e.handledNote = null
      bump()
      return ok(inView(e, data))
    }
    if (e.association === 'UNMATCHED' && (e.kind ?? 'REPLY') === 'REPLY') {
      throw fail(409, 'Resolve the association first - the reply is not linked to a company')
    }
    e.handled = true
    e.read = true
    e.handledAt = Date.now()
    e.handledNote = one(q.note) || 'Handled by Owner'
    addActivity(data, e.companyId, 'EMAIL', `Reply #${e.id} marked handled`, e.handledNote, { kind: 'EMAIL', id: e.id }, e.handledAt)
    bump()
    return ok(inView(e, data))
  })

  router.register('POST', /^\/emails\/(\d+)\/resolve-association$/, (req) => {
    const data = db()
    const e = mailOf(data, req.params[0])
    const q = payload(req)
    const c = anyCompany(data, toInt(q.companyId, 0))
    if (!c) throw fail(400, 'Select an active company')
    const x = q.contactId ? contactOf(data, q.contactId) : undefined
    if (x && x.companyId !== c.id) throw fail(400, 'The contact does not belong to this company')
    const note = one(q.note)
    if (note.length < 3) throw fail(400, 'Explain why this message belongs to the company')
    const was = e.companyId
    e.companyId = c.id
    e.contactId = x?.id ?? null
    e.association = 'MANUAL'
    e.matchedBy = `Manual by Owner - ${note}`
    addActivity(data, c.id, 'EMAIL', `Inbound #${e.id} linked manually`, note, { kind: 'EMAIL', id: e.id }, Date.now())
    if (!was) applyInbound(data, e)
    bump()
    return ok(inView(e, data))
  })

  router.register('POST', /^\/ai\/emails\/analyze$/, (req) => {
    const data = db()
    const q = payload(req)
    const e = q.emailId ? mailOf(data, q.emailId) : null
    const tx = e ? (e.body ?? '') : String(q.text ?? '')
    if (!one(tx)) throw fail(400, 'No email text to analyze')
    const a = { ...analyzeText(tx), createdAt: Date.now(), emailId: e ? e.id : null }
    if (e) {
      e.analysis = a
      bump()
    }
    return ok(a)
  })

  // ---------------------------------------------------------------- T13 suppression list

  router.register('GET', /^\/suppressions$/, (req) => {
    const data = db()
    const q = req.query
    const all = visible(data.email.suppressions.filter((s) => s.active !== false)).map((s) => ({
      ...s,
      history: undefined,
      contacts: data.crm.contacts
        .filter(
          (x) =>
            !!x.email &&
            (s.type === 'EMAIL'
              ? x.email.toLowerCase() === s.value
              : x.email.toLowerCase().split('@')[1] === s.value || x.email.toLowerCase().split('@')[1].endsWith('.' + s.value)),
        )
        .map((x) => ({ id: x.id, fullName: x.fullName, companyId: x.companyId })),
    }))
    const count = (r: string): number => all.filter((s) => s.reason === r).length
    const stats: SuppressionStats = {
      total: all.length,
      UNSUBSCRIBED: count('UNSUBSCRIBED'),
      BOUNCED: count('BOUNCED'),
      INVALID: count('INVALID'),
      MANUAL: count('MANUAL'),
      removed: data.email.suppressions.filter((s) => s.active === false).length,
    }
    let rows = all
    if (q.reason) rows = rows.filter((s) => s.reason === q.reason)
    rows = rows.filter((s) => hasKeyword(q.keyword, s.value, s.id, s.note, s.source))
    return ok({ ...paginate(sortRows(rows, q.sort, 'addedAt,desc'), q.page, q.size), stats })
  })

  router.register('POST', /^\/suppressions$/, (req) => {
    const data = db()
    const q = payload(req)
    const type: 'EMAIL' | 'DOMAIN' = q.type === 'DOMAIN' ? 'DOMAIN' : 'EMAIL'
    const value = String(q.value ?? '').trim().toLowerCase().replace(/^@/, '')
    if (type === 'EMAIL' && !isEmail(value)) throw fail(400, `"${String(q.value ?? '')}" is not a valid email address`)
    if (type === 'DOMAIN' && !HOST.test(value)) throw fail(400, `"${String(q.value ?? '')}" is not a valid domain`)
    if (!['MANUAL', 'UNSUBSCRIBED', 'INVALID'].includes(String(q.reason))) {
      throw fail(400, 'Reason must be MANUAL, UNSUBSCRIBED or INVALID (bounces come from real DSN events)')
    }
    const note = one(q.note)
    if (q.reason === 'UNSUBSCRIBED' && note.length < 3) throw fail(400, 'Record where the unsubscribe request came from')
    const emailId = q.emailId ? toInt(q.emailId, 0) : null
    const r = addSuppression(data, {
      type,
      value,
      reason: String(q.reason),
      source: one(q.source) || (emailId ? `Inbox message #${emailId}` : 'Added by Owner'),
      note,
      by: 'Owner',
    })
    if (!r.created) {
      const sup = data.email.suppressions.find((s) => s.id === r.id)
      throw fail(409, `${value} is already suppressed (${String(sup?.reason ?? '').toLowerCase()}, ${String(r.id ?? '')})`)
    }
    if (emailId) {
      const e = data.emails.find((x): x is MockInboundEmail => isInbound(x) && x.id === emailId)
      if (e && !e.handled) {
        e.handled = true
        e.handledAt = Date.now()
        e.handledNote = `Unsubscribe confirmed - ${String(r.id ?? '')}`
      }
    }
    bump()
    const sup = data.email.suppressions.find((s) => s.id === r.id)
    return ok({ ...sup, history: undefined, affectedContacts: r.contacts.length })
  })

  router.register('DELETE', /^\/suppressions\/(\d+)$/, (req) => {
    const data = db()
    const s = data.email.suppressions.find((x) => x.id === toInt(req.params[0], -1) && x.active !== false)
    if (!s) throw fail(404, `Suppression ${req.params[0]} not found`)
    const q = payload(req)
    const evidence = one(q.evidence)
    if (evidence.length < 10) throw fail(400, 'Evidence is required to remove a suppression (at least 10 characters)')
    if (s.reason === 'UNSUBSCRIBED' && !q.consentConfirmed) {
      throw fail(422, 'Removing an unsubscribe requires a documented, explicit re-subscription by this person (TBD-13)')
    }
    s.active = false
    s.removedAt = Date.now()
    s.removedBy = 'Owner'
    s.history.push({ at: Date.now(), event: 'Removed', detail: evidence })
    for (const x of data.crm.contacts) {
      if (!x.email) continue
      const hit = s.type === 'EMAIL' ? x.email.toLowerCase() === s.value : x.email.toLowerCase().split('@')[1]?.endsWith(s.value)
      if (!hit) continue
      if (x.emailStatus === 'BOUNCED' || x.emailStatus === 'UNSUBSCRIBED') {
        if (!suppressionFor(data, x.email)) x.emailStatus = 'UNVERIFIED'
      }
    }
    bump()
    return ok({ id: s.id, removed: true })
  })

  // Refresh recovery (prototype mock-email.js last line): resume the sending worker when a restored
  // snapshot still has queued / sending jobs, so they reach ACCEPTED without another send.
  const restored = db()
  const outstanding =
    restored.email.jobs.some((j) => (j.status === 'QUEUED' && j.scheduleAt <= Date.now() + 60_000) || j.status === 'SENDING') ||
    restored.email.syncs.some((s) => s.status === 'RUNNING')
  if (outstanding) ensureTicker()
}
