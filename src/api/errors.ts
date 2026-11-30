/**
 * Unified API error (VUE-IMPLEMENTATION-TASKS §1.5).
 * Every failed request — HTTP error, business `code ≠ 200`, network failure, timeout or mock
 * simulation — reaches the caller as an `ApiError { code, message, details? }`.
 * TBD-21: the final HTTP status ↔ business code ↔ field-error mapping is not frozen; `code` keeps
 * the business code when the body has one, otherwise the HTTP status.
 */

/** Pseudo codes for failures without an HTTP response. */
export const NETWORK_ERROR_CODE = 0
export const CANCELLED_ERROR_CODE = -2
export const TIMEOUT_ERROR_CODE = 408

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

export class ApiError extends Error {
  readonly code: number
  readonly details?: unknown
  readonly status?: number
  readonly requestId?: string

  constructor(init: ApiErrorInit) {
    super(init.message)
    this.name = 'ApiError'
    this.code = init.code
    this.details = init.details
    this.status = init.status
    this.requestId = init.requestId
  }

  get retryable(): boolean {
    return RETRYABLE.has(this.code) || (this.status !== undefined && RETRYABLE.has(this.status))
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError
}

/** Shape of an error envelope body: `{ code, message, details? }`. */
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
