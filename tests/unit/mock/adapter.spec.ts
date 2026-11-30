import { describe, it, expect, vi } from 'vitest'
import { createApiClient, createHttp } from '@/api/http'
import { isApiError } from '@/api/errors'
import { MockRouter, createMockAdapter, mockRouter, type MockRequest } from '@/mock/adapter'
import { createMockControls, visible } from '@/mock/state'
import { ok, paginate, pct } from '@/mock/util'
import { createDashboardApi } from '@/api/modules/dashboard'

function setup(latency = 0) {
  const router = new MockRouter()
  const controls = createMockControls({ latency })
  const onWrite = vi.fn()
  const sleep = vi.fn(() => Promise.resolve())
  const adapter = createMockAdapter({ router, controls, onWrite, sleep })
  const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter }))
  return { router, controls, onWrite, sleep, client }
}

async function codeOf(p: Promise<unknown>): Promise<number> {
  try {
    await p
    return 200
  } catch (e: unknown) {
    return isApiError(e) ? e.code : -999
  }
}

describe('mock/adapter (T02)', () => {
  it('simulates latency with the configured value', async () => {
    const { router, client, sleep } = setup(450)
    router.register('GET', '/a', () => ok(1))
    await client.get('/a')
    expect(sleep).toHaveBeenCalledWith(450)
  })

  it('"fail all" makes every request fail with 503 until switched off', async () => {
    const { router, client, controls } = setup()
    router.register('GET', '/a', () => ok(1))
    controls.failAll = true
    expect(await codeOf(client.get('/a'))).toBe(503)
    expect(await codeOf(client.get('/a'))).toBe(503)
    controls.failAll = false
    expect(await codeOf(client.get('/a'))).toBe(200)
  })

  it('"fail next" fails exactly one request and resets itself', async () => {
    const { router, client, controls } = setup()
    router.register('GET', '/a', () => ok(1))
    controls.failNext = true
    expect(await codeOf(client.get('/a'))).toBe(503)
    expect(controls.failNext).toBe(false)
    expect(await codeOf(client.get('/a'))).toBe(200)
  })

  it('"force empty" empties collections read through visible()', async () => {
    const { router, client, controls } = setup()
    const rows = [1, 2, 3]
    router.register('GET', '/rows', () => ok(paginate(visible(rows, controls), 1, 10)))
    await expect(client.get('/rows')).resolves.toMatchObject({ total: 3 })
    controls.forceEmpty = true
    await expect(client.get('/rows')).resolves.toEqual({ records: [], total: 0, page: 1, size: 10 })
  })

  it('passes regex params, merged query and parsed JSON body to the handler', async () => {
    const { router, client } = setup()
    let req: MockRequest | undefined
    router.register('PUT', /^\/companies\/(\d+)$/, (r) => {
      req = r
      return ok(null)
    })
    await client.request('PUT', '/companies/1042?tab=contacts', { params: { version: 3 }, data: { name: 'X' } })
    expect(req?.path).toBe('/companies/1042')
    expect(req?.params).toEqual(['1042'])
    expect(req?.query).toEqual({ tab: 'contacts', version: 3 })
    expect(req?.body).toEqual({ name: 'X' })
  })

  it('marks persistence dirty only after write requests (success or failure)', async () => {
    const { router, client, onWrite } = setup()
    router.register('GET', '/a', () => ok(1))
    router.register('POST', '/a', () => ok(1))
    await client.get('/a')
    expect(onWrite).not.toHaveBeenCalled()
    await client.post('/a', {})
    await codeOf(client.post('/missing', {}))
    expect(onWrite).toHaveBeenCalledTimes(2)
  })

  it('a handler crash becomes 500, not a fake success', async () => {
    const { router, client } = setup()
    router.register('GET', '/boom', () => {
      throw new Error('kaput')
    })
    expect(await codeOf(client.get('/boom'))).toBe(500)
  })

  it('only the shell and auth endpoints are registered (T03/T04); the dashboard answers 501 until T07', async () => {
    // Regression update (T03): GET /companies and GET /notifications; (T04): POST /auth/login, /auth/logout.
    expect(mockRouter.size).toBe(4)
    expect(mockRouter.match('POST', '/auth/login')).not.toBeNull()
    expect(mockRouter.match('GET', '/companies')).not.toBeNull()
    expect(mockRouter.match('GET', '/notifications')).not.toBeNull()
    expect(mockRouter.match('GET', '/dashboard/overview')).toBeNull()
    const { client } = setup()
    const dash = createDashboardApi(client)
    expect(await codeOf(dash.getOverview({ days: 30 }))).toBe(501)
  })
})

describe('mock/util (T02)', () => {
  it('pct returns null when the base is 0 and rounds to 0.1', () => {
    expect(pct(5, 0)).toBeNull()
    expect(pct(3, 2)).toBe(50)
    expect(pct(1, 3)).toBe(-66.7)
  })
})

describe('api/modules/dashboard (T02)', () => {
  it('exposes the 8 prototype endpoints with the right paths and range query', async () => {
    const { router, client } = setup()
    const seen: string[] = []
    router.register('GET', /^\/dashboard\/([a-z-]+)$/, (r) => {
      seen.push(`${r.params[0]}${r.query.days ? `?days=${String(r.query.days)}` : ''}`)
      return ok({})
    })
    const dash = createDashboardApi(client)
    await dash.getOverview({ days: 7 })
    await dash.getLeadsTrend({ days: 90 })
    await dash.getSourceStats()
    await dash.getConversion()
    await dash.getFollowupStats()
    await dash.getCountryStats()
    await dash.getGradeStats()
    await dash.getPendingReplies()
    expect(seen).toEqual([
      'overview?days=7',
      'leads-trend?days=90',
      'source-stats',
      'conversion',
      'followup-stats',
      'country-stats',
      'grade-stats',
      'pending-replies'
    ])
  })
})
