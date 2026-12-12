/**
 * HTTP client (VUE-IMPLEMENTATION-TASKS T02, §1.5; J05 authentication wiring).
 *
 * - Axios instance: baseURL = VITE_API_BASE_URL (`/api/v1`), 20 s timeout, `X-Request-Id` on every request.
 * - Response envelope `{ code, message, data, timestamp }` is unwrapped: callers receive `data`.
 * - Non-2xx responses and `code ≠ 200` become `ApiError` (see ./errors).
 * - Bearer: the in-memory access token (./session) is attached to every request. It is never read
 *   from or written to browser storage.
 * - 401 on a normal request → one shared refresh, then the request is replayed **once** with the same
 *   body and the same `Idempotency-Key`; if the refresh fails the unauthorized handler runs.
 *   Login / refresh / csrf / logout never trigger this: refreshing while refreshing would loop.
 * - Cookie-authenticated writes (`login`, `refresh`, `logout`) also send `X-CSRF-Token`.
 * - Write requests may carry an `Idempotency-Key` header (TBD-07/21: header name not frozen).
 * - VITE_USE_MOCK=true → requests are answered by `src/mock` through a custom Axios adapter.
 *   The mock module is imported lazily inside a build-time constant branch, so a production build
 *   (VITE_USE_MOCK=false) contains no mock code or demo data.
 *
 * Pages never import axios directly — they call `src/api/modules/*`.
 */
import axios, {
  AxiosError,
  type AxiosAdapter,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
  type Method
} from 'axios'
import i18n from '@/i18n'
import {
  ApiError,
  CANCELLED_ERROR_CODE,
  NETWORK_ERROR_CODE,
  TIMEOUT_ERROR_CODE,
  isErrorEnvelope,
  toApiError
} from './errors'
import { getAccessToken, getCsrfToken, refreshAccessToken } from './session'

export const REQUEST_TIMEOUT_MS = 20_000
export const REQUEST_ID_HEADER = 'X-Request-Id'
export const IDEMPOTENCY_HEADER = 'Idempotency-Key'
export const CSRF_HEADER = 'X-CSRF-Token'
export const SUCCESS_CODE = 200

/**
 * Endpoints that authenticate with the refresh cookie instead of a Bearer token.
 * A 401 from one of them means "the credentials you sent are wrong", never "refresh and retry".
 */
const COOKIE_AUTH_PATHS = ['/auth/login', '/auth/refresh', '/auth/logout', '/auth/csrf']

function isCookieAuthPath(url: string | undefined): boolean {
  if (!url) return false
  const path = url.replace(/^[a-z]+:\/\/[^/]+/i, '').split('?')[0]
  return COOKIE_AUTH_PATHS.some((suffix) => path.endsWith(suffix))
}

function t(key: string, named?: Record<string, unknown>): string {
  return named ? i18n.global.t(key, named) : i18n.global.t(key)
}

export function createRequestId(): string {
  const c: Crypto | undefined = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

// ---------- 401 handling ----------

type UnauthorizedHandler = () => void
let unauthorizedHandler: UnauthorizedHandler | null = null

/** Registered once in main.ts (needs the router). Pass null to unregister (tests). */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler
}

function notifyUnauthorized(): void {
  if (unauthorizedHandler) unauthorizedHandler()
}

// ---------- envelope helpers ----------

interface Envelope {
  code: number
  message: string
  data?: unknown
  details?: unknown
}

function isEnvelope(value: unknown): value is Envelope {
  return isErrorEnvelope(value)
}

function readRequestId(config: InternalAxiosRequestConfig | undefined): string | undefined {
  const value: unknown = config?.headers?.get(REQUEST_ID_HEADER)
  return typeof value === 'string' ? value : undefined
}

/** Normalise any rejection into ApiError. Exported for unit tests. */
export function normalizeError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (axios.isCancel(error)) return new ApiError({ code: CANCELLED_ERROR_CODE, message: t('common.errors.cancelled') })
  if (axios.isAxiosError(error)) {
    const requestId = readRequestId(error.config)
    const res = error.response
    if (res) {
      const body: unknown = res.data
      if (isEnvelope(body)) {
        return new ApiError({ code: body.code, message: body.message, details: body.details, status: res.status, requestId })
      }
      return new ApiError({
        code: res.status,
        message: res.statusText || t('common.errors.http', { status: res.status }),
        status: res.status,
        requestId
      })
    }
    if (error.code === AxiosError.ECONNABORTED || error.code === AxiosError.ETIMEDOUT) {
      return new ApiError({ code: TIMEOUT_ERROR_CODE, message: t('common.errors.timeout'), requestId })
    }
    return new ApiError({ code: NETWORK_ERROR_CODE, message: t('common.errors.network'), requestId })
  }
  return toApiError(error, t('common.errors.unexpected'))
}

// ---------- instance ----------

/** Mock adapter, loaded on first request. The whole branch is removed when VITE_USE_MOCK=false. */
function defaultAdapter(): AxiosAdapter | undefined {
  if (import.meta.env.VITE_USE_MOCK === 'true') {
    return async (config) => {
      const mod = await import('@/mock/adapter')
      return mod.mockAdapter(config)
    }
  }
  return undefined
}

export interface CreateHttpOptions {
  baseURL?: string
  /** Custom adapter (tests). Defaults to the mock adapter in mock mode, Axios' adapter otherwise. */
  adapter?: AxiosAdapter
  timeout?: number
}

/** Marks a request that already went through one refresh-and-replay, so it can never loop. */
const REPLAY_FLAG = '__pcbReplayed'

type RetriableConfig = InternalAxiosRequestConfig & { [REPLAY_FLAG]?: boolean }

export function createHttp(options: CreateHttpOptions = {}): AxiosInstance {
  const adapter = options.adapter ?? defaultAdapter()
  const instance = axios.create({
    baseURL: options.baseURL ?? import.meta.env.VITE_API_BASE_URL,
    timeout: options.timeout ?? REQUEST_TIMEOUT_MS,
    headers: { Accept: 'application/json' },
    ...(adapter ? { adapter } : {})
  })

  instance.interceptors.request.use((config) => {
    if (!config.headers.get(REQUEST_ID_HEADER)) config.headers.set(REQUEST_ID_HEADER, createRequestId())

    const token = getAccessToken()
    if (token && !isCookieAuthPath(config.url)) config.headers.set('Authorization', `Bearer ${token}`)

    // Cookie-authenticated writes need the double-submit header. It is read from memory, so a
    // cross-site page cannot supply it even though the browser sends the cookie for us.
    if (isCookieAuthPath(config.url) && (config.method ?? 'get').toUpperCase() !== 'GET') {
      const csrf = getCsrfToken()
      if (csrf) config.headers.set(CSRF_HEADER, csrf)
    }
    return config
  })

  instance.interceptors.response.use(
    (response) => {
      const body: unknown = response.data
      if (isEnvelope(body)) {
        if (body.code !== SUCCESS_CODE) {
          if (body.code === 401 && !isCookieAuthPath(response.config.url)) notifyUnauthorized()
          throw new ApiError({
            code: body.code,
            message: body.message,
            details: body.details,
            status: response.status,
            requestId: readRequestId(response.config)
          })
        }
        response.data = body.data
      }
      return response
    },
    async (error: unknown) => {
      const config = axios.isAxiosError(error) ? (error.config as RetriableConfig | undefined) : undefined
      const status = axios.isAxiosError(error) ? error.response?.status : undefined
      if (
        status === 401 &&
        config &&
        !config[REPLAY_FLAG] &&
        !isCookieAuthPath(config.url) &&
        !String(config.url ?? '').endsWith('/auth/me')
      ) {
        config[REPLAY_FLAG] = true
        const token = await refreshAccessToken()
        if (token) {
          // Replay exactly once with the same body and the same Idempotency-Key: a retried write must
          // not create a second record.
          config.headers.set('Authorization', `Bearer ${token}`)
          return instance.request(config)
        }
        notifyUnauthorized()
        return Promise.reject(normalizeError(error))
      }
      if (status === 401 && !isCookieAuthPath(config?.url)) notifyUnauthorized()
      return Promise.reject(normalizeError(error))
    }
  )

  return instance
}

// ---------- typed request helpers ----------

export interface RequestOptions {
  /** `true` generates a key; a string is sent as-is. Ignored for GET. */
  idempotencyKey?: string | boolean
  signal?: AbortSignal
  headers?: Record<string, string>
  timeout?: number
}

export interface ApiClient {
  request<T>(method: Method, url: string, payload?: { params?: unknown; data?: unknown }, options?: RequestOptions): Promise<T>
  get<T>(url: string, params?: unknown, options?: RequestOptions): Promise<T>
  post<T>(url: string, data?: unknown, options?: RequestOptions): Promise<T>
  put<T>(url: string, data?: unknown, options?: RequestOptions): Promise<T>
  patch<T>(url: string, data?: unknown, options?: RequestOptions): Promise<T>
  delete<T>(url: string, params?: unknown, options?: RequestOptions): Promise<T>
}

export function createApiClient(instance: AxiosInstance): ApiClient {
  async function request<T>(
    method: Method,
    url: string,
    payload: { params?: unknown; data?: unknown } = {},
    options: RequestOptions = {}
  ): Promise<T> {
    const headers: Record<string, string> = { ...(options.headers ?? {}) }
    const isRead = method.toUpperCase() === 'GET'
    if (!isRead && options.idempotencyKey) {
      headers[IDEMPOTENCY_HEADER] =
        typeof options.idempotencyKey === 'string' ? options.idempotencyKey : createRequestId()
    }
    const config: AxiosRequestConfig = {
      method,
      url,
      params: payload.params,
      data: payload.data,
      headers,
      signal: options.signal,
      ...(options.timeout ? { timeout: options.timeout } : {})
    }
    try {
      const res = await instance.request<T>(config)
      return res.data
    } catch (error: unknown) {
      throw normalizeError(error)
    }
  }

  return {
    request,
    get: <T>(url: string, params?: unknown, options?: RequestOptions) => request<T>('GET', url, { params }, options),
    post: <T>(url: string, data?: unknown, options?: RequestOptions) => request<T>('POST', url, { data }, options),
    put: <T>(url: string, data?: unknown, options?: RequestOptions) => request<T>('PUT', url, { data }, options),
    patch: <T>(url: string, data?: unknown, options?: RequestOptions) => request<T>('PATCH', url, { data }, options),
    delete: <T>(url: string, params?: unknown, options?: RequestOptions) =>
      request<T>('DELETE', url, { params }, options)
  }
}

/** Application-wide instance and client. */
export const http = createHttp()
export const api = createApiClient(http)
