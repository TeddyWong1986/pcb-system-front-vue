/**
 * Trade records API (T11; ui/docs/UI-PAGE-MAP.md tradeRecords).
 *
 * Business rules: a record is evidence only when it is linked with a reason — never by importer
 * name alone; unlink also records a reason; unknown quantity / value stays unknown and currencies
 * are never added together.
 */
import { api, type ApiClient } from '@/api/http'
import type {
  TradeImportPayload,
  TradeImportPreview,
  TradeImportResult,
  TradeLinkPayload,
  TradeRecordDetail,
  TradeRecordListPage,
  TradeRecordRow
} from '@/types'

export interface TradeApi {
  list(query?: Record<string, unknown>, options?: { signal?: AbortSignal }): Promise<TradeRecordListPage>
  get(recordId: string, options?: { signal?: AbortSignal }): Promise<TradeRecordDetail>
  /** Link (companyId) or unlink (companyId null). Evidence / reason is required. */
  link(recordId: string, payload: TradeLinkPayload): Promise<TradeRecordRow>
  importPreview(payload: TradeImportPayload): Promise<TradeImportPreview>
  importRecords(payload: TradeImportPayload): Promise<TradeImportResult>
}

export function createTradeApi(client: ApiClient): TradeApi {
  return {
    list: (query = {}, options = {}) => client.get<TradeRecordListPage>('/customs/records', query, { signal: options.signal }),
    get: (recordId, options = {}) => client.get<TradeRecordDetail>(`/customs/records/${recordId}`, undefined, { signal: options.signal }),
    link: (recordId, payload) => client.post<TradeRecordRow>(`/customs/records/${recordId}/link`, payload),
    importPreview: (payload) => client.post<TradeImportPreview>('/customs/import-preview', payload),
    importRecords: (payload) =>
      client.post<TradeImportResult>('/customs/import', payload, { idempotencyKey: payload.idempotencyKey })
  }
}

export const tradeApi: TradeApi = createTradeApi(api)
