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
      SYNC: 0
    }
  }
  seedDatacenter(data, now)
  // T10: CRM records run last — the Data Center seed renames / imports companies first.
  seedCrm(data)
  // T12: Email seed runs after CRM so contacts exist for suppression seeding.
  seedEmail(data, now)
  // T14: follow-up plan runs last — rules need templates, completed tasks need accepted emails.
  seedFollowup(data, now)
  return data
}
