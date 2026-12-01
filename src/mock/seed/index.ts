/**
 * Full demo seed = every module's seed. Later tasks append their collections here
 * (and bump MOCK_SCHEMA_VERSION in ../db.ts).
 */
import type { MockData } from '../types'
import { buildLeadgenSeed } from '../leadgen'
import { seedCore } from './core'

export function seedAll(now: number = Date.now()): MockData {
  const core = seedCore(now)
  const companies = core.companies
  /* buildLeadgenSeed advances the S/T/R/C id counters in `lgSeq` while it replays the demo history. */
  const lgSeq: Record<string, number> = {}
  const leadgen = buildLeadgenSeed({ companies, seq: lgSeq, bump: () => undefined }, now)
  return {
    companies,
    archived: [],
    emails: core.emails,
    tasks: core.tasks,
    leadgen,
    seq: {
      company: Math.max(...companies.map((c) => c.id)),
      email: core.emails.length,
      task: core.tasks.length,
      // T08 persisted id counters (prototype mock-leadgen.js `M._seq`); R is shared with file imports.
      S: lgSeq.S || 0,
      T: lgSeq.T || 0,
      R: lgSeq.R || 0,
      C: lgSeq.C || 0,
      IMP: 0
    }
  }
}
