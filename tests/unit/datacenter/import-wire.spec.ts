/**
 * API-08.04: the Data Center client against the *real* Java wire shapes.
 *
 * The pages were written against prototype mocks (paged envelopes, `type: 'SEARCH_RESULTS'`,
 * `{ importId }` in the body of the raw-record import). These assertions pin the mapping that
 * keeps the two CRM import entries working against the real backend:
 *  - `GET /imports` is a bare array and has to become a page envelope;
 *  - `GET /imports/{id}` has no rows, they come from `GET /imports/{id}/rows`;
 *  - the raw-record import takes the batch as a query parameter, not a body field;
 *  - batch types on the wire are RAW / CSV / EXCEL.
 */
import { describe, expect, it } from 'vitest'
import { createDataCenterApi } from '@/api/modules/datacenter'
import type { ApiClient } from '@/api/http'

interface Call {
  method: string
  url: string
  payload?: unknown
}

function stubClient(routes: Record<string, unknown>): { client: ApiClient; calls: Call[] } {
  const calls: Call[] = []
  const respond = (url: string): unknown => {
    for (const [prefix, body] of Object.entries(routes)) {
      if (url.startsWith(prefix)) return body
    }
    throw new Error(`unexpected request: ${url}`)
  }
  const client: ApiClient = {
    request: async <T>(_method: string, url: string) => respond(url) as T,
    get: async <T>(url: string, params?: unknown) => {
      calls.push({ method: 'GET', url, payload: params })
      return respond(url) as T
    },
    post: async <T>(url: string, data?: unknown) => {
      calls.push({ method: 'POST', url, payload: data })
      return respond(url) as T
    },
    put: async <T>(url: string, data?: unknown) => {
      calls.push({ method: 'PUT', url, payload: data })
      return data as T
    },
    patch: async <T>(url: string, data?: unknown) => {
      calls.push({ method: 'PATCH', url, payload: data })
      return data as T
    },
    delete: async <T>(url: string, params?: unknown) => {
      calls.push({ method: 'DELETE', url, payload: params })
      return undefined as T
    }
  }
  return { client, calls }
}

const BATCH_WIRE = {
  id: 9001,
  type: 'RAW',
  label: 'Search: pcb · 3 results',
  total: 3,
  imported: 2,
  created: 1,
  linked: 1,
  review: 0,
  skipped: 0,
  failed: 1,
  status: 'PARTIAL_SUCCESS',
  ruleVersion: 'j12-normalize-rules',
  fileName: null,
  entity: 'Companies',
  source: null,
  license: null,
  delimiter: null,
  createdAt: '2026-12-12T05:15:19.882-08:00',
  finishedAt: '2026-12-12T05:15:29.882-08:00'
}

describe('Data Center client — real import-batch wire shapes (API-08.04)', () => {
  it('maps the bare GET /imports array into a page envelope with outcome counters', async () => {
    const { client } = stubClient({ '/imports': [BATCH_WIRE] })
    const page = await createDataCenterApi(client).listImportBatches({ page: 1, size: 20 })

    expect(page.records).toHaveLength(1)
    expect(page.total).toBe(1)
    expect(page.page).toBe(1)
    const batch = page.records[0]
    expect(batch.id).toBe('9001')
    expect(batch.success).toBe(1)
    expect(batch.duplicates).toBe(1)
    expect(batch.processed).toBe(3)
    expect(batch.failed).toBe(1)
    expect(batch.status).toBe('PARTIAL_SUCCESS')
    expect(batch.createdAt).toBe(Date.parse(BATCH_WIRE.createdAt))
    expect(batch.typeLabel).not.toBe('datacenter.enum.importType.RAW')
    expect(page.stats).toEqual({ batches: 1, rows: 3, created: 1, duplicates: 1, failed: 1 })
  })

  it('loads the per-row ledger from /imports/{id}/rows when the detail has no rows', async () => {
    const { client, calls } = stubClient({
      '/imports/9001/rows': [
        {
          rowNo: 2,
          rawId: 555,
          label: 'Brand New Co',
          outcome: 'CREATED',
          message: 'Created company',
          companyId: 7788,
          caseId: null,
          values: { company_name: 'Brand New Co', size: 3 }
        }
      ],
      '/imports/9001': BATCH_WIRE
    })
    const detail = await createDataCenterApi(client).getImportBatch('9001')

    expect(calls.map((call) => call.url)).toEqual(['/imports/9001', '/imports/9001/rows'])
    expect(detail.rows).toHaveLength(1)
    expect(detail.rows[0]).toMatchObject({ row: 2, rawId: '555', outcome: 'CREATED', companyId: '7788' })
    expect(detail.rows[0].values).toEqual({ company_name: 'Brand New Co', size: '3' })
  })

  it('passes the batch id to the raw-record import as a query parameter', async () => {
    const { client, calls } = stubClient({ '/raw-data/': { outcome: 'CREATED', companyId: 5 } })
    await createDataCenterApi(client).importRawRecord('42', '9001')

    expect(calls[0].url).toBe('/raw-data/42/import?batchId=9001')
    expect(calls[0].payload).toBeUndefined()
  })

  it('maps POST /companies/batch-import onto the batch view counters', async () => {
    const { client, calls } = stubClient({
      '/companies/batch-import': { ...BATCH_WIRE, type: 'CSV', replayed: true }
    })
    const batch = await createDataCenterApi(client).importCompanies({
      fileName: 'companies.csv',
      headers: ['company_name'],
      rows: [{ company_name: 'X' }],
      source: 'Vendor licence',
      license: 'Own records'
    })

    expect(calls[0].url).toBe('/companies/batch-import')
    expect(batch.type).toBe('CSV')
    expect(batch.success).toBe(1)
    expect(batch.duplicates).toBe(1)
    expect(batch.replayed).toBe(true)
  })

  it('sends the batch type the backend CHECK accepts', async () => {
    const { client, calls } = stubClient({ '/imports': BATCH_WIRE })
    await createDataCenterApi(client).createImportBatch({ type: 'RAW', label: 'x', total: 1 })

    expect(calls[0].payload).toMatchObject({ type: 'RAW' })
  })
})
