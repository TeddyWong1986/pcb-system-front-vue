import { describe, it, expect, beforeEach } from 'vitest'
import { createApiClient, createHttp } from '@/api/http'
import { MockRouter, createMockAdapter } from '@/mock/adapter'
import { mockControls } from '@/mock/state'
import { getMockDb } from '@/mock/db'
import { registerCoreHandlers } from '@/mock/handlers/core'
import { createCompaniesApi } from '@/api/modules/companies'
import { createDashboardApi } from '@/api/modules/dashboard'

function setup() {
  const router = new MockRouter()
  registerCoreHandlers(router)
  const adapter = createMockAdapter({ router, controls: mockControls, sleep: () => Promise.resolve() })
  const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter }))
  return { companies: createCompaniesApi(client), dashboard: createDashboardApi(client) }
}

beforeEach(() => {
  getMockDb().reset()
  mockControls.forceEmpty = false
  mockControls.failAll = false
  mockControls.failNext = false
})

describe('mock core handlers used by the shell (T03)', () => {
  it('GET /companies searches name or domain and paginates', async () => {
    const { companies } = setup()
    const all = await companies.list()
    expect(all.total).toBe(95)
    expect(all.records).toHaveLength(10)
    const hit = await companies.list({ keyword: 'demo1', size: 5 })
    expect(hit.total).toBe(10) // demo10 … demo19
    expect(hit.records).toHaveLength(5)
    const byName = await companies.list({ keyword: 'SAMPLE ELECTRONICS 01' })
    expect(byName.records.map((c) => c.companyName)).toEqual(['[DEMO] Sample Electronics 01'])
    expect((await companies.list({ keyword: 'no-such-company' })).total).toBe(0)
  })

  it('GET /companies filters by country / grade (UNKNOWN = ungraded) / status and sorts', async () => {
    const { companies } = setup()
    expect((await companies.list({ country: 'DE' })).total).toBe(20)
    // T09: the Data Center seed imports 9 companies (ungraded, status NEW, ids above 2000).
    expect((await companies.list({ grade: 'UNKNOWN' })).total).toBe(32)
    expect((await companies.list({ status: 'NEW' })).total).toBe(25)
    const sorted = await companies.list({ sort: 'id,desc', size: 2 })
    expect(sorted.records.map((c) => c.id)).toEqual([2009, 2008])
  })

  it('GET /notifications counts pending replies (REPLY only), unusable sources and overdue open tasks', async () => {
    const { dashboard } = setup()
    const items = await dashboard.listNotifications()
    // T08: 4 of the 6 demo sources are NOT_CONFIGURED / BLOCKED (prototype /notifications handler).
    expect(items.map((n) => [n.kind, n.count, n.route])).toEqual([
      ['PENDING_REPLIES', 11, '/email/inbox'],
      ['SOURCES_UNUSABLE', 4, '/lead-generation/sources'],
      ['OVERDUE_FOLLOWUPS', 11, '/followup/overdue']
    ])
  })

  it('auto-replies and bounces are not pending replies', async () => {
    const { dashboard } = setup()
    const db = getMockDb().data
    db.emails.push({ id: 9001, companyId: 1001, direction: 'INBOUND', handled: false, kind: 'AUTO_REPLY', at: Date.now() })
    db.emails.push({ id: 9002, companyId: 1001, direction: 'INBOUND', handled: false, kind: 'BOUNCE', at: Date.now() })
    const items = await dashboard.listNotifications()
    expect(items.find((n) => n.kind === 'PENDING_REPLIES')?.count).toBe(11)
  })

  it('empty-data mode returns no companies and only the source notification', async () => {
    const { companies, dashboard } = setup()
    mockControls.forceEmpty = true
    expect((await companies.list()).total).toBe(0)
    // Data sources are configuration, not records — the prototype keeps counting them.
    const items = await dashboard.listNotifications()
    expect(items.map((n) => n.kind)).toEqual(['SOURCES_UNUSABLE'])
  })
})
