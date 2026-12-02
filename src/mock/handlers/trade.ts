/**
 * T11: Trade Records mock handlers — port of prototype mock-crm.js `/customs/*` endpoints.
 *
 * Business rules:
 * - A record is evidence for a company only when it is linked with a reason; importer name alone is
 *   never enough. Unlinking also records a reason.
 * - HS 8534 = PCB evidence, 8473 = needs verification, anything else is not PCB evidence (TBD-15).
 * - Unknown quantity / value stays unknown; currencies are never added together.
 * - Import links by `importer_domain` only; unmatched records stay unlinked for a manual decision.
 */
import type { MockRequest, MockRouter } from '../adapter'
import type { TradeRecordRow } from '@/types'
import type { MockData, MockTrade } from '../types'
import { getMockDb } from '../db'
import { visible } from '../state'
import { clean, fail, ok, paginate } from '../util'
import { addActivity, syncCompany, tradeView } from '../crm'
import { newBatch } from '../datacenter'

const db = (): MockData => getMockDb().data
const bump = (): void => getMockDb().bump()

const DAY = 86_400_000

function payload(req: MockRequest): Record<string, unknown> {
  const body = req.body !== null && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {}
  return { ...req.query, ...body }
}

function sortRows(rows: TradeRecordRow[], sort: string): TradeRecordRow[] {
  const [key, dir] = (sort || 'shipmentDate,desc').split(',')
  const sign = dir === 'desc' ? -1 : 1
  return rows.slice().sort((a, b) => {
    const x = (a as unknown as Record<string, unknown>)[key]
    const y = (b as unknown as Record<string, unknown>)[key]
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    const xs = typeof x === 'string' ? x.toLowerCase() : x
    const ys = typeof y === 'string' ? y.toLowerCase() : y
    return (xs > ys ? 1 : xs < ys ? -1 : 0) * sign
  })
}

function getTrade(data: MockData, id: string): MockTrade {
  const t = data.crm.trades.find((x) => x.id === id)
  if (!t) throw fail(404, `Trade record ${id} not found`)
  return t
}

// ---------------------------------------------------------------- list

function listRows(data: MockData, q: Record<string, unknown>): TradeRecordRow[] {
  let rows = visible(data.crm.trades).map((t) => tradeView(data, t))
  const keyword = clean(q.keyword).toLowerCase()
  if (keyword) {
    rows = rows.filter((t) =>
      [t.id, t.importer, t.exporter, t.description, t.companyName, t.sourceRecordId]
        .some((v) => (v ?? '').toLowerCase().includes(keyword))
    )
  }
  const hsCode = clean(q.hsCode).replace(/\D/g, '')
  if (hsCode) rows = rows.filter((t) => t.hsCode.startsWith(hsCode))
  const country = clean(q.country)
  if (country) rows = rows.filter((t) => t.destinationCountry === country || t.originCountry === country)
  const link = clean(q.link)
  if (link) rows = rows.filter((t) => (link === 'LINKED' ? t.companyId !== null : t.companyId === null))
  const relevance = clean(q.relevance)
  if (relevance) rows = rows.filter((t) => t.pcbRelevance === relevance)
  const companyId = clean(q.companyId)
  if (companyId) rows = rows.filter((t) => t.companyId === Number(companyId))
  const days = clean(q.days)
  if (days) {
    const from = new Date(Date.now() - Number(days) * DAY).toISOString().slice(0, 10)
    rows = rows.filter((t) => t.shipmentDate >= from)
  }
  return rows
}

export function registerTradeHandlers(router: MockRouter): void {
  router.register('GET', /^\/customs\/records$/, (req) => {
    const data = db()
    const all = visible(data.crm.trades).map((t) => tradeView(data, t))
    const stats = {
      total: all.length,
      linked: all.filter((t) => t.companyId !== null).length,
      unlinked: all.filter((t) => t.companyId === null).length,
      pcbHs: all.filter((t) => t.pcbRelevance === 'PCB_HS').length,
      unknownValue: all.filter((t) => t.value === null).length,
      currencies: [...new Set(all.map((t) => t.currency).filter((c): c is NonNullable<typeof c> => c !== null))]
    }
    const rows = sortRows(listRows(data, req.query), clean(req.query.sort))
    return ok({ ...paginate(rows, req.query.page, req.query.size, 10), stats })
  })

  router.register('GET', /^\/customs\/records\/(TR-\d+)$/, (req) => {
    const data = db()
    const t = getTrade(data, req.params[0])
    return ok({ ...tradeView(data, t), history: t.history })
  })

  router.register('POST', /^\/customs\/records\/(TR-\d+)\/link$/, (req) => {
    const data = db()
    const q = payload(req)
    const t = getTrade(data, req.params[0])
    const reason = clean(q.reason) || null
    const at = Date.now()
    const target = q.companyId === null || q.companyId === '' || q.companyId === undefined ? null : Number(q.companyId)

    if (target === null) {
      if (t.companyId === null) throw fail(409, 'Record is not linked')
      const was = t.companyId
      t.companyId = null
      t.linkedBy = null
      t.linkedAt = null
      t.history.push({ at, event: `Unlinked from #${was}`, reason })
      addActivity(data, was, 'TRADE', `Trade record ${t.id} unlinked`, reason, { kind: 'TRADE', id: t.id })
      const c = data.companies.find((x) => x.id === was)
      if (c) syncCompany(data, c)
      bump()
      return ok(tradeView(data, t))
    }

    const c = data.companies.find((x) => x.id === target)
    if (!c) throw fail(400, 'Select an active company')
    if (t.companyId === c.id) throw fail(409, 'Already linked to this company')
    if (!reason) {
      throw fail(400, 'Explain why this record belongs to the company (evidence) — records are never linked by name alone')
    }
    const was = t.companyId
    t.companyId = c.id
    t.linkedBy = 'MANUAL'
    t.linkedAt = at
    t.history.push({ at, event: `Linked to #${c.id}${was ? ` (was #${was})` : ''}`, reason })
    addActivity(data, c.id, 'TRADE', `Trade record ${t.id} linked`, `${t.importer} · HS ${t.hsCode} · reason: ${reason}`, { kind: 'TRADE', id: t.id })
    bump()
    return ok(tradeView(data, t))
  })

  // ---------------------------------------------------------------- import

  router.register('POST', /^\/customs\/import-preview$/, (req) => {
    const data = db()
    const rows = importRows(payload(req))
    const out = { rows: rows.length, valid: 0, linked: 0, unlinked: 0, invalid: [] as { row: number; message: string }[], warnings: [] as { row: number; message: string }[], sample: [] as { row: number; importer: string; hs: string; date: string; value: string; link: string }[] }
    rows.forEach((row, i) => {
      const no = i + 2
      const parsed = parseTradeRow(data, row)
      if ('error' in parsed) {
        out.invalid.push({ row: no, message: parsed.error })
        return
      }
      out.valid += 1
      if (parsed.company) out.linked += 1
      else out.unlinked += 1
      if (parsed.unitMissing) out.warnings.push({ row: no, message: 'Quantity without unit — kept, but not aggregated' })
      if (parsed.record.pcbRelevance !== 'PCB_HS') {
        out.warnings.push({ row: no, message: `HS ${parsed.record.hsCode} is not a PCB code — not counted as PCB evidence` })
      }
      if (out.sample.length < 6) {
        out.sample.push({
          row: no,
          importer: parsed.record.importer,
          hs: parsed.record.hsCode,
          date: parsed.record.shipmentDate,
          value: parsed.record.value !== null ? `${parsed.record.value} ${parsed.record.currency ?? ''}` : 'Unknown',
          link: parsed.company ? `#${parsed.company.id}` : 'Unlinked'
        })
      }
    })
    return ok(out)
  })

  router.register('POST', /^\/customs\/import$/, (req) => {
    const data = db()
    const q = payload(req)
    const rows = importRows(q)
    if (!clean(q.source) || !clean(q.license)) throw fail(400, 'source and licence basis are required')
    const key = clean(q.idempotencyKey) || null
    const replayed = key ? data.datacenter.batches.find((b) => b.key === key) : undefined
    if (replayed) {
      return ok({ id: replayed.id, status: replayed.status, linked: replayed.linked, unlinked: replayed.created, failed: replayed.failed, replayed: true })
    }
    const at = Date.now()
    const batch = newBatch(
      data,
      {
        type: 'FILE_CSV',
        label: clean(q.fileName) || 'customs.csv',
        fileName: clean(q.fileName) || 'customs.csv',
        source: clean(q.source),
        license: clean(q.license),
        delimiter: clean(q.delimiter) || ',',
        total: rows.length,
        key
      },
      at
    )
    batch.entity = 'Trade records'
    rows.forEach((row, i) => {
      const no = i + 2
      const parsed = parseTradeRow(data, row)
      batch.processed += 1
      if ('error' in parsed) {
        batch.failed += 1
        batch.rows.push({ row: no, rawId: '', label: clean(row.importer) || `row ${no}`, outcome: 'FAILED', message: parsed.error, values: row })
        return
      }
      data.seq.TR = (data.seq.TR ?? 0) + 1
      const trade: MockTrade = {
        id: `TR-${String(data.seq.TR).padStart(6, '0')}`,
        ...parsed.record,
        buyer: null,
        supplier: null,
        hsVersion: 'As provided (mapping TBD-15)',
        weight: null,
        weightUnit: null,
        provider: clean(q.source),
        sourceRecordId: clean(row.record_id) || null,
        companyId: parsed.company ? parsed.company.id : null,
        linkedBy: parsed.company ? 'IMPORTER_DOMAIN' : null,
        linkedAt: parsed.company ? at : null,
        importedAt: at,
        importId: batch.id,
        history: [{ at, event: `Imported from ${batch.fileName}` }]
      }
      data.crm.trades.push(trade)
      if (parsed.company) {
        batch.linked += 1
        batch.rows.push({ row: no, rawId: '', label: trade.importer, outcome: 'LINKED', message: `${trade.id} linked to #${parsed.company.id} by importer domain`, companyId: parsed.company.id })
        syncCompany(data, parsed.company)
      } else {
        batch.created += 1
        batch.rows.push({ row: no, rawId: '', label: trade.importer, outcome: 'CREATED', message: `${trade.id} stored unlinked — link manually with evidence` })
      }
    })
    batch.finishedAt = at
    batch.status = !batch.failed ? 'COMPLETED' : batch.created + batch.linked ? 'PARTIAL_SUCCESS' : 'FAILED'
    bump()
    return ok({ id: batch.id, status: batch.status, linked: batch.linked, unlinked: batch.created, failed: batch.failed })
  })
}

// ---------------------------------------------------------------- import parsing

type ImportRow = Record<string, string>

const FORMULA_LIKE = /^[=@]|^[+\-][^\d\s]/

function importRows(q: Record<string, unknown>): ImportRow[] {
  const rows = Array.isArray(q.rows) ? q.rows : null
  if (!rows || !rows.length) throw fail(400, 'No data rows')
  return rows.map((r) => (r !== null && typeof r === 'object' ? (r as ImportRow) : {}))
}

function parseTradeRow(
  data: MockData,
  row: ImportRow
):
  | { error: string }
  | {
      record: Omit<MockTrade, 'id' | 'buyer' | 'supplier' | 'hsVersion' | 'weight' | 'weightUnit' | 'provider' | 'sourceRecordId' | 'companyId' | 'linkedBy' | 'linkedAt' | 'importedAt' | 'importId' | 'history'>
      company: MockData['companies'][number] | null
      unitMissing: boolean
    } {
  const bad = Object.entries(row).find(([, v]) => FORMULA_LIKE.test(String(v ?? '').trim()))
  if (bad) return { error: `Formula-like value in “${bad[0]}”` }
  const importer = clean(row.importer)
  if (!importer) return { error: 'Importer missing' }
  const hs = String(row.hs_code ?? '').replace(/[\s.]/g, '')
  if (!/^\d{4,10}$/.test(hs)) return { error: `HS code “${row.hs_code ?? ''}” must be 4–10 digits` }
  const date = clean(row.shipment_date)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))) {
    return { error: `Shipment date “${row.shipment_date ?? ''}” must be YYYY-MM-DD` }
  }
  const num = (v: unknown): number | null | 'invalid' => {
    const s = clean(v)
    if (!s) return null
    const n = Number(s.replace(/,/g, ''))
    return Number.isFinite(n) && n >= 0 ? n : 'invalid'
  }
  const quantity = num(row.quantity)
  if (quantity === 'invalid') return { error: 'quantity must be a positive number' }
  const value = num(row.trade_value)
  if (value === 'invalid') return { error: 'trade_value must be a positive number' }
  const currency = clean(row.currency).toUpperCase() || null
  if (value !== null && !currency) return { error: 'Currency is required when trade_value is given (no default currency)' }
  const domain = clean(row.importer_domain)
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
  const company = domain ? data.companies.find((c) => c.domain === domain) ?? null : null
  const pcbRelevance = hs.startsWith('8534') ? 'PCB_HS' : hs.startsWith('8473') ? 'VERIFY' : 'NOT_PCB'
  return {
    record: {
      importer,
      exporter: clean(row.exporter) || null,
      hsCode: hs,
      description: clean(row.product_description) || null,
      pcbRelevance,
      shipmentDate: date,
      quantity,
      quantityUnit: quantity === null ? null : clean(row.quantity_unit) || null,
      value,
      currency: value === null ? null : currency,
      originCountry: clean(row.origin_country).toUpperCase() || null,
      destinationCountry: clean(row.destination_country).toUpperCase() || null
    },
    company,
    unitMissing: quantity !== null && !clean(row.quantity_unit)
  }
}
