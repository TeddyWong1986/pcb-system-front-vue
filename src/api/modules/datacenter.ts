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
import type {
  CorrectionPayload,
  CreateImportBatchPayload,
  DedupeScanResult,
  DuplicateCaseDetail,
  DuplicateCasePage,
  ImportBatchDetail,
  ImportBatchReplay,
  ImportBatchView,
  ImportFilePayload,
  ImportHistoryPage,
  ImportPreviewResult,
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
    listImportBatches: (query = {}) => client.get<ImportHistoryPage>('/imports', query),
    getImportBatch: (batchId) => client.get<ImportBatchDetail>(`/imports/${batchId}`),
    createImportBatch: (payload) => client.post<ImportBatchReplay>('/imports', payload),
    previewCompanyImport: (payload) => client.post<ImportPreviewResult>('/companies/import-preview', payload),
    importCompanies: (payload) =>
      client.post<ImportBatchReplay>('/companies/batch-import', payload),
    importRawRecord: (rawId, importId) =>
      client.post<RawImportResult>(`/raw-data/${rawId}/import`, importId ? { importId } : undefined)
  }
}

export const dataCenterApi: DataCenterApi = createDataCenterApi(api)

/** Import batch view reused where only the summary is needed. */
export type { ImportBatchView }
