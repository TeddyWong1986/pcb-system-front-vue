/**
 * Full demo seed = every module's seed. Later tasks append their collections here
 * (and bump MOCK_SCHEMA_VERSION in ../db.ts).
 */
import type { MockData } from '../types'
import { buildLeadgenSeed } from '../leadgen'
import { seedCore } from './core'
import { seedCrm } from './crm'
import { seedDatacenter } from './datacenter'
import { seedEmail } from './email'
import { seedFollowup } from './followup'
import { seedSales } from './sales'
import { seedSettings } from './settings'

export function seedAll(now: number = Date.now()): MockData {
  const core = seedCore(now)
  const companies = core.companies
  /* buildLeadgenSeed advances the S/T/R/C id counters in `lgSeq` while it replays the demo history. */
  const lgSeq: Record<string, number> = {}
  const leadgen = buildLeadgenSeed({ companies, seq: lgSeq, bump: () => undefined }, now)
  const data: MockData = {
    companies,
    archived: [],
    emails: core.emails,
    tasks: core.tasks,
    leadgen,
    datacenter: { norms: {}, cases: [], batches: [], notDup: [] },
    crm: { contacts: [], trades: [], analyses: [], activities: [] },
    email: { accounts: [], templates: [], campaigns: [], jobs: [], suppressions: [], syncs: [] },
    // T14: follow-up plan (rules FR-1..FR-5 + meta) — filled by seedFollowup below.
    followup: { rules: [], meta: { version: 0, updatedAt: now, history: [] } },
    // T15: demo settings (prototype R.settings) + AI runs/drafts start empty (prototype R.ai).
    settings: {
      productName: 'PCB / PCBA',
      autoCreateTasks: true,
      requireApprovalTemplates: true,
      defaultDailyLimit: 50,
      workingHours: { start: '09:00', end: '17:00', days: [1, 2, 3, 4, 5], timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' },
      ai: {
        provider: 'DEMO_FIXTURE',
        model: 'demo-fixture (rule-based)',
        dataSharing: 'Company profile, linked trade records and the selected email text only. No contact phone numbers.',
        maxDailyRuns: 200,
        temperature: 0.2,
        promptVersion: 'v0-demo',
        // T18: AI configuration (prototype mock-settings.js `AIS` defaults).
        baseUrl: null,
        apiKeyHint: null,
        maxTokens: 1024,
        lastTest: null,
      },
      // T18: follow-up defaults + settings audit (prototype `ST`).
      followupIntervalDays: 3,
      settingsVersion: 1,
      settingsHistory: [],
    },
    ai: { drafts: [], runs: [] },
    // T18: simulated backups (prototype `R.backups`) — filled by seedSettings below.
    backups: [],
    // T16: opportunities / RFQs / quotations (prototype `R.sales`) — filled by seedSales below.
    sales: { opps: [], rfqs: [], quotes: [] },
    seq: {
      company: Math.max(...companies.map((c) => c.id)),
      email: core.emails.length,
      task: core.tasks.length,
      // T08 persisted id counters (prototype mock-leadgen.js `M._seq`); R is shared with file imports.
      S: lgSeq.S || 0,
      T: lgSeq.T || 0,
      R: lgSeq.R || 0,
      C: lgSeq.C || 0,
      IMP: 0,
      // T09: duplicate review cases (DR-####) and import batches (IMP-####).
      DR: 0,
      I: 0,
      // T10: CRM ids (CT- / TR- / AI- / AC-).
      CT: 0,
      TR: 0,
      AI: 0,
      AC: 0,
      // T12: Email ids (JOB / TPL / CMP / SUP / SYNC).
      JOB: 0,
      TPL: 0,
      CMP: 0,
      SUP: 0,
      SYNC: 0,
      // T15: AI ids (GEN-#### drafts, RUN-##### runs).
      GEN: 0,
      RUN: 0,
      // T16: Sales ids (OPP-#### / RFQ-YYYY-#### / QT-YYYY-####).
      OPP: 0,
      RFQ: 0,
      QT: 0,
      // T18: backup ids (BK-####).
      BK: 0
    }
  }
  seedDatacenter(data, now)
  // T10: CRM records run last — the Data Center seed renames / imports companies first.
  seedCrm(data)
  // T12: Email seed runs after CRM so contacts exist for suppression seeding.
  seedEmail(data, now)
  // T14: follow-up plan runs last — rules need templates, completed tasks need accepted emails.
  seedFollowup(data, now)
  // T16: sales records run after CRM — opportunities are derived from lead statuses.
  seedSales(data, now)
  // T18: simulated backup history (prototype `R.backups`).
  seedSettings(data, now)
  return data
}
