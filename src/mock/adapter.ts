/**
 * Axios mock adapter (DEV mock mode only; see api/http.ts for how it is loaded).
 * Port of prototype mock.js `request` / `register`:
 *
 * - Handlers are registered by `method + path regex`; capture groups become `params`.
 * - Simulated latency (default 450 ms), "fail all", "fail next" (503) and "force empty" flags.
 * - Unregistered paths → 501.
 * - Handlers return an envelope (`ok(data)`) or throw `MockError(status, message, details)` —
 *   the same status codes as the prototype (400 / 404 / 409 / 422 / 429 / 501).
 * - Every non-GET request marks the database dirty (persisted by db.ts).
 */
import { AxiosError, AxiosHeaders, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { MockError } from './util'
import { mockControls, type MockControls } from './state'
import { getMockDb } from './db'
import { registerHandlers } from './handlers'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface MockRequest {
  method: HttpMethod
  /** Path without base URL and query string, e.g. `/dashboard/overview`. */
  path: string
  /** URL query string merged with Axios `params`. */
  query: Record<string, unknown>
  /** Parsed JSON body (undefined when none). */
  body: unknown
  /** Regex capture groups. */
  params: string[]
  headers: Record<string, string>
}

export type MockHandler = (req: MockRequest) => unknown

interface Route {
  method: HttpMethod
  pattern: RegExp
  handler: MockHandler
}

export class MockRouter {
  private readonly routes: Route[] = []

  /** A string pattern is matched exactly; a RegExp must match the whole path itself (use ^…$). */
  register(method: HttpMethod, pattern: RegExp | string, handler: MockHandler): void {
    const re = typeof pattern === 'string' ? new RegExp(`^${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) : pattern
    this.routes.push({ method, pattern: re, handler })
  }

  match(method: HttpMethod, path: string): { handler: MockHandler; params: string[] } | null {
    for (const r of this.routes) {
      if (r.method !== method) continue
      const m = r.pattern.exec(path)
      if (m) return { handler: r.handler, params: m.slice(1) }
    }
    return null
  }

  get size(): number {
    return this.routes.length
  }
}

export interface MockAdapterOptions {
  router: MockRouter
  controls: MockControls
  /** Marks persistence dirty after write requests. */
  onWrite?: () => void
  sleep?: (ms: number) => Promise<void>
}

const defaultSleep = (ms: number): Promise<void> =>
  ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve()

function toMethod(value: string | undefined): HttpMethod {
  const m = (value ?? 'get').toUpperCase()
  return m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE' ? m : 'GET'
}

function parseUrl(config: InternalAxiosRequestConfig): { path: string; query: Record<string, unknown> } {
  let url = config.url ?? ''
  url = url.replace(/^[a-z]+:\/\/[^/]+/i, '') // drop origin if absolute
  const base = (config.baseURL ?? '').replace(/^[a-z]+:\/\/[^/]+/i, '').replace(/\/$/, '')
  if (base && url.startsWith(base)) url = url.slice(base.length)
  const [rawPath, search = ''] = url.split('?')
  const query: Record<string, unknown> = {}
  new URLSearchParams(search).forEach((v, k) => {
    query[k] = v
  })
  const params: unknown = config.params
  if (params !== null && typeof params === 'object') Object.assign(query, params as Record<string, unknown>)
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`
  return { path, query }
}

function parseBody(data: unknown): unknown {
  if (typeof data !== 'string') return data
  if (data === '') return undefined
  try {
    return JSON.parse(data) as unknown
  } catch {
    return data
  }
}

function plainHeaders(config: InternalAxiosRequestConfig): Record<string, string> {
  const out: Record<string, string> = {}
  const json = AxiosHeaders.from(config.headers).toJSON()
  for (const [k, v] of Object.entries(json)) {
    if (v !== undefined && v !== null) out[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v)
  }
  return out
}

const STATUS_TEXT: Record<number, string> = {
  200: 'OK',
  400: 'Bad Request',
  401: 'Unauthorized',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  503: 'Service Unavailable'
}

function respond(config: InternalAxiosRequestConfig, status: number, body: unknown): AxiosResponse {
  const response: AxiosResponse = {
    data: body,
    status,
    statusText: STATUS_TEXT[status] ?? '',
    headers: new AxiosHeaders({ 'content-type': 'application/json' }),
    config,
    request: {}
  }
  const validate = config.validateStatus ?? ((s: number) => s >= 200 && s < 300)
  if (validate(status)) return response
  throw new AxiosError(
    `Request failed with status code ${status}`,
    status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
    config,
    {},
    response
  )
}

function errorBody(status: number, message: string, details?: unknown): Record<string, unknown> {
  const body: Record<string, unknown> = { code: status, message, data: null, timestamp: new Date().toISOString() }
  if (details !== undefined) body.details = details
  return body
}

export function createMockAdapter(options: MockAdapterOptions): AxiosAdapter {
  const sleep = options.sleep ?? defaultSleep
  return async (config) => {
    const method = toMethod(config.method)
    const { path, query } = parseUrl(config)
    const body = parseBody(config.data)
    const controls = options.controls
    await sleep(controls.latency)
    try {
      if (controls.failAll || controls.failNext) {
        controls.failNext = false
        return respond(config, 503, errorBody(503, 'Mock adapter: simulated 503 Service Unavailable'))
      }
      const hit = options.router.match(method, path)
      if (!hit) return respond(config, 501, errorBody(501, `Mock adapter: no handler for ${method} ${path}`))
      try {
        const result: unknown = await hit.handler({ method, path, query, body, params: hit.params, headers: plainHeaders(config) })
        return respond(config, 200, result)
      } catch (e: unknown) {
        if (e instanceof MockError) return respond(config, e.status, errorBody(e.status, e.message, e.details))
        const message = e instanceof Error ? e.message : 'Mock handler failed'
        return respond(config, 500, errorBody(500, message))
      }
    } finally {
      if (method !== 'GET') options.onWrite?.()
    }
  }
}

/** Application-wide router + adapter (all mock handlers registered here). */
export const mockRouter = new MockRouter()
registerHandlers(mockRouter)

export const mockAdapter: AxiosAdapter = createMockAdapter({
  router: mockRouter,
  controls: mockControls,
  onWrite: () => getMockDb().markDirty()
})
