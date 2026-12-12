/**
 * Lead Generation API (T08; UI-PAGE-MAP Lead Generation pages, API-SPEC §4 + §11 candidates).
 * Paths follow prototype mock-leadgen.js; candidate endpoints are commented per §1.5.
 */
import { api, type ApiClient } from '@/api/http'
import type {
  CrawlLogsResponse,
  CrawlTaskView,
  CrawlTasksPage,
  DataSourceView,
  ImportBatch,
  ImportBatchPayload,
  PageResult,
  RawImportResult,
  RawRecordView,
  SearchCriteria,
  SearchResultRecord,
  SearchWithTasks,
  SourceConfigPayload,
  SourceEnabledPayload
} from '@/types'

export interface LeadgenApi {
  listSources(): Promise<DataSourceView[]>
  /** candidate endpoint (API-SPEC §11) */
  saveSourceConfig(sourceId: string, payload: SourceConfigPayload): Promise<DataSourceView>
  /** candidate endpoint (API-SPEC §11) */
  testSource(sourceId: string): Promise<DataSourceView>
  setSourceEnabled(sourceId: string, payload: SourceEnabledPayload): Promise<DataSourceView>
  createSearch(criteria: SearchCriteria): Promise<SearchWithTasks>
  /** candidate endpoint (API-SPEC §11) */
  listSearchHistory(query?: Record<string, unknown>): Promise<PageResult<SearchWithTasks['search']>>
  getSearch(id: string): Promise<SearchWithTasks>
  /** candidate endpoint (API-SPEC §11) — spec only defines GET /crawl-tasks/{id}/results (TBD-03/07) */
  listSearchResults(id: string, query?: Record<string, unknown>): Promise<PageResult<SearchResultRecord>>
  listCrawlTasks(query?: Record<string, unknown>): Promise<CrawlTasksPage>
  getCrawlTask(id: string): Promise<CrawlTaskView>
  retryCrawlTask(id: string): Promise<CrawlTaskView>
  cancelCrawlTask(id: string): Promise<CrawlTaskView>
  getCrawlTaskLogs(id: string, query?: Record<string, unknown>): Promise<CrawlLogsResponse>
  getRawRecord(id: string): Promise<RawRecordView>
  /** candidate endpoint (API-SPEC §11) — one auditable import batch; T09 extends Import History */
  createImportBatch(payload: ImportBatchPayload): Promise<ImportBatch>
  importRawRecord(rawId: string, batchId?: string): Promise<RawImportResult>
}

export function createLeadgenApi(client: ApiClient): LeadgenApi {
  return {
    listSources: () => client.get<DataSourceView[]>('/sources'),
    saveSourceConfig: (sourceId, payload) =>
      client.put<DataSourceView>(`/sources/${sourceId}/config`, payload),
    testSource: (sourceId) => client.post<DataSourceView>(`/sources/${sourceId}/test`),
    setSourceEnabled: (sourceId, payload) => client.put<DataSourceView>(`/sources/${sourceId}/enabled`, payload),
    createSearch: (criteria) => client.post<SearchWithTasks>('/search', criteria),
    listSearchHistory: (query = {}) => client.get<PageResult<SearchWithTasks['search']>>('/search-history', query),
    getSearch: (id) => client.get<SearchWithTasks>(`/searches/${id}`),
    listSearchResults: (id, query = {}) =>
      client.get<PageResult<SearchResultRecord>>(`/searches/${id}/results`, query),
    listCrawlTasks: (query = {}) => client.get<CrawlTasksPage>('/crawl-tasks', query),
    getCrawlTask: (id) => client.get<CrawlTaskView>(`/crawl-tasks/${id}`),
    retryCrawlTask: (id) => client.post<CrawlTaskView>(`/crawl-tasks/${id}/retry`),
    cancelCrawlTask: (id) => client.post<CrawlTaskView>(`/crawl-tasks/${id}/cancel`),
    getCrawlTaskLogs: (id, query = {}) => client.get<CrawlLogsResponse>(`/crawl-tasks/${id}/logs`, query),
    getRawRecord: (id) => client.get<RawRecordView>(`/raw-data/${id}`),
    createImportBatch: (payload) => client.post<ImportBatch>('/imports', payload),
    importRawRecord: (rawId, batchId) =>
      client.post<RawImportResult>(`/raw-data/${rawId}/import${batchId ? `?batchId=${encodeURIComponent(batchId)}` : ''}`)
  }
}

export const leadgenApi: LeadgenApi = createLeadgenApi(api)
