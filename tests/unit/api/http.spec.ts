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
import { ApiError, NETWORK_ERROR_CODE, TIMEOUT_ERROR_CODE, isApiError } from '@/api/errors'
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

afterEach(() => setUnauthorizedHandler(null))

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
