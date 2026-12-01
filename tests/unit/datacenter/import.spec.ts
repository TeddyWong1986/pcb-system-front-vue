/**
 * T09: Data Center workflows through the mock API (prototype pages-datacenter.js).
 * Verified end to end:
 *  - a CSV with a new company, an existing domain, an unknown country and a formula cell previews
 *    1 create / 1 link / 2 invalid and reports every outcome per row after the import;
 *  - a CRM_PAIR merge keeps company A, archives B (never deletes it) and moves B's contact count to A;
 *  - 409 conflicts: a resolved case cannot be resolved twice, a correction after import is refused.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { MockRouter, createMockAdapter } from '@/mock/adapter'
import { registerDatacenterHandlers } from '@/mock/handlers/datacenter'
import { createApiClient, createHttp } from '@/api/http'
import { mockControls } from '@/mock/state'
import { getMockDb } from '@/mock/db'
import { createDataCenterApi, type DataCenterApi } from '@/api/modules/datacenter'
import type { ImportFilePayload, ImportRowOutcome } from '@/types'

function setup(): DataCenterApi {
  const router = new MockRouter()
  registerDatacenterHandlers(router)
  const adapter = createMockAdapter({ router, controls: mockControls, sleep: () => Promise.resolve() })
  const client = createApiClient(createHttp({ baseURL: '/api/v1', adapter }))
  return createDataCenterApi(client)
}

const HEADERS = ['company_name', 'website', 'country_code', 'email']
const ROWS: Record<string, string>[] = [
  { company_name: '[DEMO] Imported Alpha GmbH', website: 'https://imported-alpha.example', country_code: 'DE', email: 'info@imported-alpha.example' },
  { company_name: 'Sample Electronics 01', website: 'https://demo01.example', country_code: 'DE', email: '' },
  { company_name: 'Germnay Circuits Ltd', website: 'https://germnay.example', country_code: 'Germnay', email: '' },
  { company_name: '=HYPERLINK("http://evil.example")', website: 'https://formula.example', country_code: 'DE', email: '' }
]

function payload(): ImportFilePayload {
  return { fileName: 't09-demo.csv', headers: HEADERS, rows: ROWS, delimiter: ',', source: 'Vendor licence', license: 'Own records' }
}

let api: DataCenterApi

beforeEach(() => {
  getMockDb().reset()
  mockControls.forceEmpty = false
  mockControls.failAll = false
  mockControls.failNext = false
  api = setup()
})

describe('Data Center — file import (T09)', () => {
  it('V-T09-027: preview counts one create, one link and two invalid rows (unknown country + formula cell)', async () => {
    const res = await api.previewCompanyImport(payload())
    expect(res.rows).toBe(4)
    expect(res.counts).toEqual({ create: 1, link: 1, review: 0, invalid: 2 })
    expect(res.invalid.map((r) => r.row)).toEqual([4, 5])
    expect(res.invalid[0].message).toContain('Unrecognized country')
    expect(res.invalid[1].message).toContain('Formula-like value')
  })

  it('V-T09-028: the import reports every row and the batch counts add up', async () => {
    const batch = await api.importCompanies(payload())
    expect(batch.total).toBe(4)
    expect(batch.success).toBe(1)
    expect(batch.duplicates).toBe(1)
    expect(batch.failed).toBe(2)
    expect(batch.success + batch.duplicates + batch.failed + batch.skipped).toBe(batch.total)
    expect(batch.status).toBe('PARTIAL_SUCCESS')

    const detail = await api.getImportBatch(batch.id)
    const outcomes = detail.rows.map((r) => r.outcome as ImportRowOutcome)
    expect(outcomes).toEqual(['CREATED', 'LINKED', 'FAILED', 'FAILED'])
    expect(detail.rows[2].message).toContain('Germnay')
    expect(detail.rows[3].message).toContain('Formula')
  })

  it('V-T09-029: a row that fails validation never creates a company', async () => {
    const db = getMockDb()
    const before = db.data.companies.length
    await api.importCompanies(payload())
    expect(db.data.companies.length).toBe(before + 1)
  })

  it('V-T09-030: source and licence basis are required and a missing column is refused', async () => {
    await expect(api.previewCompanyImport({ ...payload(), license: '' })).rejects.toMatchObject({ code: 400 })
    await expect(api.previewCompanyImport({ ...payload(), headers: ['company_name'] })).rejects.toMatchObject({ code: 400 })
  })
})

describe('Data Center — duplicate merge (T09)', () => {
  it('V-T09-031: merging a CRM pair archives the other company and moves its contacts', async () => {
    const db = getMockDb()
    const detail = await api.getDuplicateCase('DR-0001')
    expect(detail.type).toBe('CRM_PAIR')
    const a = detail.a
    const b = detail.b
    expect(a?.kind).toBe('COMPANY')
    expect(b?.kind).toBe('COMPANY')
    const aId = Number(a?.id)
    const bId = Number(b?.id)

    const resolved = await api.resolveDuplicateCase('DR-0001', { action: 'MERGE', fields: { companyName: 'a' }, idempotencyKey: 'k-merge-1' })
    expect(resolved.status).toBe('RESOLVED')
    expect(resolved.decision?.action).toBe('MERGE')

    const kept = db.data.companies.find((c) => c.id === aId)
    const archived = db.data.archived.find((c) => c.id === bId)
    expect(kept).toBeTruthy()
    expect(archived).toBeTruthy()
    expect(archived?.mergedInto).toBe(aId)
    expect(archived?.archivedBy).toContain('DR-0001')
    expect(kept?.contacts).toBe((a?.contacts ?? 0) + (b?.contacts ?? 0))
    expect(db.data.companies.some((c) => c.id === bId)).toBe(false)
  })

  it('V-T09-032: a resolved case cannot be resolved a second time (409), the same key replays', async () => {
    await api.resolveDuplicateCase('DR-0001', { action: 'KEEP_A', idempotencyKey: 'k-keep-1' })
    await expect(api.resolveDuplicateCase('DR-0001', { action: 'KEEP_B', idempotencyKey: 'k-keep-2' })).rejects.toMatchObject({ code: 409 })
    const replay = await api.resolveDuplicateCase('DR-0001', { action: 'KEEP_A', idempotencyKey: 'k-keep-1' })
    expect(replay.decision?.action).toBe('KEEP_A')
  })

  it('V-T09-033: an invalid merge field choice is refused', async () => {
    await expect(api.resolveDuplicateCase('DR-0001', { action: 'MERGE', fields: { website: 'a' } })).rejects.toMatchObject({ code: 400 })
  })

  it('V-T09-034: a correction after import is refused (raw data stays immutable)', async () => {
    const imported = await api.listRawRecords({ status: 'IMPORTED', page: 1, size: 1 })
    const rawId = imported.records[0].id
    await expect(api.correctNormalized(rawId, { overrides: { companyName: 'Changed' }, note: 'test correction' })).rejects.toMatchObject({ code: 409 })
  })
})
