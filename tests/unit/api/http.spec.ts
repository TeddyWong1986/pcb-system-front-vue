import { describe, it, expect, vi, afterEach } from 'vitest'
import { AxiosError, type AxiosAdapter } from 'axios'
import {
  IDEMPOTENCY_HEADER,
  REQUEST_ID_HEADER,
  REQUEST_TIMEOUT_MS,
  createApiClient,
  createHttp,
  setUnauthorizedHandler
} from '@/api/http'
import { ApiError, ERROR_KEYS, NETWORK_ERROR_CODE, TIMEOUT_ERROR_CODE, isApiError } from '@/api/errors'
import { resetSessionState, setAccessToken, setCsrfToken, setRefresher } from '@/api/session'
import { apiErrorText, blamesField, fieldErrorsByField, firstFieldError } from '@/api/errorText'
import { MockRouter, createMockAdapter, type MockRequest } from '@/mock/adapter'
import { createMockControls } from '@/mock/state'
import { fail, ok } from '@/mock/util'

function setup() {
  const router = new MockRouter()
  const controls = createMockControls({ latency: 0 })
  const onWrite = vi.fn()
  const adapter = createMockAdapter({ router, controls, onWrite, sleep: () => Promise.resolve() })
  const instance = createHttp({ baseURL: '/api/v1', adapter })
  return { router, controls, onWrite, instance, client: createApiClient(instance) }
}

async function catchError(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p
  } catch (e: unknown) {
    if (isApiError(e)) return e
    throw new Error(`expected ApiError, got ${String(e)}`)
  }
  throw new Error('expected the request to fail')
}

afterEach(() => {
  setUnauthorizedHandler(null)
  resetSessionState()
})

describe('api/http — envelope and errors (T02)', () => {
  it('unwraps { code: 200, data } and sends X-Request-Id', async () => {
    const { router, client } = setup()
    let seen: MockRequest | null = null
    router.register('GET', '/ping', (req) => {
      seen = req
      return ok({ pong: 1 })
    })
    await expect(client.get('/ping')).resolves.toEqual({ pong: 1 })
    expect(seen).not.toBeNull()
    expect((seen as unknown as MockRequest).headers[REQUEST_ID_HEADER.toLowerCase()]).toMatch(/.{8,}/)
  })

  it('configures baseURL and the 20 s timeout', () => {
    const { instance } = setup()
    expect(instance.defaults.baseURL).toBe('/api/v1')
    expect(instance.defaults.timeout).toBe(REQUEST_TIMEOUT_MS)
    expect(REQUEST_TIMEOUT_MS).toBe(20_000)
  })

  it('turns a business error (HTTP 200, code ≠ 200) into ApiError', async () => {
    const { router, client } = setup()
    router.register('GET', '/biz', () => ({ code: 4090, message: 'Duplicate domain', data: null }))
    const e = await catchError(client.get('/biz'))
    expect(e).toBeInstanceOf(ApiError)
    expect(e.code).toBe(4090)
    expect(e.message).toBe('Duplicate domain')
    expect(e.status).toBe(200)
  })

  it('turns an HTTP error into ApiError with code, message and details', async () => {
    const { router, client } = setup()
    router.register('POST', '/emails/send', () => {
      throw fail(422, 'Human approval is required', { field: 'approved' })
    })
    const e = await catchError(client.post('/emails/send', { approved: false }))
    expect(e.code).toBe(422)
    expect(e.status).toBe(422)
    expect(e.message).toBe('Human approval is required')
    expect(e.details).toEqual({ field: 'approved' })
    expect(e.retryable).toBe(false)
  })

  it.each([400, 404, 409, 429])('keeps prototype status %i', async (status) => {
    const { router, client } = setup()
    router.register('GET', '/x', () => {
      throw fail(status, `status ${status}`)
    })
    const e = await catchError(client.get('/x'))
    expect(e.code).toBe(status)
  })

  it('answers 501 for an unregistered path', async () => {
    const { client } = setup()
    const e = await catchError(client.get('/nope/42'))
    expect(e.code).toBe(501)
    expect(e.message).toContain('GET /nope/42')
  })

  it('calls the unauthorized handler on 401', async () => {
    const { router, client } = setup()
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    router.register('GET', '/me', () => {
      throw fail(401, 'Not signed in')
    })
    const e = await catchError(client.get('/me'))
    expect(e.code).toBe(401)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it('sends Idempotency-Key on writes (generated or given), never on GET', async () => {
    const { router, client } = setup()
    const keys: (string | undefined)[] = []
    const capture = (req: MockRequest) => {
      keys.push(req.headers[IDEMPOTENCY_HEADER.toLowerCase()])
      return ok(true)
    }
    router.register('POST', '/jobs', capture)
    router.register('GET', '/jobs', capture)
    await client.post('/jobs', {}, { idempotencyKey: 'abc-123' })
    await client.post('/jobs', {}, { idempotencyKey: true })
    await client.get('/jobs', undefined, { idempotencyKey: true })
    expect(keys[0]).toBe('abc-123')
    expect(keys[1]).toMatch(/.{8,}/)
    expect(keys[2]).toBeUndefined()
  })

  it('maps network failures and timeouts without a response', async () => {
    const network: AxiosAdapter = (config) => Promise.reject(new AxiosError('Network Error', AxiosError.ERR_NETWORK, config))
    const timeout: AxiosAdapter = (config) => Promise.reject(new AxiosError('timeout', AxiosError.ECONNABORTED, config))
    const e1 = await catchError(createApiClient(createHttp({ adapter: network })).get('/a'))
    const e2 = await catchError(createApiClient(createHttp({ adapter: timeout })).get('/a'))
    expect(e1.code).toBe(NETWORK_ERROR_CODE)
    expect(e1.retryable).toBe(true)
    expect(e2.code).toBe(TIMEOUT_ERROR_CODE)
    expect(e2.retryable).toBe(true)
  })
})

/**
 * J02: the envelope no longer carries product-level codes — HTTP status is the code, and the cause is
 * `details.errorKey`. These cases are the Vue half of the contract samples frozen in
 * `api-integration/VUE-CONTRACT-DIFF.md` and asserted byte-for-byte on the Java side by
 * `TransportContractTest`.
 */
describe('api/http — J02 contract envelope', () => {
  /** One contract sample: the exact body the Java API returns (see contracts/openapi examples). */
  const errorOf = (status: number, body: unknown): AxiosAdapter => {
    const config = {} as never
    return () =>
      Promise.reject(
        new AxiosError('Request failed', AxiosError.ERR_BAD_REQUEST, config, {}, {
          data: body,
          status,
          statusText: '',
          headers: {},
          config
        })
      )
  }

  async function failure(status: number, body: unknown): Promise<ApiError> {
    const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter: errorOf(status, body) }))
    return catchError(client.get('/x'))
  }

  it('reads errorKey and fieldErrors from a 422 VALIDATION_FAILED body', async () => {
    const e = await failure(422, {
      code: 422,
      message: 'Request validation failed.',
      data: null,
      timestamp: '2026-12-07T09:53:38Z',
      details: {
        errorKey: 'VALIDATION_FAILED',
        fieldErrors: [{ field: 'website', errorKey: 'INVALID_FORMAT', message: 'website must be a valid absolute URL' }]
      }
    })
    expect(e.code).toBe(422)
    expect(e.status).toBe(422)
    expect(e.errorKey).toBe('VALIDATION_FAILED')
    expect(e.fieldErrors).toEqual([
      { field: 'website', errorKey: 'INVALID_FORMAT', message: 'website must be a valid absolute URL' }
    ])
    expect(e.hasFieldErrors).toBe(true)
    expect(e.fieldMessage('website')).toBe('website must be a valid absolute URL')
    expect(e.fieldMessage('companyName')).toBeUndefined()
    expect(fieldErrorsByField(e)).toEqual({ website: 'website must be a valid absolute URL' })
    expect(blamesField(e, 'website')).toBe(true)
    expect(blamesField(e, 'leadStatus')).toBe(false)
  })

  it('reads the 409 STALE_VERSION sample and keeps the extra key on details', async () => {
    const details = { errorKey: 'STALE_VERSION', currentVersion: 3 }
    const e = await failure(409, { code: 409, message: 'The record changed.', data: null, timestamp: '2026-12-07T09:53:38Z', details })
    expect(e.code).toBe(409)
    expect(e.errorKey).toBe('STALE_VERSION')
    expect(e.details).toEqual(details)
    expect(e.fieldErrors).toEqual([])
    expect(e.hasFieldErrors).toBe(false)
  })

  it('reads the 400 MALFORMED_REQUEST sample', async () => {
    const e = await failure(400, {
      code: 400,
      message: 'Malformed request body.',
      data: null,
      timestamp: '2026-12-07T09:53:38Z',
      details: { errorKey: 'MALFORMED_REQUEST' }
    })
    expect([e.code, e.errorKey]).toEqual([400, 'MALFORMED_REQUEST'])
  })

  it('reads the 401 UNAUTHENTICATED sample and still fires the unauthorized handler', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    const e = await failure(401, {
      code: 401,
      message: 'Authentication required.',
      data: null,
      timestamp: '2026-12-07T09:53:38Z',
      details: { errorKey: 'UNAUTHENTICATED' }
    })
    expect(e.errorKey).toBe('UNAUTHENTICATED')
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it('reads the 422 PAGE_SIZE_EXCEEDED sample (size/maxSize extras, no fieldErrors)', async () => {
    const e = await failure(422, {
      code: 422,
      message: 'Page size must not exceed 100.',
      data: null,
      timestamp: '2026-12-07T09:53:38Z',
      details: { errorKey: 'PAGE_SIZE_EXCEEDED', size: 100000, maxSize: 100 }
    })
    expect(e.errorKey).toBe('PAGE_SIZE_EXCEEDED')
    expect(e.details).toMatchObject({ size: 100000, maxSize: 100 })
    expect(e.hasFieldErrors).toBe(false)
  })

  it('stays usable with a legacy details shape that has no errorKey', async () => {
    const e = await failure(400, { code: 400, message: 'Enter a valid email address', data: null, details: { field: 'email' } })
    expect(e.errorKey).toBeUndefined()
    expect(e.details).toEqual({ field: 'email' })
    expect(e.fieldErrors).toEqual([])
  })

  it('drops fieldErrors entries without a message instead of rendering blanks', async () => {
    const e = await failure(422, {
      code: 422,
      message: 'Request validation failed.',
      data: null,
      details: {
        errorKey: 'VALIDATION_FAILED',
        fieldErrors: [{ field: 'email', message: '' }, { message: 'at least 8 characters' }, 'not-an-object']
      }
    })
    expect(e.fieldErrors).toEqual([{ field: '', message: 'at least 8 characters' }])
    expect(firstFieldError(e)?.message).toBe('at least 8 characters')
  })

  it('maps every frozen error key to a localised sentence in both locales', async () => {
    // The list must match `ErrorKey.java` and `components.schemas.ErrorKey` (checked by
    // contracts/openapi/validate_contract.py). 21 = 20 frozen keys + `SERVICE_UNAVAILABLE` (CHG-01).
    expect(ERROR_KEYS).toHaveLength(21)
    const { default: en } = await import('@/i18n/locales/en/common')
    const { default: zh } = await import('@/i18n/locales/zh-CN/common')
    for (const key of ERROR_KEYS) {
      expect(en.common.errors.key, `en is missing ${key}`).toHaveProperty(key)
      expect(zh.common.errors.key, `zh-CN is missing ${key}`).toHaveProperty(key)
    }
    const e = new ApiError({ code: 409, message: 'raw server message', details: { errorKey: 'STALE_VERSION' } })
    // The localised sentence wins over the developer-facing server message.
    expect(apiErrorText(e)).not.toBe('raw server message')
  })

  it('falls back to the server message for an error key the app does not know', () => {
    const e = new ApiError({ code: 409, message: 'A brand new conflict', details: { errorKey: 'FUTURE_KEY_2030' } })
    expect(e.errorKey).toBe('FUTURE_KEY_2030')
    expect(apiErrorText(e)).toBe('A brand new conflict')
  })

  it('keeps unwrapping 200/201/202 — the envelope code stays 200 in all three', async () => {
    for (const status of [200, 201, 202]) {
      const adapter: AxiosAdapter = (config) =>
        Promise.resolve({ data: { code: 200, message: 'success', data: { id: 'c-1' }, timestamp: '2026-12-07T09:53:38Z' }, status, statusText: '', headers: {}, config })
      const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter }))
      await expect(client.post('/x')).resolves.toEqual({ id: 'c-1' })
    }
  })
})

/**
 * J05: Bearer injection, CSRF double-submit and the single refresh-and-replay on 401
 * (`API-CONTRACT.md` §2, `M1-CONTRACT-FREEZE.md` §4.1 A1–A5).
 */
describe('api/http — J05 session wiring', () => {
  const UNAUTH = { code: 401, message: 'Authentication required.', data: null, timestamp: '2026-12-07T09:53:38Z', details: { errorKey: 'UNAUTHENTICATED' } }

  /** Adapter that answers `401` for the first `unauthorized` calls of `/data`, then 200. */
  function flakyAdapter(seen: { url: string; auth?: string; csrf?: string; idem?: string }[]): AxiosAdapter {
    let calls = 0
    return (config) => {
      calls += 1
      const headers = config.headers as unknown as { get(name: string): unknown }
      seen.push({
        url: String(config.url),
        auth: headers.get('Authorization') as string | undefined,
        csrf: headers.get('X-CSRF-Token') as string | undefined,
        idem: headers.get('Idempotency-Key') as string | undefined
      })
      const body = calls === 1 ? UNAUTH : { code: 200, message: 'success', data: { ok: true }, timestamp: '2026-12-07T09:53:38Z' }
      const status = calls === 1 ? 401 : 200
      if (status === 200) return Promise.resolve({ data: body, status, statusText: '', headers: {}, config })
      const error = new AxiosError('Request failed', AxiosError.ERR_BAD_REQUEST, config, {}, {
        data: body,
        status,
        statusText: '',
        headers: {},
        config
      })
      return Promise.reject(error)
    }
  }

  it('attaches the in-memory access token and never sends it to cookie-auth endpoints', async () => {
    setAccessToken('header.payload.signature', 600)
    const seen: { url: string; auth?: string }[] = []
    const adapter: AxiosAdapter = (config) => {
      const headers = config.headers as unknown as { get(name: string): unknown }
      seen.push({ url: String(config.url), auth: headers.get('Authorization') as string | undefined })
      return Promise.resolve({ data: { code: 200, message: 'success', data: null, timestamp: '2026-12-07T09:53:38Z' }, status: 200, statusText: '', headers: {}, config })
    }
    const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter }))
    await client.get('/companies')
    await client.post('/auth/refresh')
    expect(seen[0].auth).toBe('Bearer header.payload.signature')
    expect(seen[1].auth).toBeUndefined()
  })

  it('sends X-CSRF-Token on cookie-authenticated writes only', async () => {
    setCsrfToken('csrf-0123456789abcdef')
    const seen: { url: string; csrf?: string }[] = []
    const adapter: AxiosAdapter = (config) => {
      const headers = config.headers as unknown as { get(name: string): unknown }
      seen.push({ url: String(config.url), csrf: headers.get('X-CSRF-Token') as string | undefined })
      return Promise.resolve({ data: { code: 200, message: 'success', data: null, timestamp: '2026-12-07T09:53:38Z' }, status: 200, statusText: '', headers: {}, config })
    }
    const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter }))
    await client.post('/auth/logout')
    await client.get('/auth/csrf')
    await client.post('/companies', {})
    expect(seen[0].csrf).toBe('csrf-0123456789abcdef')
    expect(seen[1].csrf).toBeUndefined()
    expect(seen[2].csrf).toBeUndefined()
  })

  it('on 401 refreshes once and replays the request with the same body and Idempotency-Key', async () => {
    const seen: { url: string; auth?: string; idem?: string }[] = []
    const refresher = vi.fn(() => Promise.resolve({ accessToken: 'new.jwt.token', expiresIn: 600 }))
    setRefresher(refresher)
    const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter: flakyAdapter(seen) }))
    await expect(client.post('/companies', { companyName: 'ACME' }, { idempotencyKey: 'idem-42' })).resolves.toEqual({ ok: true })
    expect(refresher).toHaveBeenCalledTimes(1)
    expect(seen).toHaveLength(2)
    expect(seen[1].auth).toBe('Bearer new.jwt.token')
    // Replaying with a fresh key would let the server create the record twice.
    expect(seen[1].idem).toBe('idem-42')
  })

  it('replays at most once: a second 401 surfaces instead of looping', async () => {
    const seen: { url: string; auth?: string }[] = []
    const refresher = vi.fn(() => Promise.resolve({ accessToken: 'new.jwt.token', expiresIn: 600 }))
    setRefresher(refresher)
    const always: AxiosAdapter = (config) => {
      seen.push({ url: String(config.url) })
      return Promise.reject(new AxiosError('Request failed', AxiosError.ERR_BAD_REQUEST, config, {}, {
        data: UNAUTH,
        status: 401,
        statusText: '',
        headers: {},
        config
      }))
    }
    const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter: always }))
    const e = await catchError(client.get('/companies'))
    expect(e.code).toBe(401)
    expect(seen).toHaveLength(2)
    expect(refresher).toHaveBeenCalledTimes(1)
  })

  it('does not refresh-and-replay login / refresh / logout / me', async () => {
    const refresher = vi.fn(() => Promise.resolve({ accessToken: 'new.jwt.token', expiresIn: 600 }))
    setRefresher(refresher)
    for (const path of ['/auth/login', '/auth/refresh', '/auth/logout', '/auth/me']) {
      const adapter: AxiosAdapter = (config) =>
        Promise.reject(new AxiosError('Request failed', AxiosError.ERR_BAD_REQUEST, config, {}, {
          data: UNAUTH,
          status: 401,
          statusText: '',
          headers: {},
          config
        }))
      const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter }))
      const e = await catchError(client.post(path))
      expect(e.code, path).toBe(401)
    }
    expect(refresher).not.toHaveBeenCalled()
  })

  it('a failed refresh signs the user out instead of retrying forever', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    const seen: { url: string }[] = []
    setRefresher(() => Promise.reject(new Error('401')))
    const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter: flakyAdapter(seen) }))
    const e = await catchError(client.get('/companies'))
    expect(e.code).toBe(401)
    expect(seen).toHaveLength(1)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })
})
