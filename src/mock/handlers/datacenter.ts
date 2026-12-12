/**
 * T09: Data Center mock handlers — port of prototype mock-datacenter.js endpoints.
 *
 * Raw Data (read + import) · Data Cleaning (normalize / correct / reject) · Duplicate Review
 * (list / detail / resolve / CRM scan) · Import History (list / detail / create / file import).
 *
 * Business rules carried over:
 * - Raw data is immutable; cleaning and corrections only add versions (PUT answers 409 after import).
 * - Fuzzy matches only ever create candidates; a merge needs an explicit decision, and the merged
 *   company is archived (never deleted) with its contacts moved to the survivor.
 * - Every row of an import reports its own outcome; nothing is dropped silently.
 * - Formula injection is blocked on every original value (DATA-SOURCE §10).
 */
import type { MockRouter, MockRequest } from '../adapter'
import type { MockData } from '../types'
import { getMockDb } from '../db'
import { ok, fail, clean, toInt } from '../util'
import {
  IMPORT_COLUMNS,
  batchDetail,
  batchView,
  caseView,
  correctRecord,
  duplicatePage,
  importFile,
  importPage,
  importRaw,
  newBatch,
  normView,
  normalizedPage,
  previewRows,
  rawById,
  rawDetail,
  rawPage,
  resolveCase,
  reviewRecord,
  RULE_VERSION,
  scanCompanies,
  runNormalize
} from '../datacenter'

type Body = Record<string, unknown>

function bodyOf(req: MockRequest): Body {
  return (req.body ?? {}) as Body
}

function dataOf(): MockData {
  return getMockDb().data
}

function bump(): void {
  getMockDb().bump()
}

function rawOf(data: MockData, id: string) {
  const raw = rawById(data, id)
  if (!raw) throw fail(404, `Raw record ${id} not found`)
  return raw
}

function caseOf(data: MockData, id: string) {
  const c = data.datacenter.cases.find((x) => x.id === id)
  if (!c) throw fail(404, `Review case ${id} not found`)
  return c
}

function batchOf(data: MockData, id: string) {
  const b = data.datacenter.batches.find((x) => x.id === id)
  if (!b) throw fail(404, `Import batch ${id} not found`)
  return b
}

/** Shared validation of `POST /companies/import-preview` and `POST /companies/batch-import`. */
function fileCheck(body: Body): Record<string, string>[] {
  const rows = body.rows as Record<string, string>[] | undefined
  if (!Array.isArray(rows) || !rows.length) throw fail(400, 'No data rows')
  if (rows.length > 1000) throw fail(400, 'At most 1000 rows per file (TBD-24)')
  if (!clean(body.source) || !clean(body.license)) throw fail(400, 'source and license basis are required')
  const headers = (body.headers ?? []) as string[]
  const missing = ['company_name', 'country_code'].filter((c) => !headers.includes(c))
  if (missing.length) throw fail(400, `Missing required column(s): ${missing.join(', ')}`)
  return rows
}

export function registerDatacenterHandlers(router: MockRouter): void {
  // ---------- Raw Data ----------
  router.register('GET', /^\/raw-data$/, (req: MockRequest) => {
    const data = dataOf()
    const page = rawPage(data, req.query)
    return ok({ ...page, records: page.records, stats: page.stats })
  })

  router.register('GET', /^\/raw-data\/(RAW-\d+)$/, (req: MockRequest) => {
    const data = dataOf()
    return ok(rawDetail(data, rawOf(data, req.params[0])))
  })

  /** Same pipeline as a file row; idempotent (repeat → ALREADY_IMPORTED / ALREADY_IN_REVIEW). */
  router.register('POST', /^\/raw-data\/(RAW-\d+)\/import$/, (req: MockRequest) => {
    const data = dataOf()
    const raw = rawOf(data, req.params[0])
    const body = bodyOf(req)
    // 与后端一致：批次号走 query `?batchId=`（body.importId 仅为旧调用方兜底）。
    const batchId = clean(req.query.batchId) || clean(body.importId)
    const batch = batchId ? batchOf(data, batchId) : undefined
    const out = importRaw(data, raw, { batch, via: batch ? batch.label : 'Single import' })
    bump()
    return ok(out)
  })

  // ---------- Data Cleaning ----------
  router.register('POST', /^\/data\/normalize$/, (req: MockRequest) => {
    const data = dataOf()
    const body = bodyOf(req)
    const out = runNormalize(
      data,
      { rawIds: (body.rawIds ?? []) as string[], scope: clean(body.scope), rules: (body.rules ?? {}) as never },
      Date.now()
    )
    bump()
    return ok(out)
  })

  router.register('GET', /^\/normalized-data$/, (req: MockRequest) => {
    const data = dataOf()
    const page = normalizedPage(data, req.query)
    return ok({ ...page, records: page.records, stats: page.stats, ruleVersion: RULE_VERSION })
  })

  router.register('GET', /^\/normalized-data\/(RAW-\d+)$/, (req: MockRequest) => {
    const data = dataOf()
    return ok(normView(data, rawOf(data, req.params[0]), true))
  })

  router.register('PUT', /^\/normalized-data\/(RAW-\d+)$/, (req: MockRequest) => {
    const data = dataOf()
    const raw = rawOf(data, req.params[0])
    const body = bodyOf(req)
    const rec = correctRecord(
      data,
      raw,
      { overrides: (body.overrides ?? {}) as Record<string, string>, note: clean(body.note), version: body.version as number | undefined },
      'Owner',
      Date.now()
    )
    bump()
    return ok({ ...normView(data, raw, true), version: rec.version })
  })

  router.register('POST', /^\/normalized-data\/(RAW-\d+)\/review$/, (req: MockRequest) => {
    const data = dataOf()
    const raw = rawOf(data, req.params[0])
    const body = bodyOf(req)
    const row = reviewRecord(data, raw, { decision: clean(body.decision), reason: clean(body.reason), note: clean(body.note) }, 'Owner', Date.now())
    bump()
    return ok(row)
  })

  // ---------- Duplicate Review ----------
  router.register('GET', /^\/duplicate-reviews$/, (req: MockRequest) => {
    const data = dataOf()
    const page = duplicatePage(data, req.query)
    return ok({ ...page, records: page.records, stats: page.stats })
  })

  router.register('GET', /^\/duplicate-reviews\/(DR-\d+)$/, (req: MockRequest) => {
    const data = dataOf()
    return ok(caseView(data, caseOf(data, req.params[0]), true))
  })

  router.register('POST', /^\/duplicate-reviews\/(DR-\d+)\/resolve$/, (req: MockRequest) => {
    const data = dataOf()
    const c = caseOf(data, req.params[0])
    const body = bodyOf(req)
    resolveCase(
      data,
      c,
      {
        action: clean(body.action),
        fields: (body.fields ?? {}) as Record<string, string>,
        note: clean(body.note),
        idempotencyKey: clean(body.idempotencyKey) || undefined
      },
      'Owner',
      Date.now()
    )
    bump()
    return ok(caseView(data, c, true))
  })

  router.register('POST', /^\/companies\/deduplicate$/, () => {
    const data = dataOf()
    const made = scanCompanies(data, 'Manual CRM scan', Date.now())
    if (made.length) bump()
    return ok({ scanned: data.companies.length, newCases: made, openCases: data.datacenter.cases.filter((c) => c.status === 'OPEN').length })
  })

  // ---------- Import History ----------
  router.register('GET', /^\/imports$/, (req: MockRequest) => {
    const data = dataOf()
    const page = importPage(data, req.query)
    return ok({ ...page, records: page.records, stats: page.stats })
  })

  router.register('GET', /^\/imports\/(IMP-\d+)$/, (req: MockRequest) => {
    const data = dataOf()
    return ok(batchDetail(data, batchOf(data, req.params[0])))
  })

  router.register('POST', /^\/imports$/, (req: MockRequest) => {
    const data = dataOf()
    const body = bodyOf(req)
    const type = clean(body.type)
    if (!['RAW', 'CSV', 'EXCEL'].includes(type)) throw fail(400, 'Unknown import type')
    const total = toInt(body.total, -1)
    if (total < 1 || total > 1000) throw fail(400, 'total must be 1–1000')
    const b = newBatch(data, { type: type as never, label: clean(body.label) || type, total, key: clean(body.idempotencyKey) || null }, Date.now())
    bump()
    return ok(batchView(b))
  })

  router.register('POST', /^\/companies\/import-preview$/, (req: MockRequest) => {
    const data = dataOf()
    const body = bodyOf(req)
    const rows = fileCheck(body)
    const headers = (body.headers ?? []) as string[]
    return ok({
      ...previewRows(data, rows),
      fileName: clean(body.fileName),
      delimiter: clean(body.delimiter),
      unknownColumns: headers.filter((h) => !IMPORT_COLUMNS.includes(h))
    })
  })

  router.register('POST', /^\/companies\/batch-import$/, (req: MockRequest) => {
    const data = dataOf()
    const body = bodyOf(req)
    const rows = fileCheck(body)
    const key = clean(body.idempotencyKey)
    if (key) {
      const seen = data.datacenter.batches.find((b) => b.key === key)
      if (seen) return ok({ ...batchView(seen), replayed: true })
    }
    const b = importFile(
      data,
      { fileName: clean(body.fileName) || 'upload.csv', source: clean(body.source), license: clean(body.license), delimiter: clean(body.delimiter), key: key || undefined },
      rows,
      Date.now()
    )
    bump()
    return ok(batchView(b))
  })
}
