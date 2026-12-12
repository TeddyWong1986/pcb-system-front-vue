/**
 * Unified API error (VUE-IMPLEMENTATION-TASKS §1.5, aligned with the M1 contract in J02).
 *
 * Every failed request — HTTP error, business `code ≠ 200`, network failure, timeout or mock
 * simulation — reaches the caller as an `ApiError { code, message, details?, errorKey?, fieldErrors[] }`.
 *
 * Contract rules this file encodes (`api-integration/M1-CONTRACT-FREEZE.md` D-M1-24, §3):
 * - A failure body always carries a numeric `code` (equal to the HTTP status) and a string `message`.
 * - `details.errorKey` names the machine-readable cause (21 frozen values, see `ERROR_KEYS`).
 * - Field-level problems live in `details.fieldErrors[]` as `{ field, errorKey, message }`.
 * - Extra keys (`currentVersion`, `sort`, `allowed`, …) sit next to `errorKey`, not nested deeper.
 *
 * Backwards compatibility: `details` is kept verbatim, so older shapes such as `{ field: 'email' }`
 * (the pre-J02 mock, see `VUE-CONTRACT-DIFF.md` D-05) still reach callers — `errorKey` is simply absent
 * instead of throwing. Only `fieldErrors` is normalised, because that array is what dialogs render.
 */

/** Pseudo codes for failures without an HTTP response. */
export const NETWORK_ERROR_CODE = 0
export const CANCELLED_ERROR_CODE = -2
export const TIMEOUT_ERROR_CODE = 408

/**
 * The frozen contract error keys (`M1-CONTRACT-FREEZE.md` §3 plus `CHG-01`). Exported so callers
 * compare against constants instead of re-typing literals, and so a test can assert the list is
 * complete. `SERVICE_UNAVAILABLE` (503) is the `CHG-01` addition and matches `ErrorKey.java`.
 */
export const ERROR_KEYS = [
  'MALFORMED_REQUEST',
  'INVALID_CREDENTIALS',
  'UNAUTHENTICATED',
  'CSRF_TOKEN_INVALID',
  'FORBIDDEN',
  'NOT_FOUND',
  'STALE_VERSION',
  'COMPANY_ARCHIVED',
  'CONTACT_ARCHIVED',
  'DUPLICATE_DOMAIN',
  'DUPLICATE_CONTACT_EMAIL',
  'STATE_CONFLICT',
  'IDEMPOTENCY_CONFLICT',
  'IDEMPOTENCY_IN_PROGRESS',
  'VALIDATION_FAILED',
  'PAGE_SIZE_EXCEEDED',
  'UNSUPPORTED_SORT',
  'UNSUPPORTED_FILTER',
  'RATE_LIMITED',
  'SERVICE_UNAVAILABLE',
  'INTERNAL_ERROR'
] as const

export type ErrorKey = (typeof ERROR_KEYS)[number]

/** One entry of `details.fieldErrors[]`. */
export interface FieldErrorItem {
  field: string
  /** Field-level key, e.g. `REQUIRED`, `INVALID_FORMAT`, `OUT_OF_RANGE`, `INVALID_DATE`. */
  errorKey?: string
  message: string
}

export interface ApiErrorInit {
  code: number
  message: string
  details?: unknown
  /** HTTP status when a response was received. */
  status?: number
  requestId?: string
}

/** Statuses a user may simply retry (rate limit, timeout, temporarily unavailable). */
const RETRYABLE = new Set([NETWORK_ERROR_CODE, TIMEOUT_ERROR_CODE, 429, 502, 503, 504])

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Read `details.errorKey`. Returns `undefined` for a legacy/absent `details` instead of guessing:
 * a wrong guess would make the UI show a confident but wrong explanation.
 */
export function readErrorKey(details: unknown): ErrorKey | string | undefined {
  if (!isPlainObject(details)) return undefined
  const value = details.errorKey
  return typeof value === 'string' && value !== '' ? value : undefined
}

/** Normalise `details.fieldErrors[]`, dropping entries without a usable `message`. */
export function readFieldErrors(details: unknown): FieldErrorItem[] {
  if (!isPlainObject(details)) return []
  const raw = details.fieldErrors
  if (!Array.isArray(raw)) return []
  const out: FieldErrorItem[] = []
  for (const item of raw) {
    if (!isPlainObject(item)) continue
    const field = typeof item.field === 'string' ? item.field : ''
    const message = typeof item.message === 'string' ? item.message : ''
    if (!message) continue
    const errorKey = typeof item.errorKey === 'string' ? item.errorKey : undefined
    out.push({ field, message, ...(errorKey ? { errorKey } : {}) })
  }
  return out
}

export class ApiError extends Error {
  readonly code: number
  readonly details?: unknown
  readonly status?: number
  readonly requestId?: string
  /** `details.errorKey` when present (contract D-M1-24). */
  readonly errorKey?: string
  /** Normalised `details.fieldErrors[]`; empty when the failure is not field-level. */
  readonly fieldErrors: FieldErrorItem[]

  constructor(init: ApiErrorInit) {
    super(init.message)
    this.name = 'ApiError'
    this.code = init.code
    this.details = init.details
    this.status = init.status
    this.requestId = init.requestId
    this.errorKey = readErrorKey(init.details)
    this.fieldErrors = readFieldErrors(init.details)
  }

  get retryable(): boolean {
    return RETRYABLE.has(this.code) || (this.status !== undefined && RETRYABLE.has(this.status))
  }

  /** `true` when at least one field carries a message the form can attach to an input. */
  get hasFieldErrors(): boolean {
    return this.fieldErrors.length > 0
  }

  /** Message for one field, or `undefined` when the server did not blame that field. */
  fieldMessage(field: string): string | undefined {
    return this.fieldErrors.find((item) => item.field === field)?.message
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError
}

/** Shape of an error envelope body: `{ code, message, data?, timestamp?, details? }`. */
export interface ErrorEnvelope {
  code: number
  message: string
  details?: unknown
}

export function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  if (value === null || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return typeof v.code === 'number' && typeof v.message === 'string'
}

/** Convert anything thrown into an ApiError (keeps an existing ApiError as-is). */
export function toApiError(value: unknown, fallbackMessage = 'Unexpected error'): ApiError {
  if (isApiError(value)) return value
  if (value instanceof Error) return new ApiError({ code: -1, message: value.message || fallbackMessage })
  return new ApiError({ code: -1, message: fallbackMessage })
}
