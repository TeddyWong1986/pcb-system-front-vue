/**
 * Shared Data Center operations (T09; prototype `runNormalize` / `importRecords` / `reopenRecord` in
 * pages-datacenter.js). Used by the Raw Data and Data Cleaning pages and by the raw detail drawer.
 *
 * - Cleaning is chunked (25 ids per request) so a big selection reports progress instead of failing
 *   as one oversized call; raw data is never modified, every run adds a new normalized version.
 * - Importing records runs the same pipeline as a file row (normalize → dedupe → create / link /
 *   review) inside an import batch, so Import History reports each record per row.
 * - Nothing is imported without the confirmation below; failures are reported, never dropped.
 */
import { ElMessage } from 'element-plus'
import i18n from '@/i18n'
import { dataCenterApi } from '@/api/modules/datacenter'
import { confirmDialog } from '@/composables/useConfirm'
import { errMsg, idem } from '@/components/leadgen/helpers'
import type { ImportBatchReplay, NormalizeRules, NormalizeRunResult } from '@/types'

type Translate = (key: string, named?: Record<string, unknown>) => string
const t: Translate = (key, named) => (named ? i18n.global.t(key, named) : i18n.global.t(key))

const CHUNK = 25

export async function runCleaning(ids: string[], rules: NormalizeRules): Promise<NormalizeRunResult | null> {
  if (!ids.length) return null
  const out: NormalizeRunResult = { processed: 0, cleaned: 0, failed: 0, skipped: 0, ruleVersion: '', skippedIds: [] }
  let done = 0
  try {
    for (let i = 0; i < ids.length; i += CHUNK) {
      const chunk = ids.slice(i, i + CHUNK)
      const res = await dataCenterApi.runNormalize({ rawIds: chunk, rules })
      out.processed += res.processed
      out.cleaned += res.cleaned
      out.failed += res.failed
      out.skipped += res.skipped
      out.ruleVersion = res.ruleVersion
      out.skippedIds = [...out.skippedIds, ...res.skippedIds]
      done += chunk.length
    }
  } catch (e) {
    void ElMessage.error(t('datacenter.cleaning.runStopped', { message: errMsg(e), done, total: ids.length }))
    return out.processed ? out : null
  }
  announce(out)
  return out
}

/** Toast for a normalize run (also used by the "run on all pending" action). */
function announce(out: NormalizeRunResult): void {
  if (out.processed) {
    const base = t('datacenter.cleaning.runFinished', { cleaned: out.cleaned, failed: out.failed })
    const message = out.skipped ? base + t('datacenter.cleaning.runSkippedSuffix', { skipped: out.skipped }) : base
    void ElMessage({ type: out.failed ? 'warning' : 'success', message })
  } else if (out.skipped) {
    void ElMessage.info(t('datacenter.cleaning.runSkippedOnly', { count: out.skipped }))
  }
}

/** Run the rules on every pending record (prototype `runNormalize` without ids → scope ALL_PENDING). */
export async function runCleaningAll(rules: NormalizeRules): Promise<NormalizeRunResult | null> {
  try {
    const res = await dataCenterApi.runNormalize({ scope: 'ALL_PENDING', rules })
    announce(res)
    return res
  } catch (e) {
    void ElMessage.error(t('datacenter.cleaning.runStopped', { message: errMsg(e), done: 0, total: 0 }))
    return null
  }
}

export interface ImportableRecord {
  id: string
  processingStatus: string
  normalizedName?: string | null
  originalName?: string | null
}

const EDITABLE = ['RAW', 'NORMALIZED', 'FAILED']

/** Confirmed import of already-collected records into CRM, reported as one import batch. */
export async function importRecords(rows: ImportableRecord[], label: string): Promise<ImportBatchReplay | null> {
  const todo = rows.filter((r) => EDITABLE.includes(r.processingStatus))
  if (!todo.length) {
    void ElMessage.info(t('datacenter.importer.nothingTodo'))
    return null
  }
  const detail = t('datacenter.importer.confirmDetail') + (rows.length > todo.length ? ` ${t('datacenter.importer.confirmSkipped', { count: rows.length - todo.length })}` : '')
  const okToGo = await confirmDialog({
    title: t('datacenter.importer.confirmTitle', { count: todo.length }),
    message: t('datacenter.importer.confirmMessage'),
    detail,
    confirmText: t('datacenter.importer.confirm')
  })
  if (!okToGo) return null

  try {
    const batch = await dataCenterApi.createImportBatch({
      type: 'DATA_CENTER',
      label: `${label} · ${todo.length} record(s)`,
      total: todo.length,
      idempotencyKey: idem()
    })
    let created = 0
    let duplicates = 0
    let failed = 0
    for (const row of todo) {
      try {
        const res = await dataCenterApi.importRawRecord(row.id, batch.id)
        if (res.outcome === 'CREATED') created++
        else if (res.outcome === 'LINKED_EXISTING' || res.outcome === 'SENT_TO_REVIEW') duplicates++
      } catch {
        failed++
      }
    }
    const replay: ImportBatchReplay = { ...batch, success: created, duplicates, failed }
    void ElMessage({
      type: failed ? 'warning' : 'success',
      message: t('datacenter.importer.done', { id: batch.id, success: created, duplicates, failed })
    })
    return replay
  } catch (e) {
    void ElMessage.error(errMsg(e))
    return null
  }
}

/** Import one record from a row action / drawer: the status is read first so the same skip rule applies. */
export async function importSingle(id: string, label: string): Promise<ImportBatchReplay | null> {
  const detail = await dataCenterApi.getRawRecordDetail(id)
  return importRecords(
    [{ id, processingStatus: detail.processingStatus, normalizedName: null, originalName: detail.original.companyName }],
    label
  )
}

/** Reopen a rejected raw record so it can be cleaned and imported again. */
export async function reopenRecord(id: string): Promise<boolean> {
  const okToGo = await confirmDialog({
    title: t('datacenter.reject.reopenTitle', { id }),
    message: t('datacenter.reject.reopenMessage'),
    confirmText: t('datacenter.reject.reopen')
  })
  if (!okToGo) return false
  try {
    await dataCenterApi.reviewNormalized(id, { decision: 'REOPEN' })
    void ElMessage.success(t('datacenter.reject.reopenedToast', { id }))
    return true
  } catch (e) {
    void ElMessage.error(errMsg(e))
    return false
  }
}
