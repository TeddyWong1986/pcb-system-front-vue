/**
 * Companies API. T03: list / keyword search (global search, CompanySelector). T05: contacts of a
 * company (ContactSelector). T10 adds detail, create, update, archive, import / export.
 */
import { api, type ApiClient } from '@/api/http'
import type { CompanyListItem, CompanyListQuery, PageResult } from '@/types'

/** Minimal contact row of GET /companies/{id}/contacts (T10 / T11 align the full Contact VO). */
export interface CompanyContactItem {
  id: number
  fullName: string
  /** null = no email on record (never guessed). */
  email: string | null
  jobTitle?: string | null
}

export interface CompaniesApi {
  list(query?: CompanyListQuery, options?: { signal?: AbortSignal }): Promise<PageResult<CompanyListItem>>
  listContacts(companyId: number, options?: { signal?: AbortSignal }): Promise<PageResult<CompanyContactItem>>
}

export function createCompaniesApi(client: ApiClient): CompaniesApi {
  return {
    list: (query = {}, options = {}) =>
      client.get<PageResult<CompanyListItem>>('/companies', query, { signal: options.signal }),
    // API-SPEC §3 original endpoint; the mock handler arrives with the contact records in T10.
    listContacts: (companyId, options = {}) =>
      client.get<PageResult<CompanyContactItem>>(`/companies/${companyId}/contacts`, { page: 1, size: 100 }, { signal: options.signal })
  }
}

export const companiesApi: CompaniesApi = createCompaniesApi(api)
