/**
 * Shared helpers for the Lead Generation pages (T08; port of the shared parts of prototype
 * pages-leadgen.js): duration, error text, idempotency keys, run-state checks and the confirmed
 * Retry / Cancel task actions. Confirmation texts follow the prototype wording.
 */
import { ElMessage } from 'element-plus'
import { ApiError, isErrorEnvelope, toApiError } from '@/api/errors'
import { confirmDialog } from '@/composables/useConfirm'
import { leadgenApi } from '@/api/modules/leadgen'
import type { CrawlTaskView } from '@/types'
import i18n from '@/i18n'

/** Task that still occupies the worker queue. */
export function isRunning(t: Pick<CrawlTaskView, 'status'>): boolean {
  return t.status === 'PENDING' || t.status === 'RUNNING'
}

/** `[409] message` like the prototype `errMsg` — plain error envelopes keep their business code. */
export function errMsg(e: unknown): string {
  const err: ApiError = isErrorEnvelope(e)
    ? new ApiError({ code: e.code, message: e.message, details: e.details })
    : toApiError(e)
  return err.code > 0 ? `[${err.code}] ${err.message}` : err.message
}

function t(key: string, named?: Record<string, unknown>): string {
  return named ? i18n.global.t(key, named) : i18n.global.t(key)
}

/** Prototype `idem()`: per-submission idempotency key (TBD-07). */
export function idem(): string {
  return `idem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** Prototype `dur(a, b)` — elapsed time between two epoch stamps. */
export function dur(startedAt?: number | null, finishedAt?: number | null): string {
  if (!startedAt) return '—'
  const s = Math.max(0, Math.round(((finishedAt || Date.now()) - startedAt) / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

/** Retry (FAILED / PARTIAL_SUCCESS only): confirm → new attempt; earlier attempts and logs are kept. */
export async function retryTask(t: CrawlTaskView, after?: () => void): Promise<void> {
  const okToGo = await confirmDialog({
    title: t2('retryTitle', { id: t.id }),
    message: t2('retryMessage', { id: t.id, source: t.sourceName }),
    detail: t2('retryDetail'),
    confirmText: t2('retry')
  })
  if (!okToGo) return
  try {
    await leadgenApi.retryCrawlTask(t.id)
    void ElMessage.success(t2('retryAccepted', { attempt: t.attempt + 1 }))
    after && after()
  } catch (e) {
    void ElMessage.error(errMsg(e))
  }
}

/** Cooperative cancel: the worker stops at its next checkpoint; stored records are kept (TBD-03/07). */
export async function cancelTask(t: CrawlTaskView, after?: () => void): Promise<void> {
  const okToGo = await confirmDialog({
    title: t2('cancelTitle', { id: t.id }),
    message: t2('cancelMessage'),
    detail: t2('cancelDetail'),
    danger: true,
    confirmText: t2('cancelTask')
  })
  if (!okToGo) return
  try {
    await leadgenApi.cancelCrawlTask(t.id)
    void ElMessage.warning(t2('cancelAccepted'))
    after && after()
  } catch (e) {
    void ElMessage.error(errMsg(e))
  }
}

function t2(key: string, named?: Record<string, unknown>): string {
  return t(`leadgen.taskActions.${key}`, named)
}
