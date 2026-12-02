/**
 * T11: Contacts list / import and Trade Records (link, unlink, import) at the mock-handler level.
 *
 * The rules proven here are the ones the UI depends on:
 * - Contactability comes from stored data only (archive → DNC → no email → suppressed → OK) and a
 *   contact without an email stays "No email" — an address is never invented.
 * - Imported contacts match a company by exact website domain only, start as UNVERIFIED and are
 *   idempotent per import key.
 * - A trade record is linked only with evidence; a second link to the same company is a 409 and the
 *   history keeps both the link and the unlink reason.
 * - Imported customs rows link by importer domain only; currencies are listed, never summed.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { MockRouter, type HttpMethod, type MockRequest } from '@/mock/adapter'
import { registerCrmHandlers } from '@/mock/handlers/crm'
import { registerTradeHandlers } from '@/mock/handlers/trade'
import { getMockDb } from '@/mock/db'
import { MockError } from '@/mock/util'
import { CRM_TITLES } from '@/mock/crm'
import type { MockData } from '@/mock/types'
import type {
  ContactImportPreview,
  ContactImportResult,
  ContactListPage,
  TradeImportPreview,
  TradeImportResult,
  TradeRecordDetail,
  TradeRecordListPage,
  TradeRecordRow
} from '@/types'

const data = (): MockData => getMockDb().data

function makeRouter(): MockRouter {
  const router = new MockRouter()
  registerCrmHandlers(router)
  registerTradeHandlers(router)
  return router
}

interface CallOptions {
  query?: Record<string, unknown>
  body?: unknown
}

function call<T>(router: MockRouter, method: HttpMethod, path: string, options: CallOptions = {}): T {
  const match = router.match(method, path)
  if (!match) throw new Error(`No handler for ${method} ${path}`)
  const req: MockRequest = { method, path, query: options.query ?? {}, body: options.body, params: match.params, headers: {} }
  const res = match.handler(req) as { code: number; data: T }
  expect(res.code).toBe(200)
  return res.data
}

function statusOf(router: MockRouter, method: HttpMethod, path: string, options: CallOptions = {}): number {
  const match = router.match(method, path)
  if (!match) throw new Error(`No handler for ${method} ${path}`)
  const req: MockRequest = { method, path, query: options.query ?? {}, body: options.body, params: match.params, headers: {} }
  try {
    match.handler(req)
    return 200
  } catch (e: unknown) {
    if (e instanceof MockError) return e.status
    throw e
  }
}

function importPayload(rows: Record<string, string>[], key = 'test-key') {
  return { fileName: 'test.csv', headers: Object.keys(rows[0] ?? {}), rows, delimiter: ',', source: 'Test file', license: 'Demo / self-collected', idempotencyKey: key }
}

/** An active company that has a website domain (contacts match by domain only). */
function companyWithDomain(): { id: number; domain: string; countryCode: string } {
  const c = data().companies.find((x) => !!x.domain)
  if (!c) throw new Error('seed has no company with a domain')
  return { id: c.id, domain: c.domain as string, countryCode: c.countryCode }
}

beforeEach(() => {
  getMockDb().reset()
})

describe('T11 contacts list', () => {
  it('returns the seeded 128 active contacts with the five contactability stats', () => {
    const page = call<ContactListPage>(makeRouter(), 'GET', '/contacts', { query: { page: 1, size: 10 } })
    expect(page.records).toHaveLength(10)
    expect(page.stats.total).toBe(128)
    expect(page.stats.contactable + page.stats.unverified + page.stats.blocked + page.stats.noEmail).toBe(128)
    expect(page.stats.noEmail).toBeGreaterThan(0)
  })

  it('filters by contactability without inventing an address', () => {
    const router = makeRouter()
    const page = call<ContactListPage>(router, 'GET', '/contacts', { query: { contactability: 'NO_EMAIL', size: 100 } })
    expect(page.records.length).toBe(page.stats.noEmail)
    expect(page.records.every((r) => r.email === null && r.contactability.state === 'NO_EMAIL')).toBe(true)
  })

  it('filters "no email", "other job titles", archived rows and a keyword', () => {
    const router = makeRouter()
    const none = call<ContactListPage>(router, 'GET', '/contacts', { query: { status: 'NONE', size: 200 } })
    expect(none.records.every((r) => r.email === null && r.emailStatus === null)).toBe(true)

    const other = call<ContactListPage>(router, 'GET', '/contacts', { query: { jobTitle: 'OTHER', size: 200 } })
    expect(other.records.every((r) => !(CRM_TITLES as readonly string[]).includes(r.jobTitle ?? ''))).toBe(true)

    const first = data().crm.contacts[0]
    const byId = call<ContactListPage>(router, 'GET', '/contacts', { query: { keyword: first.id.toLowerCase(), size: 50 } })
    expect(byId.records.some((r) => r.id === first.id)).toBe(true)

    const archived = call<ContactListPage>(router, 'GET', '/contacts', { query: { archived: '1', size: 50 } })
    expect(archived.records.every((r) => r.archived)).toBe(true)
    expect(archived.stats.archived).toBe(archived.total)
  })

  it('filters by company', () => {
    const target = data().crm.contacts.find((c) => !c.archived)
    if (!target) throw new Error('no contact')
    const page = call<ContactListPage>(makeRouter(), 'GET', '/contacts', { query: { companyId: String(target.companyId), size: 200 } })
    expect(page.records.length).toBeGreaterThan(0)
    expect(page.records.every((r) => r.companyId === target.companyId)).toBe(true)
  })
})

describe('T11 contacts import', () => {
  it('previews by domain, rejecting an unknown company, a bad email and a formula', () => {
    const company = companyWithDomain()
    const preview = call<ContactImportPreview>(makeRouter(), 'POST', '/contacts/import-preview', {
      body: importPayload([
        { company_domain: company.domain, full_name: 'Test Buyer', email: 'buyer@example.test', job_title: 'Purchasing Manager' },
        { company_domain: 'not-a-company.example', full_name: 'Nobody' },
        { company_domain: company.domain, full_name: 'Bad Email', email: 'not-an-email' },
        { company_domain: company.domain, full_name: '=cmd|calc' }
      ])
    })
    expect(preview.rows).toBe(4)
    expect(preview.create).toBe(1)
    expect(preview.invalid).toHaveLength(3)
    expect(preview.invalid.some((i) => /domain/i.test(i.message))).toBe(true)
    expect(preview.invalid.some((i) => /email/i.test(i.message))).toBe(true)
    expect(preview.invalid.some((i) => /formula/i.test(i.message))).toBe(true)
    expect(preview.sample[0]?.company).toBe(data().companies.find((c) => c.domain === company.domain)?.companyName)
  })

  it('creates UNVERIFIED contacts and is idempotent per import key', () => {
    const router = makeRouter()
    const company = companyWithDomain()
    const payload = importPayload([{ company_domain: company.domain, full_name: 'Fresh Contact', email: 'fresh@example.test' }], 'key-1')

    const before = data().crm.contacts.length
    const first = call<ContactImportResult>(router, 'POST', '/contacts/batch-import', { body: payload })
    expect(first.created).toBe(1)
    expect(first.failed).toBe(0)
    expect(data().crm.contacts).toHaveLength(before + 1)

    const created = data().crm.contacts[data().crm.contacts.length - 1]
    expect(created.emailStatus).toBe('UNVERIFIED')
    expect(created.source).toBe('CSV_IMPORT')

    const replay = call<ContactImportResult>(router, 'POST', '/contacts/batch-import', { body: payload })
    expect(replay.id).toBe(first.id)
    expect(data().crm.contacts).toHaveLength(before + 1)
  })

  it('requires a source and a licence basis', () => {
    const company = companyWithDomain()
    const body = { ...importPayload([{ company_domain: company.domain, full_name: 'X' }]), source: '' }
    expect(statusOf(makeRouter(), 'POST', '/contacts/batch-import', { body })).toBe(400)
  })
})

describe('T11 trade records', () => {
  it('seeds 114 records, 6 of them unlinked, and never sums currencies', () => {
    const page = call<TradeRecordListPage>(makeRouter(), 'GET', '/customs/records', { query: { size: 1 } })
    expect(page.stats.total).toBe(114)
    expect(page.stats.unlinked).toBe(6)
    expect(page.stats.linked).toBe(108)
    expect(page.stats.currencies.length).toBeGreaterThan(0)
    expect(page.stats.unknownValue).toBeGreaterThan(0)
  })

  it('filters unlinked, PCB evidence and HS prefix', () => {
    const router = makeRouter()
    const unlinked = call<TradeRecordListPage>(router, 'GET', '/customs/records', { query: { link: 'UNLINKED', size: 100 } })
    expect(unlinked.records).toHaveLength(6)
    expect(unlinked.records.every((r) => r.companyId === null)).toBe(true)

    const pcb = call<TradeRecordListPage>(router, 'GET', '/customs/records', { query: { relevance: 'PCB_HS', size: 200 } })
    expect(pcb.records.every((r) => r.pcbRelevance === 'PCB_HS')).toBe(true)

    const hs = call<TradeRecordListPage>(router, 'GET', '/customs/records', { query: { hsCode: '8534', size: 200 } })
    expect(hs.records.every((r) => r.hsCode.startsWith('8534'))).toBe(true)
  })

  it('links with evidence, refuses a second link to the same company and records the unlink reason', () => {
    const router = makeRouter()
    const record = data().crm.trades.find((t) => t.companyId === null)
    const company = data().companies[0]
    if (!record || !company) throw new Error('seed incomplete')

    expect(statusOf(router, 'POST', `/customs/records/${record.id}/link`, { body: { companyId: company.id } })).toBe(400)

    const linked = call<TradeRecordRow>(router, 'POST', `/customs/records/${record.id}/link`, {
      body: { companyId: company.id, reason: 'Importer address matches the registered address' }
    })
    expect(linked.companyId).toBe(company.id)
    expect(linked.linkedBy).toBe('MANUAL')

    expect(statusOf(router, 'POST', `/customs/records/${record.id}/link`, { body: { companyId: company.id, reason: 'again' } })).toBe(409)

    const unlinked = call<TradeRecordRow>(router, 'POST', `/customs/records/${record.id}/link`, {
      body: { companyId: null, reason: 'Wrong company — linked by mistake' }
    })
    expect(unlinked.companyId).toBeNull()

    const detail = call<TradeRecordDetail>(router, 'GET', `/customs/records/${record.id}`)
    expect(detail.history.some((h) => h.reason === 'Importer address matches the registered address')).toBe(true)
    expect(detail.history.some((h) => h.reason === 'Wrong company — linked by mistake')).toBe(true)

    expect(statusOf(router, 'POST', `/customs/records/${record.id}/link`, { body: { companyId: null, reason: 'x' } })).toBe(409)
  })

  it('imports by importer domain and leaves unknown importers unlinked', () => {
    const router = makeRouter()
    const company = companyWithDomain()
    const rows = [
      {
        importer: 'Example Circuits GmbH',
        importer_domain: company.domain,
        hs_code: '853400',
        shipment_date: '2026-10-15',
        quantity: '5000',
        quantity_unit: 'PCS',
        trade_value: '12500',
        currency: 'USD',
        destination_country: company.countryCode
      },
      { importer: 'Unknown Trading', hs_code: '847330', shipment_date: '2026-09-01' },
      { importer: 'Bad HS', hs_code: '85', shipment_date: '2026-09-01' }
    ]

    const preview = call<TradeImportPreview>(router, 'POST', '/customs/import-preview', { body: importPayload(rows) })
    expect(preview.rows).toBe(3)
    expect(preview.valid).toBe(2)
    expect(preview.linked).toBe(1)
    expect(preview.unlinked).toBe(1)
    expect(preview.invalid).toHaveLength(1)
    expect(preview.invalid[0]?.message).toMatch(/HS code/)

    const before = data().crm.trades.length
    const res = call<TradeImportResult>(router, 'POST', '/customs/import', { body: importPayload(rows, 'trade-key-1') })
    expect(res.linked).toBe(1)
    expect(res.unlinked).toBe(1)
    expect(res.failed).toBe(1)
    expect(data().crm.trades).toHaveLength(before + 2)

    const imported = data().crm.trades[data().crm.trades.length - 1]
    expect(imported.hsCode).toBe('847330')
    expect(imported.pcbRelevance).toBe('VERIFY')
    expect(imported.companyId).toBeNull()
    expect(imported.value).toBeNull()

    const replay = call<TradeImportResult>(router, 'POST', '/customs/import', { body: importPayload(rows, 'trade-key-1') })
    expect(replay.id).toBe(res.id)
    expect(data().crm.trades).toHaveLength(before + 2)
  })

  it('keeps a value without a currency invalid (no default currency)', () => {
    const preview = call<TradeImportPreview>(makeRouter(), 'POST', '/customs/import-preview', {
      body: importPayload([{ importer: 'X', hs_code: '853400', shipment_date: '2026-10-15', trade_value: '100' }])
    })
    expect(preview.valid).toBe(0)
    expect(preview.invalid[0]?.message).toMatch(/Currency/)
  })
})
