/**
 * T18: settings seed — simulated backup history (prototype mock-settings.js `R.backups`).
 * Nine daily scheduler runs; one FAILED record so the failure column and its reason are visible.
 * Backups are simulated: there is no database in the demo (TBD-19).
 */
import type { MockBackup, MockData } from '../types'
import { DAY } from '../util'

const FAIL_INDEX = 4

export function seedSettings(data: MockData, now: number = Date.now()): void {
  const records: MockBackup[] = [9, 8, 7, 6, 5, 4, 3, 2, 1].map((d, i) => {
    const startedAt = now - d * DAY + 2 * 3_600_000
    const failed = i === FAIL_INDEX
    return {
      id: `BK-${String(i + 1).padStart(4, '0')}`,
      type: 'SCHEDULED',
      startedAt,
      finishedAt: startedAt + 95_000,
      status: failed ? 'FAILED' : 'COMPLETED',
      sizeMb: failed ? null : Math.round((41 + i * 0.7) * 10) / 10,
      error: failed ? 'Disk quota exceeded on backup target (simulated)' : null,
      checksum: failed ? null : `sha256:demo${1000 + i}`,
      retentionDays: 30,
      by: 'Scheduler',
      note: '[DEMO] simulated pg_dump',
    }
  })
  data.backups = records
  data.seq.BK = records.length
}
