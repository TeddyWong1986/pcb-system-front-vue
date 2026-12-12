/**
 * Localised text for an `ApiError` (J02).
 *
 * The contract gives every failure a machine-readable `details.errorKey` (D-M1-24) and an English
 * `message` intended for developers. Showing the raw `message` is acceptable but not translatable,
 * so the UI prefers `common.errors.key.<ERROR_KEY>` and only falls back to `message` when the key is
 * unknown (a newer server) or absent (legacy/mock bodies — see `VUE-CONTRACT-DIFF.md` D-05).
 *
 * Pages that need a one-line failure banner call `apiErrorText(e)`; forms call
 * `fieldErrorsByField(e)` to attach a server message to `el-form-item` via `error` props.
 */
import i18n from '@/i18n'
import { ApiError, type FieldErrorItem, type ErrorKey } from './errors'

function t(key: string, named?: Record<string, unknown>): string {
  return named ? i18n.global.t(key, named) : i18n.global.t(key)
}

/** `true` when the locale files define a translation for that key (so fallbacks stay clean). */
function hasKey(key: string): boolean {
  return i18n.global.te(key)
}

/** Localised sentence for one of the 20 frozen error keys, or `undefined` when untranslated. */
export function errorKeyText(errorKey: string | undefined): string | undefined {
  if (!errorKey) return undefined
  const key = `common.errors.key.${errorKey}`
  return hasKey(key) ? t(key) : undefined
}

/**
 * One-line failure text: the localised key sentence, else the server message, else the generic
 * fallback. Never returns an empty string.
 */
export function apiErrorText(error: unknown, fallback = 'common.errors.unexpected'): string {
  if (error instanceof ApiError) {
    return errorKeyText(error.errorKey) ?? (error.message || t(fallback))
  }
  if (error instanceof Error && error.message) return error.message
  return t(fallback)
}

/** `{ field: message }` for every entry of `details.fieldErrors[]` (last entry wins). */
export function fieldErrorsByField(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {}
  const out: Record<string, string> = {}
  for (const item of error.fieldErrors as FieldErrorItem[]) {
    if (item.field) out[item.field] = item.message
  }
  return out
}

/** First field-level entry, or `undefined` when the failure is not about one field. */
export function firstFieldError(error: unknown): FieldErrorItem | undefined {
  return error instanceof ApiError ? error.fieldErrors[0] : undefined
}

/** Sentence for a single field error, e.g. `Check "email": Enter a valid email address`. */
export function fieldErrorText(item: FieldErrorItem): string {
  return t('common.errors.field', { field: item.field, message: item.message })
}

/**
 * `true` when the server blamed exactly this field — used to decide whether a dialog may pre-fill an
 * input's error state instead of only showing a banner.
 */
export function blamesField(error: unknown, field: string): boolean {
  return error instanceof ApiError && error.fieldMessage(field) !== undefined
}

export type { ErrorKey }
