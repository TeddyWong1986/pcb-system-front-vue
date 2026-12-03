/**
 * Email Marketing demo seed (T12; port of prototype mock-email.js `seed()`).
 *
 * Runs after the CRM seed so contacts exist for suppression seeding.
 * AC-1: Sales account, SMTP + IMAP connected, daily limit 50.
 * AC-2: Engineering account, SMTP auth failed, IMAP not tested.
 * 8 templates across the 6 categories.
 * Jobs derived from the core seed outbound emails (contactId null for core emails).
 * Suppressions derived from contacts with BOUNCED / UNSUBSCRIBED / INVALID.
 * Minimal campaigns for usedByCampaigns / usedByRules (T13 extends).
 *
 * Numeric ids (1000-based) — deviation from prototype string ids (AC-1, TPL-001) documented in
 * VUE-PROGRESS.md.
 */
import type { MockData } from '../types'
import type {
  MockCompany,
  MockContact,
  MockEmailAccount,
  MockEmailCampaign,
  MockEmailTemplate,
  MockSendJob,
  MockSuppression
} from '../types'
import { DAY, sod } from '../util'
import { CORE_COMPANY_COUNT } from './core'

/** Supported template variables (prototype mock-email.js `VARS`). Exported so handler + composer share one implementation. */
export const VARS = ['company_name', 'contact_name', 'product_name', 'sender_name', 'company_website']

const TEMPLATES: [string, string, string, string][] = [
  ['First outreach — PCB supply', 'First Outreach',
    'PCB manufacturing support for {{company_name}}',
    'Dear {{contact_name}},\n\nI came across {{company_website}} and saw that {{company_name}} works in electronics manufacturing.\n\nWe supply {{product_name}} for prototypes and volume orders. [DEMO — replace with your verified capabilities, certifications and lead times]\n\nWould a short capability overview be useful?\n\nBest regards,\n{{sender_name}}'],
  ['Day 3 — short follow-up', 'Follow-up',
    'Re: PCB manufacturing support for {{company_name}}',
    'Hi {{contact_name}},\n\nJust a short follow-up on my previous note. If PCB sourcing at {{company_name}} is handled by a colleague, I would appreciate a pointer.\n\nThank you,\n{{sender_name}}'],
  ['Day 7 — product & process', 'Product Introduction',
    '{{product_name}} for {{company_name}} — process overview',
    'Hi {{contact_name}},\n\nHere is a one-page overview of how we handle {{product_name}} orders from DFM review to final test. [DEMO — attach only approved material]\n\nHappy to answer any questions.\n\n{{sender_name}}'],
  ['PCB capability overview', 'PCB Capability Introduction',
    'Our PCB capabilities — overview for {{company_name}}',
    'Dear {{contact_name}},\n\n[DEMO capability table — fill in verified values only: layer count, min. trace/space, HDI, materials, surface finishes, certifications]\n\nLet me know which of these are relevant for {{company_name}}.\n\n{{sender_name}}'],
  ['Day 14 — case study', 'Follow-up',
    'How a similar manufacturer shortened PCB lead time',
    'Hi {{contact_name}},\n\n[DEMO case study — use only real, approved customer references]\n\nWould a similar approach be interesting for {{company_name}}?\n\n{{sender_name}}'],
  ['Day 30 — final follow-up', 'Follow-up',
    'Closing the loop — {{company_name}}',
    'Hi {{contact_name}},\n\nI will not follow up further for now. If PCB sourcing becomes relevant, just reply to this email.\n\nBest regards,\n{{sender_name}}'],
  ['Quotation cover email', 'Quotation',
    'Quotation for {{company_name}} — {{product_name}}',
    'Dear {{contact_name}},\n\nPlease find our quotation attached. [Prices, quantities and validity come from the Quotation record — never typed into the template]\n\nBest regards,\n{{sender_name}}'],
  ['Reply to customer enquiry', 'Customer Reply',
    'Re: your enquiry',
    'Dear {{contact_name}},\n\nThank you for your message. [Answer the customer’s question here]\n\nBest regards,\n{{sender_name}}']
]

// REPLIES fixture is intentionally absent: T13 seeds inbound mail from the prototype directly.

function hrand(str: string): () => number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 }
  let x = h || 1234567
  return (): number => {
    x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0
    return (x % 1000003) / 1000003
  }
}

function hash(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(16)
}

function pad(n: number, w: number): string {
  return String(n).padStart(w, '0')
}

function one(s: unknown): string {
  return s == null ? '' : String(s).replace(/[\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim()
}

function text(s: unknown): string {
  return s == null ? '' : String(s).replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F]/g, '').trim()
}

export function render(t: string, ctx: Record<string, string | null>): { text: string; missing: string[]; unknown: string[] } {
  const missing = new Set<string>()
  const unknown = new Set<string>()
  const out = String(t || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, k) => {
    if (!VARS.includes(k)) { unknown.add(k); return `{{${k}}}` }
    const v = ctx[k]
    if (v == null || v === '') { missing.add(k); return `{{${k}}}` }
    return String(v)
  })
  return { text: out, missing: [...missing], unknown: [...unknown] }
}

/** Variables used in a template string, deduplicated (prototype mock-email.js `varsIn`). */
export function varsIn(t: string): string[] {
  return [...new Set([...String(t || '').matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)].map((m) => m[1]))]
}

export function seedEmail(data: MockData, now: number): void {
  const E = data.email
  if (E.accounts.length) return

  E.accounts.push({
    id: 1001,
    name: 'Sales (demo)',
    email: 'sales@demo-seller.example',
    senderName: '[DEMO] Sales Team',
    smtpHost: 'smtp.demo-seller.example',
    smtpPort: 587,
    smtpSecurity: 'STARTTLS',
    smtpUser: 'sales@demo-seller.example',
    imapHost: 'imap.demo-seller.example',
    imapPort: 993,
    imapSecurity: 'SSL/TLS',
    imapUser: 'sales@demo-seller.example',
    authType: 'App password',
    credentialHint: '••••a1b2',
    dailyLimit: 50,
    enabled: true,
    smtpStatus: 'CONNECTED',
    imapStatus: 'CONNECTED',
    smtpMessage: 'Demo: TLS + AUTH simulated — no real server contacted',
    imapMessage: 'Demo: TLS + LOGIN simulated',
    lastTestAt: now - 2 * DAY,
    lastSyncAt: now - 3 * 3600e3,
    checkpoint: { folder: 'INBOX', uidValidity: 1700000001, lastUid: 4182 },
    createdAt: now - 60 * DAY
  })
  E.accounts.push({
    id: 1002,
    name: 'Engineering (demo)',
    email: 'engineering@demo-seller.example',
    senderName: '[DEMO] Engineering',
    smtpHost: 'smtp.demo-mail.example',
    smtpPort: 465,
    smtpSecurity: 'SSL/TLS',
    smtpUser: 'engineering@demo-seller.example',
    imapHost: 'imap.demo-mail.example',
    imapPort: 993,
    imapSecurity: 'SSL/TLS',
    imapUser: 'engineering@demo-seller.example',
    authType: 'Password',
    credentialHint: '••••9x7q',
    dailyLimit: 30,
    enabled: true,
    smtpStatus: 'AUTH_FAILED',
    imapStatus: 'NOT_TESTED',
    smtpMessage: '535 5.7.8 Authentication failed (simulated) — use an app password or OAuth (TBD-20)',
    imapMessage: null,
    lastTestAt: now - DAY,
    lastSyncAt: null,
    checkpoint: null,
    createdAt: now - 20 * DAY
  })

  const tplStart = now - 50 * DAY
  TEMPLATES.forEach(([name, cat, s, b], i) => {
    E.templates.push({
      id: 1001 + i,
      name,
      category: cat,
      language: 'EN',
      subject: s,
      body: b,
      enabled: true,
      version: 1,
      createdAt: tplStart + i * 3600e3,
      updatedAt: tplStart + i * 3600e3,
      history: []
    })
  })

  // Jobs from core outbound emails (contactId null for core emails — prototype uses e.contactId).
  const out = data.emails.filter((e) => e.direction === 'OUTBOUND').sort((a, b) => a.at - b.at)
  const r = hrand('email-seed')
  const firstOutreach = E.templates[0]
  out.forEach((e) => {
    const c = data.companies.find((c) => c.id === e.companyId)
    const tp = E.templates[/^Re:/.test(e.subject ?? '') ? 1 : 0]
    const ctx: Record<string, string | null> = {
      company_name: c?.companyName ?? null,
      contact_name: null,
      product_name: 'PCB / PCBA',
      sender_name: E.accounts[0].senderName,
      company_website: c?.website ?? null
    }
    const body = render(tp.body, ctx).text.replace(/\{\{\w+\}\}/g, 'there')
    const failed = e.smtpStatus !== 'ACCEPTED'
    const errMsg = failed ? (r() < 0.5 ? '550 5.1.1 Recipient address rejected (simulated, permanent)' : '421 4.7.0 Try again later (simulated, temporary)') : null
    const j: MockSendJob = {
      id: data.seq.JOB++ + 100001,
      campaignId: null,
      accountId: 1001,
      companyId: e.companyId,
      contactId: null,
      to: c?.domain ? `info@${c.domain}` : '',
      subject: e.subject ?? '',
      body,
      templateId: tp.id,
      templateVersion: 1,
      aiGenerated: false,
      approvedAt: e.at - 3600e3,
      approvedBy: 'Owner',
      approvalNote: null,
      scheduleAt: e.at - 60e3,
      createdAt: e.at - 3600e3,
      status: e.smtpStatus === 'ACCEPTED' ? 'ACCEPTED' : 'FAILED',
      messageId: `<demo-${e.id}.${hash(String(e.at))}@demo-seller.example>`,
      replyToEmailId: null,
      replyToMessageId: null,
      followupTaskId: null,
      checks: null,
      idempotencyKey: null,
      events: [
        { at: e.at - 3600e3, event: 'APPROVED', detail: 'Approved by Owner' },
        { at: e.at - 60e3, event: 'QUEUED' },
        { at: e.at, event: e.smtpStatus === 'ACCEPTED' ? 'ACCEPTED' : 'FAILED' }
      ],
      contentHash: hash((e.subject ?? '') + body + (c?.domain ? `info@${c.domain}` : '')),
      finishedAt: e.at,
      error: errMsg,
      permanent: failed && /^5/.test(errMsg!),
      emailId: e.id
    }
    E.jobs.push(j)
  })

  // One UNKNOWN result so manual reconciliation (T13) is demonstrable: the SMTP session ended
  // without a clear answer — the system never resends automatically.
  const uncertain = E.jobs.find((j) => j.status === 'ACCEPTED')
  if (uncertain) {
    const at = uncertain.finishedAt ?? uncertain.approvedAt
    E.jobs.push({
      ...uncertain,
      id: data.seq.JOB++ + 100001,
      status: 'UNKNOWN',
      messageId: `<demo-unknown-job-${data.seq.JOB}@demo-seller.example>`,
      createdAt: at + 600e3,
      approvedAt: at + 600e3,
      scheduleAt: at + 900e3,
      finishedAt: at + 1200e3,
      error: 'SMTP session ended without a clear response (simulated)',
      permanent: false,
      emailId: null,
      checks: null,
      events: [
        { at: at + 600e3, event: 'APPROVED', detail: 'Approved by Owner' },
        { at: at + 900e3, event: 'QUEUED' },
        { at: at + 1200e3, event: 'UNKNOWN', detail: 'Connection closed before the server replied' }
      ]
    })
  }

  // Suppressions from contacts with BOUNCED / UNSUBSCRIBED / INVALID.
  data.crm.contacts.forEach((x) => {
    if (x.email && ['BOUNCED', 'UNSUBSCRIBED', 'INVALID'].includes(x.emailStatus ?? '')) {
      const already = E.suppressions.some((s) => s.active && s.type === 'EMAIL' && s.value === x.email)
      if (!already) {
        E.suppressions.push({
          id: data.seq.SUP++ + 100001,
          type: 'EMAIL',
          value: x.email,
          reason: x.emailStatus!,
          source: x.emailStatus === 'BOUNCED' ? 'Bounce DSN (demo history)' : x.emailStatus === 'UNSUBSCRIBED' ? 'Reply "please remove us" confirmed by Owner (demo)' : 'Marked invalid by Owner (demo)',
          note: null,
          active: true,
          addedAt: x.updatedAt || now - 10 * DAY,
          removedAt: null,
          removedBy: null,
          history: []
        })
      }
    }
  })
  E.suppressions.push({
    id: data.seq.SUP++ + 100001,
    type: 'DOMAIN',
    value: 'competitor-demo.example',
    reason: 'MANUAL',
    source: 'Owner',
    note: 'Competitor — never contact',
    active: true,
    addedAt: now - 30 * DAY,
    removedAt: null,
    removedBy: null,
    history: []
  })

  // Campaigns (prototype `mkCamp` / `pickTargets`): one per status so the Campaigns page
  // shows the same roll-up the prototype shows (Draft 1 / Scheduled 1 / Paused 1 / Completed 1).
  const EXCLUDED = ['DO_NOT_CONTACT', 'WON', 'LOST']
  const suppressed = (email: string | null | undefined): boolean =>
    !!email &&
    E.suppressions.some(
      (s) =>
        s.active &&
        ((s.type === 'EMAIL' && s.value === email.toLowerCase()) ||
          (s.type === 'DOMAIN' && email.toLowerCase().endsWith('.' + s.value))),
    )
  /** Best contact of a company: not archived, has an email, VALID/UNVERIFIED, not suppressed. */
  const pickContact = (companyId: number): MockContact | null => {
    const cts = data.crm.contacts.filter(
      (x) =>
        x.companyId === companyId &&
        !x.archived &&
        !!x.email &&
        ['VALID', 'UNVERIFIED'].includes(x.emailStatus ?? '') &&
        !suppressed(x.email),
    )
    if (!cts.length) return null
    return (cts.find((x) => x.emailStatus === 'VALID') ?? cts[0]) as MockContact
  }
  /** Prototype `pickTargets` - n targets from one country (stopped companies excluded). */
  const pickTargets = (cc: string, n: number): { company: MockCompany; contact: MockContact; email: string }[] => {
    const rows: { company: MockCompany; contact: MockContact; email: string }[] = []
    for (const c of data.companies) {
      if (rows.length >= n) break
      if (c.countryCode !== cc || EXCLUDED.includes(c.leadStatus)) continue
      const x = pickContact(c.id)
      if (x) rows.push({ company: c, contact: x, email: x.email as string })
    }
    return rows
  }
  const mkTarget = (
    company: MockCompany,
    contact: MockContact,
    email: string,
    tp: MockEmailTemplate,
    a: MockEmailAccount,
    status: 'QUEUED' | 'PAUSED',
    scheduleAt: number | null,
    approvedAt: number,
    events: { at: number; event: string; detail?: string }[],
  ): MockSendJob => {
    const ctx: Record<string, string | null> = {
      company_name: company.companyName,
      contact_name: contact.fullName,
      product_name: 'PCB / PCBA',
      sender_name: a.senderName,
      company_website: company.website
    }
    const subject = render(tp.subject, ctx).text
    const body = render(tp.body, ctx).text
    const j: MockSendJob = {
      id: data.seq.JOB++ + 100001,
      campaignId: null,
      accountId: a.id,
      companyId: company.id,
      contactId: contact.id,
      to: email,
      subject,
      body,
      templateId: tp.id,
      templateVersion: tp.version,
      aiGenerated: false,
      approvedAt,
      approvedBy: 'Owner',
      approvalNote: null,
      scheduleAt: scheduleAt ?? approvedAt,
      createdAt: approvedAt,
      status,
      messageId: `<demo-campaign-${data.seq.JOB}.${hash(String(approvedAt))}@${a.email.split('@')[1]}>`,
      replyToEmailId: null,
      replyToMessageId: null,
      followupTaskId: null,
      checks: null,
      idempotencyKey: null,
      events,
      contentHash: hash(subject + body),
      finishedAt: null,
      error: null
    }
    E.jobs.push(j)
    return j
  }
  const cpId = (name: string, templateId: number, accountId: number, status: MockEmailCampaign['status'], scheduleAt: number | null, targets: MockEmailCampaign['targets'], createdAt: number, approvedAt: number | null): number => {
    const id = data.seq.CMP++ + 100001
    E.campaigns.push({
      id,
      name,
      templateId,
      accountId,
      status,
      scheduleAt,
      createdAt,
      approvedAt,
      approvedBy: approvedAt ? 'Owner' : null,
      targets
    })
    return id
  }

  // UK PAUSED — 5 targets, jobs parked (worker re-checks on resume).
  {
    const approvedAt = now - 2 * DAY - 3600e3
    const cp = cpId(
      '[DEMO] UK EMS — first outreach',
      firstOutreach.id,
      1001,
      'PAUSED',
      null,
      [],
      now - 2 * DAY,
      approvedAt,
    )
    const rows = pickTargets('GB', 5)
    rows.forEach(({ company, contact, email }) => {
      const job = mkTarget(company, contact, email, firstOutreach, E.accounts[0], 'PAUSED', null, approvedAt, [
        { at: approvedAt, event: 'APPROVED', detail: 'Approved by Owner' },
        { at: approvedAt + 60e3, event: 'QUEUED' },
        { at: approvedAt + 120e3, event: 'PAUSED', detail: 'Campaign paused by Owner' }
      ])
      job.campaignId = cp
      E.campaigns.find((c) => c.id === cp)!.targets.push({
        companyId: company.id,
        contactId: contact.id,
        email,
        status: 'PAUSED',
        jobId: job.id,
        reason: 'Campaign paused'
      })
    })
  }

  // France DRAFT — 4 targets, not approved yet (no jobs).
  {
    const rows = pickTargets('FR', 4)
    cpId(
      '[DEMO] PCB capability overview — France',
      E.templates[3].id,
      1001,
      'DRAFT',
      null,
      rows.map(({ company, contact, email }) => ({
        companyId: company.id,
        contactId: contact.id,
        email,
        status: 'DRAFT',
        jobId: null,
        reason: null
      })),
      now - DAY,
      null
    )
  }

  // Netherlands SCHEDULED — 3 targets, queued for tomorrow 09:00.
  {
    const approvedAt = now - DAY - 3600e3
    const scheduleAt = ((): number => {
      const at = new Date(sod(now) + DAY)
      at.setHours(9, 0, 0, 0)
      return at.getTime()
    })()
    const cp = cpId(
      '[DEMO] First outreach — Netherlands',
      firstOutreach.id,
      1001,
      'SCHEDULED',
      scheduleAt,
      [],
      now - DAY,
      approvedAt
    )
    const rows = pickTargets('NL', 3)
    rows.forEach(({ company, contact, email }) => {
      const job = mkTarget(company, contact, email, firstOutreach, E.accounts[0], 'QUEUED', scheduleAt, approvedAt, [
        { at: approvedAt, event: 'APPROVED', detail: 'Approved by Owner' },
        { at: approvedAt + 60e3, event: 'QUEUED', detail: `Scheduled for ${new Date(scheduleAt).toISOString().slice(0, 16).replace('T', ' ')}` }
      ])
      job.campaignId = cp
      E.campaigns.find((c) => c.id === cp)!.targets.push({
        companyId: company.id,
        contactId: contact.id,
        email,
        status: 'QUEUED',
        jobId: job.id,
        reason: null
      })
    })
  }

  // Germany COMPLETED — targets roll up from the existing DE first-outreach jobs.
  {
    const cp = cpId(
      '[DEMO] Germany rollout',
      firstOutreach.id,
      1001,
      'COMPLETED',
      null,
      [],
      now - 20 * DAY,
      now - 20 * DAY - 3600e3
    )
    const de = data.companies.filter((c) => c.countryCode === 'DE' && !EXCLUDED.includes(c.leadStatus))
    for (const c of de) {
      const job = E.jobs.find((j) => j.companyId === c.id && j.templateId === firstOutreach.id && !j.campaignId)
      if (!job) continue
      const contact = pickContact(c.id)
      job.campaignId = cp
      E.campaigns.find((x) => x.id === cp)!.targets.push({
        companyId: c.id,
        contactId: contact?.id ?? '',
        email: job.to,
        status: job.status as MockEmailCampaign['targets'][number]['status'],
        jobId: job.id,
        reason: null
      })
      if (contact && !suppressed(contact.email)) job.contactId = contact.id
    }
  }

  // Inbox fixture (prototype mock-email.js REPLIES): matched replies, an unmatched reply,
  // auto-replies and a bounce. Auto-replies / bounces never count as replies.
  const answered = E.jobs.filter((j) => j.status === 'ACCEPTED' && j.contactId).slice(0, 5)
  let mailId = Math.max(0, ...data.emails.map((e) => e.id)) + 1
  const domain = E.accounts[0].email.split('@')[1]
  const fixtures: {
    job: (typeof answered)[number]
    kind?: 'REPLY' | 'AUTO_REPLY' | 'BOUNCE'
    handled: boolean
    read: boolean
    subject: string
    body: string
    offset: number
  }[] = answered.map((job, i) => ({
    job,
    kind: i === 3 ? 'AUTO_REPLY' : 'REPLY',
    handled: i === 0,
    read: i < 2,
    subject:
      i === 3
        ? `Automatic reply: ${job.subject}`
        : i === 0
          ? `Re: ${job.subject}`
          : i === 1
            ? `Re: ${job.subject} — please remove me`
            : `Re: ${job.subject}`,
    body:
      i === 3
        ? 'I am out of the office until Monday. For urgent PCB requests contact sales@example.com.'
        : i === 0
          ? 'Thanks for the details. We are reviewing the quote and will come back with quantities this week.'
          : i === 1
            ? 'Please remove us from your mailing list. We are not interested.'
            : i === 2
              ? 'Could you confirm the lead time for 8-layer ENIG boards and the MOQ?'
              : 'Please send the capability deck — we have a new EMS line starting next quarter.',
    offset: i + 1,
  }))
  if (answered.length && !fixtures.some((f) => f.kind === 'AUTO_REPLY')) {
    fixtures.push({
      job: answered[0],
      kind: 'AUTO_REPLY',
      handled: false,
      read: false,
      subject: `Automatic reply: ${answered[0].subject}`,
      body: 'I am out of the office until Monday. For urgent PCB requests contact sales@example.com.',
      offset: 2,
    })
  }
  for (const f of fixtures) {
    const contact = data.crm.contacts.find((c) => c.id === f.job.contactId)
    const from = contact?.email ?? f.job.to
    const at = (f.job.finishedAt ?? f.job.approvedAt) + f.offset * 3600e3
    data.emails.push({
      id: mailId++,
      companyId: f.job.companyId,
      direction: 'INBOUND',
      handled: f.handled,
      kind: f.kind,
      at,
      subject: f.subject,
      from,
      to: E.accounts[0].email,
      body: f.body,
      contactId: f.job.contactId,
      accountId: f.job.accountId,
      read: f.read,
      association: 'MATCHED',
      matchedBy: 'In-Reply-To',
      inReplyTo: f.job.messageId,
      messageId: `<demo-reply-${mailId}.${hash(from + at)}@${from.split('@')[1]}>`,
      handledAt: f.handled ? at + 1800e3 : null,
      handledNote: f.handled ? 'Answered by Owner (demo)' : null,
      analysis: null,
      rfqId: null,
      bouncedAddress: null,
    })
  }
  // A bounce DSN (never a reply).
  const bounceJob = E.jobs.find((j) => j.status === 'FAILED')
  const bouncedSup = E.suppressions.find((s) => s.reason === 'BOUNCED' && s.type === 'EMAIL')
  const bounceTo = bounceJob?.to ?? bouncedSup?.value ?? null
  const bounceCompany = bounceJob?.companyId ?? data.crm.contacts.find((c) => c.email === bounceTo)?.companyId ?? 0
  if (bounceTo) {
    data.emails.push({
      id: mailId++,
      companyId: bounceCompany,
      direction: 'INBOUND',
      handled: false,
      kind: 'BOUNCE',
      at: bounceJob?.finishedAt ?? now - 2 * DAY,
      subject: 'Undelivered Mail Returned to Sender',
      from: 'MAILER-DAEMON@' + domain,
      to: E.accounts[0].email,
      body: `The address ${bounceTo} rejected the message: 550 mailbox unavailable.`,
      contactId: bounceJob?.contactId ?? null,
      accountId: E.accounts[0].id,
      read: false,
      association: 'MATCHED',
      matchedBy: 'Bounce address',
      inReplyTo: bounceJob?.messageId ?? null,
      messageId: `<demo-dsn-${mailId}@${domain}>`,
      handledAt: null,
      handledNote: null,
      analysis: null,
      rfqId: null,
      bouncedAddress: bounceTo,
    })
  }
  // An unknown sender that matches no company: manual association required.
  data.emails.push({
    id: mailId++,
    companyId: 0,
    direction: 'INBOUND',
    handled: false,
    kind: 'REPLY',
    at: now - 3 * 3600e3,
    subject: 'PCB prototype inquiry — 50 pcs',
    from: 'procurement@unknown-demo.example',
    to: E.accounts[0].email,
    body: 'Hello, we found your website and need 50 prototype boards (4-layer, ENIG). Please quote.',
    contactId: null,
    accountId: E.accounts[0].id,
    read: false,
    association: 'UNMATCHED',
    matchedBy: null,
    inReplyTo: null,
    messageId: `<demo-unknown-${mailId}@unknown-demo.example>`,
    handledAt: null,
    handledNote: null,
    analysis: null,
    rfqId: null,
    bouncedAddress: null,
  })
}
