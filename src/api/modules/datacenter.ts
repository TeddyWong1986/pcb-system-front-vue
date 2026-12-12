/**
 * Data Center API (T09; UI-PAGE-MAP Raw Data / Data Cleaning / Duplicate Review / Import History).
 * Paths follow prototype mock-datacenter.js; candidate endpoints are commented per §1.5.
 *
 * Business rules kept from the prototype:
 * - Raw data is immutable: cleaning, correction and import only create new versions.
 * - Fuzzy matches never merge; a merge is always an explicit, confirmed decision.
 * - Import outcomes are per row; failed rows are reported, never dropped silently.
 */
import { api, type ApiClient } from '@/api/http'
import i18n from '@/i18n'
import type {
  CorrectionPayload,
  CreateImportBatchPayload,
  DedupeScanResult,
  DuplicateCaseDetail,
  DuplicateCasePage,
  ImportBatchDetail,
  ImportBatchReplay,
  ImportBatchStatus,
  ImportBatchType,
  ImportBatchView,
  ImportFilePayload,
  ImportHistoryPage,
  ImportHistoryStats,
  ImportPreviewResult,
  ImportRowOutcome,
  ImportRowView,
  NormalizeRequest,
  NormalizeRunResult,
  NormalizedDataPage,
  NormalizedRecordDetail,
  RawDataPage,
  RawDataRow,
  RawImportResult,
  RawRecordDetail,
  ResolveDuplicatePayload,
  ReviewDecisionPayload
} from '@/types'

export interface DataCenterApi {
  listRawRecords(query?: Record<string, unknown>): Promise<RawDataPage>
  getRawRecordDetail(rawId: string): Promise<RawRecordDetail>
  /** candidate endpoint (API-SPEC §11) */
  listNormalized(query?: Record<string, unknown>): Promise<NormalizedDataPage>
  /** candidate endpoint (API-SPEC §11) */
  getNormalized(rawId: string): Promise<NormalizedRecordDetail>
  runNormalize(payload: NormalizeRequest): Promise<NormalizeRunResult>
  /** candidate endpoint (API-SPEC §11) */
  correctNormalized(rawId: string, payload: CorrectionPayload): Promise<NormalizedRecordDetail>
  /** candidate endpoint (API-SPEC §11) */
  reviewNormalized(rawId: string, payload: ReviewDecisionPayload): Promise<RawDataRow>
  /** candidate endpoint (API-SPEC §11) */
  listDuplicateCases(query?: Record<string, unknown>): Promise<DuplicateCasePage>
  /** candidate endpoint (API-SPEC §11) */
  getDuplicateCase(caseId: string): Promise<DuplicateCaseDetail>
  /** candidate endpoint (API-SPEC §11) */
  resolveDuplicateCase(caseId: string, payload: ResolveDuplicatePayload): Promise<DuplicateCaseDetail>
  scanDuplicates(): Promise<DedupeScanResult>
  /** candidate endpoint (API-SPEC §11) */
  listImportBatches(query?: Record<string, unknown>): Promise<ImportHistoryPage>
  /** candidate endpoint (API-SPEC §11) */
  getImportBatch(batchId: string): Promise<ImportBatchDetail>
  /** candidate endpoint (API-SPEC §11) — creates the batch an import run reports into */
  createImportBatch(payload: CreateImportBatchPayload): Promise<ImportBatchReplay>
  /** candidate endpoint (API-SPEC §11) — normalize → dedupe → link / create / review, per row */
  previewCompanyImport(payload: ImportFilePayload): Promise<ImportPreviewResult>
  /** candidate endpoint (API-SPEC §11) */
  importCompanies(payload: ImportFilePayload): Promise<ImportBatchReplay>
  /** Imports one raw record (same pipeline as a file row). */
  importRawRecord(rawId: string, importId?: string): Promise<RawImportResult>
}

/**
 * Wire shapes of the Java backend for the import-batch ledger (API-08.04).
 * `ImportBatchView`/`ImportBatchRowView` in the API return raw JSON, so the mapping lives here
 * instead of leaking the wire shape into the pages.
 */
interface ImportBatchWire {
  id: string | number
  type: ImportBatchType
  label: string | null
  total: number
  imported: number
  created: number
  linked: number
  review: number
  skipped: number
  failed: number
  status: ImportBatchStatus
  ruleVersion?: string | null
  fileName?: string | null
  entity?: string | null
  source?: string | null
  license?: string | null
  delimiter?: string | null
  createdAt: string | number
  finishedAt?: string | number | null
  replayed?: boolean
}

interface ImportBatchRowWire {
  rowNo: number
  rawId: number | string | null
  label: string | null
  outcome: ImportRowOutcome
  message: string | null
  companyId: number | string | null
  caseId: number | string | null
  values?: Record<string, unknown> | null
}

/** ISO timestamp (Java `OffsetDateTime`) or epoch millis → milliseconds. */
function toMillis(value: string | number | null | undefined): number {
  if (typeof value === 'number') return value
  if (typeof value === 'string') {
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? 0 : parsed
  }
  return 0
}

function typeLabel(type: ImportBatchType): string {
  const key = `datacenter.enum.importType.${type}`
  const label = i18n.global.t(key)
  return label === key ? type : label
}

/** Backend batch row → page view (raw shape has no derived counters). */
function toBatchView(wire: ImportBatchWire): ImportBatchView {
  const created = wire.created ?? 0
  const linked = wire.linked ?? 0
  const review = wire.review ?? 0
  const skipped = wire.skipped ?? 0
  const failed = wire.failed ?? 0
  const processed = created + linked + review + skipped + failed || wire.imported || 0
  return {
    id: String(wire.id),
    type: wire.type,
    typeLabel: typeLabel(wire.type),
    label: wire.label ?? '',
    fileName: wire.fileName ?? null,
    entity: wire.entity ?? 'Companies',
    total: wire.total ?? 0,
    processed,
    success: created,
    duplicates: linked + review,
    linked,
    review,
    skipped,
    failed,
    status: wire.status ?? 'PROCESSING',
    createdAt: toMillis(wire.createdAt),
    finishedAt: wire.finishedAt == null ? null : toMillis(wire.finishedAt),
    source: wire.source ?? null,
    license: wire.license ?? null,
    delimiter: wire.delimiter ?? null,
    encoding: null,
    fileError: null,
    by: ''
  }
}

function toRowView(wire: ImportBatchRowWire): ImportRowView {
  const values: Record<string, string> = {}
  for (const [key, value] of Object.entries(wire.values ?? {})) {
    values[key] = value == null ? '' : String(value)
  }
  return {
    row: wire.rowNo,
    rawId: wire.rawId == null ? '' : String(wire.rawId),
    label: wire.label ?? '',
    outcome: wire.outcome,
    message: wire.message ?? '',
    companyId: wire.companyId == null ? null : String(wire.companyId),
    caseId: wire.caseId == null ? null : String(wire.caseId),
    caseStatus: null,
    caseDecision: null,
    values
  }
}

function isBatchPage(value: unknown): value is ImportHistoryPage {
  return !!value && !Array.isArray(value) && Array.isArray((value as ImportHistoryPage).records)
}

export function createDataCenterApi(client: ApiClient): DataCenterApi {
  return {
    listRawRecords: (query = {}) => client.get<RawDataPage>('/raw-data', query),
    getRawRecordDetail: (rawId) => client.get<RawRecordDetail>(`/raw-data/${rawId}`),
    listNormalized: (query = {}) => client.get<NormalizedDataPage>('/normalized-data', query),
    getNormalized: (rawId) => client.get<NormalizedRecordDetail>(`/normalized-data/${rawId}`),
    runNormalize: (payload) => client.post<NormalizeRunResult>('/data/normalize', payload),
    correctNormalized: (rawId, payload) => client.put<NormalizedRecordDetail>(`/normalized-data/${rawId}`, payload),
    reviewNormalized: (rawId, payload) =>
      client.post<RawDataRow>(`/normalized-data/${rawId}/review`, payload),
    listDuplicateCases: (query = {}) => client.get<DuplicateCasePage>('/duplicate-reviews', query),
    getDuplicateCase: (caseId) => client.get<DuplicateCaseDetail>(`/duplicate-reviews/${caseId}`),
    resolveDuplicateCase: (caseId, payload) =>
      client.post<DuplicateCaseDetail>(`/duplicate-reviews/${caseId}/resolve`, payload),
    scanDuplicates: () => client.post<DedupeScanResult>('/companies/deduplicate'),
    // 真实后端 `GET /imports` 返回裸数组（无 total/stats），这里补齐分页信封；
    // 统计口径是「当前页聚合」——后端列表没有全量聚合端点（API-08.04 只做最小对齐）。
    listImportBatches: async (query = {}) => {
      const res = await client.get<ImportHistoryPage | ImportBatchWire[]>('/imports', query)
      if (isBatchPage(res)) return res
      const records = res.map(toBatchView)
      const stats: ImportHistoryStats = {
        batches: records.length,
        rows: records.reduce((sum, row) => sum + row.total, 0),
        created: records.reduce((sum, row) => sum + row.success, 0),
        duplicates: records.reduce((sum, row) => sum + row.duplicates, 0),
        failed: records.reduce((sum, row) => sum + row.failed, 0)
      }
      return {
        records,
        total: records.length,
        page: Number(query.page ?? 1),
        size: Number(query.size ?? 20),
        stats
      }
    },
    // 真实后端的批次详情不含逐行明细，明细在 `GET /imports/{batchId}/rows`。
    getImportBatch: async (batchId) => {
      const res = await client.get<ImportBatchDetail | ImportBatchWire>(`/imports/${batchId}`)
      if ('rows' in res) return res
      const rows = await client
        .get<ImportBatchRowWire[]>(`/imports/${batchId}/rows`)
        .catch(() => [] as ImportBatchRowWire[])
      return { ...toBatchView(res), rows: rows.map(toRowView) }
    },
    createImportBatch: async (payload) => {
      const res = await client.post<ImportBatchReplay | ImportBatchWire>('/imports', payload)
      return 'success' in res ? res : { ...toBatchView(res), replayed: false }
    },
    previewCompanyImport: (payload) => client.post<ImportPreviewResult>('/companies/import-preview', payload),
    importCompanies: async (payload) => {
      const res = await client.post<ImportBatchReplay | ImportBatchWire>('/companies/batch-import', payload)
      return 'success' in res ? res : { ...toBatchView(res), replayed: res.replayed ?? false }
    },
    // 后端只接受 query `batchId`（body 里的 importId 会被忽略，批次计数丢失）。
    importRawRecord: (rawId, importId) =>
      client.post<RawImportResult>(
        `/raw-data/${rawId}/import${importId ? `?batchId=${encodeURIComponent(importId)}` : ''}`
      )
  }
}

export const dataCenterApi: DataCenterApi = createDataCenterApi(api)

/** Import batch view reused where only the summary is needed. */
export type { ImportBatchView }
