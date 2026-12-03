/**
 * Email mock handlers - T12 (Email Accounts / Email Templates / EmailComposer).
 *
 * Behaviour mirrors the prototype `ui/prototype/assets/mock-email.js` (connection tests and
 * inbox synchronisation are simulated - no real mail server is contacted) and the prototype email
 * pages (`pages-email.js`).
 *
 * Deviations from the prototype, all conservative:
 * - `usedByRules` is always `[]`: the Vue mock has no follow-up-rule data (T13).
 * - Seeded send jobs never report `replied`: core inbound emails carry no contactId, so the
 *   prototype's reply match cannot succeed on seed data.
 * - The suppression management endpoints themselves are T13; the pre-send check reads the
 *   collection seeded in seed/email.ts.
 */
import type { MockRouter, MockRequest } from '../adapter'
import type {
  EmailAccountView,
  EmailTemplateView,
  EmailPreviewResult,
  PrecheckCheck,
  PrecheckResult,
  SendJob,
} from '@/types'
import type {
  MockCompany,
  MockContact,
  MockData,
  MockEmail,
  MockEmailAccount,
  MockEmailTemplate,
  MockInboundEmail,
  MockSendJob,
  MockSync,
} from '../types'
import { getMockDb } from '../db'
import { DAY, fail, ok, paginate, sod, toInt } from '../util'
import { addActivity, anyCompany, isEmail } from '../crm'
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
    id: a.id,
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
    id: t.id,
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
      e.direction === 'INBOUND' &&
      e.companyId === j.companyId &&
      (!e.kind || e.kind === 'REPLY') &&
      (!contact || !e.contactId || e.contactId === contact.id) &&
      e.at > (j.finishedAt ?? Infinity),
  )
  const bouncedRecord = db.emails.find(
    (e) => e.direction === 'OUTBOUND' && e.jobId === j.id && e.bounced,
  )
  return {
    id: j.id,
    campaignId: j.campaignId,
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
    campaignName: null,
    replied: !!reply,
    replyId: reply?.id ?? null,
    bounced: !!bouncedRecord,
    sentAt: j.finishedAt ?? null,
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
  const replyTo = q.replyToEmailId ? Number(q.replyToEmailId) : null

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
        e.direction === 'INBOUND' &&
        (!e.kind || e.kind === 'REPLY') &&
        !e.handled &&
        e.companyId === c.id &&
        (!x || !e.contactId || e.contactId === x.id) &&
        e.id !== replyTo,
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

function finishSend(db: Db, j: MockSendJob, now: number): void {
  const a = acct(db, j.accountId)
  const r = Math.random()
  const res = !a || a.smtpStatus !== 'CONNECTED' ? 'AUTH' : r < 0.9 ? 'ACCEPTED' : r < 0.95 ? 'FAILED' : 'UNKNOWN'
  j.finishedAt = now
  if (res === 'ACCEPTED') {
    j.status = 'ACCEPTED'
    j.error = null
    jobLog(j, 'ACCEPTED', '250 2.0.0 OK - SMTP accepted; delivery is not proven')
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
  }
  s.duplicates = Math.floor(r() * 3)
  s.found = s.new + s.duplicates
  s.status = 'COMPLETED'
  s.finishedAt = now
  a.lastSyncAt = now
  if (a.checkpoint) a.checkpoint.lastUid = (a.checkpoint.lastUid ?? 0) + s.found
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
      j.status = 'SENDING'
      jobLog(j, 'SENDING', 'SMTP session opened (simulated)')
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
    rows.sort((x, y) => (x.category === y.category ? x.id - y.id : x.category.localeCompare(y.category)))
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
    if (!t) throw fail(404, `Template ${req.params[0]} not found`)
    const q = payload(req)
    if (q.version !== undefined && q.version !== null && toInt(q.version, -1) !== t.version) {
      throw fail(409, `Version conflict - template is now v${t.version}. Reload and try again.`)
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
    if (usedBy.length) throw fail(409, `Template is used by ${usedBy.join(', ')} - disable it instead`, usedBy)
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
    const tp = q.templateId ? data.email.templates.find((t) => t.id === toInt(q.templateId, -1)) : undefined
    const reply = q.replyToEmailId ? data.emails.find((e) => e.id === toInt(q.replyToEmailId, -1)) : undefined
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
      replyToEmailId: reply?.id ?? null,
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
}
