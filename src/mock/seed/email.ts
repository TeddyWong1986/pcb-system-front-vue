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
import type { MockEmailAccount, MockEmailTemplate, MockSendJob, MockSuppression } from '../types'
import { DAY } from '../util'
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

  // Minimal campaign for usedByCampaigns (template 0 used by a PAUSED campaign).
  const cpId = data.seq.CMP++ + 100001
  E.campaigns.push({
    id: cpId,
    name: '[DEMO] UK EMS — first outreach',
    templateId: firstOutreach.id,
    accountId: 1001,
    status: 'PAUSED',
    scheduleAt: null,
    createdAt: now - 2 * DAY,
    approvedAt: null,
    approvedBy: null,
    targets: []
  })
}
