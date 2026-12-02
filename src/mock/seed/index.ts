/**
 * Full demo seed = every module's seed. Later tasks append their collections here
 * (and bump MOCK_SCHEMA_VERSION in ../db.ts).
 */
import type { MockData } from '../types'
import { buildLeadgenSeed } from '../leadgen'
import { seedCore } from './core'
import { seedCrm } from './crm'
import { seedDatacenter } from './datacenter'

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
      AC: 0
    }
  }
  seedDatacenter(data, now)
  // T10: CRM records run last — the Data Center seed renames / imports companies first.
  seedCrm(data)
  return data
}
