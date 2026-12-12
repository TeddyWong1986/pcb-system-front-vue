/**
 * Companies API (T03 list / T05 contacts / T10 detail, create, update, archive, tabs).
 *
 * Paths follow ui/docs/UI-PAGE-MAP.md (companies / companyDetail). Candidate endpoints are marked
 * `// candidate endpoint (API-SPEC §11)`.
 */
import { api, type ApiClient } from '@/api/http'
import type {
  CompanyAnalysis,
  CompanyArchiveResult,
  CompanyCreatePayload,
  CompanyDetail,
  CompanyEmailHistory,
  CompanyFollowupList,
  CompanyListPage,
  CompanySources,
  CompanyTimeline,
  CompanyTradePage,
  CompanyUpdatePayload,
  CompanyUpdateResult,
  ContactPage,
  PageResult
} from '@/types'

/** Minimal contact row kept for older callers (T05 ContactSelector). */
export interface CompanyContactItem {
  id: string
  fullName: string
  /** null = no email on record (never guessed). */
  email: string | null
  jobTitle?: string | null
}

export interface CompaniesApi {
  list(query?: Record<string, unknown>, options?: { signal?: AbortSignal }): Promise<CompanyListPage>
  get(companyId: number | string, options?: { signal?: AbortSignal }): Promise<CompanyDetail>
  create(payload: CompanyCreatePayload): Promise<CompanyDetail>
  update(companyId: number | string, payload: CompanyUpdatePayload): Promise<CompanyUpdateResult>
  /** Soft delete: history, emails, sources and trade records are kept. */
  archive(companyId: number, reason?: string): Promise<CompanyArchiveResult>
  restore(companyId: number): Promise<CompanyDetail>
  listContacts(companyId: number | string, query?: Record<string, unknown>, options?: { signal?: AbortSignal }): Promise<ContactPage>
  listTradeRecords(companyId: number, query?: Record<string, unknown>, options?: { signal?: AbortSignal }): Promise<CompanyTradePage>
  listEmails(companyId: number, options?: { signal?: AbortSignal }): Promise<CompanyEmailHistory>
  listSources(companyId: number, options?: { signal?: AbortSignal }): Promise<CompanySources>
  listTimeline(companyId: number, category?: string, options?: { signal?: AbortSignal }): Promise<CompanyTimeline>
  /** Read-only follow-up tasks of the company (actions belong to T14). */
  listFollowups(companyId: number, options?: { signal?: AbortSignal }): Promise<CompanyFollowupList>
  /** candidate endpoint (API-SPEC §11) */
  listAnalyses(companyId: number, options?: { signal?: AbortSignal }): Promise<PageResult<CompanyAnalysis>>
}

export function createCompaniesApi(client: ApiClient): CompaniesApi {
  return {
    list: (query = {}, options = {}) => client.get<CompanyListPage>('/companies', query, { signal: options.signal }),
    get: (companyId: number | string, options = {}) => client.get<CompanyDetail>(`/companies/${companyId}`, undefined, { signal: options.signal }),
    create: (payload) => client.post<CompanyDetail>('/companies', payload),
    update: (companyId, payload) => client.put<CompanyUpdateResult>(`/companies/${companyId}`, payload),
    archive: (companyId, reason) => client.delete<CompanyArchiveResult>(`/companies/${companyId}`, { reason }),
    restore: (companyId) => client.post<CompanyDetail>(`/companies/${companyId}/restore`),
    listContacts: (companyId, query = {}, options = {}) =>
      client.get<ContactPage>(`/companies/${companyId}/contacts`, { page: 1, size: 100, ...query }, { signal: options.signal }),
    listTradeRecords: (companyId, query = {}, options = {}) =>
      client.get<CompanyTradePage>(`/companies/${companyId}/trade-records`, { page: 1, size: 100, ...query }, { signal: options.signal }),
    listEmails: (companyId, options = {}) =>
      client.get<CompanyEmailHistory>(`/companies/${companyId}/emails`, undefined, { signal: options.signal }),
    listSources: (companyId, options = {}) =>
      client.get<CompanySources>(`/companies/${companyId}/sources`, undefined, { signal: options.signal }),
    listTimeline: (companyId, category, options = {}) =>
      client.get<CompanyTimeline>(`/companies/${companyId}/timeline`, category ? { category } : undefined, { signal: options.signal }),
    listFollowups: (companyId, options = {}) =>
      client.get<CompanyFollowupList>('/followups', { companyId, view: 'all' }, { signal: options.signal }),
    listAnalyses: (companyId, options = {}) =>
      client.get<PageResult<CompanyAnalysis>>(`/ai/companies/${companyId}/history`, undefined, { signal: options.signal })
  }
}

export const companiesApi: CompaniesApi = createCompaniesApi(api)
