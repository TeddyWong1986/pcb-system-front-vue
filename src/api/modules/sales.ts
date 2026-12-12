/**
 * Sales API (T16; prototype mock-sales.js routes — Opportunities / RFQ / Quotation).
 * Paths follow the prototype; they are candidate endpoints not present in API-SPEC §11 (TBD-01).
 */
import { api, type ApiClient } from '@/api/http'
import type {
  Opportunity,
  OpportunityDetail,
  OpportunitiesPage,
  Quotation,
  QuotationActionResult,
  QuotationDetail,
  QuotationsPage,
  Rfq,
  RfqDetail,
  RfqsPage,
  RfqPrefill
} from '@/types'

export interface SalesApi {
  listOpportunities(query?: Record<string, unknown>): Promise<OpportunitiesPage>
  getOpportunity(id: string): Promise<OpportunityDetail>
  createOpportunity(payload: Record<string, unknown>): Promise<Opportunity>
  updateOpportunity(id: string, payload: Record<string, unknown>): Promise<Opportunity & { changed: string[] }>

  listRfqs(query?: Record<string, unknown>): Promise<RfqsPage>
  getRfq(id: string): Promise<RfqDetail>
  /** candidate endpoint (API-SPEC §11) — rule-based prefill from an inbound email */
  prefillRfq(fromEmail: number | string): Promise<RfqPrefill>
  createRfq(payload: Record<string, unknown>): Promise<Rfq>
  updateRfq(id: string, payload: Record<string, unknown>): Promise<Rfq & { changed: string[] }>

  listQuotations(query?: Record<string, unknown>): Promise<QuotationsPage>
  getQuotation(id: string): Promise<QuotationDetail>
  createQuotation(payload: Record<string, unknown>): Promise<Quotation>
  updateQuotation(id: string, payload: Record<string, unknown>): Promise<Quotation>
  changeQuotationStatus(id: string, payload: { status: string; note?: string; jobId?: string | number | null }): Promise<QuotationActionResult>
}

export function createSalesApi(client: ApiClient): SalesApi {
  return {
    listOpportunities: (query = {}) => client.get<OpportunitiesPage>('/opportunities', query),
    getOpportunity: (id) => client.get<OpportunityDetail>(`/opportunities/${id}`),
    createOpportunity: (payload) => client.post<Opportunity>('/opportunities', payload),
    updateOpportunity: (id, payload) => client.put<Opportunity & { changed: string[] }>(`/opportunities/${id}`, payload),

    listRfqs: (query = {}) => client.get<RfqsPage>('/rfqs', query),
    getRfq: (id) => client.get<RfqDetail>(`/rfqs/${id}`),
    prefillRfq: (fromEmail) => client.get<RfqPrefill>('/rfqs/prefill', { fromEmail }),
    createRfq: (payload) => client.post<Rfq>('/rfqs', payload),
    updateRfq: (id, payload) => client.put<Rfq & { changed: string[] }>(`/rfqs/${id}`, payload),

    listQuotations: (query = {}) => client.get<QuotationsPage>('/quotations', query),
    getQuotation: (id) => client.get<QuotationDetail>(`/quotations/${id}`),
    createQuotation: (payload) => client.post<Quotation>('/quotations', payload),
    updateQuotation: (id, payload) => client.put<Quotation>(`/quotations/${id}`, payload),
    changeQuotationStatus: (id, payload) => client.post<QuotationActionResult>(`/quotations/${id}/status`, payload)
  }
}

export const salesApi: SalesApi = createSalesApi(api)
