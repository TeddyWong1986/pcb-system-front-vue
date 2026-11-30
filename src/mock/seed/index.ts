/**
 * Full demo seed = every module's seed. Later tasks append their collections here
 * (and bump MOCK_SCHEMA_VERSION in ../db.ts).
 */
import type { MockData } from '../types'
import { seedCore } from './core'

export function seedAll(now: number = Date.now()): MockData {
  const core = seedCore(now)
  return {
    companies: core.companies,
    archived: [],
    emails: core.emails,
    tasks: core.tasks,
    seq: {
      company: Math.max(...core.companies.map((c) => c.id)),
      email: core.emails.length,
      task: core.tasks.length
    }
  }
}
