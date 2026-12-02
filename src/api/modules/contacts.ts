/**
 * Contacts API (T10: create / update / archive from the company detail tabs; T11 adds the list page
 * and the CSV import). Contact emails are never guessed and BOUNCED / UNSUBSCRIBED can only come
 * from real email events (EMAIL-FLOW §10).
 */
import { api, type ApiClient } from '@/api/http'
import type {
  ContactImportPayload,
  ContactImportPreview,
  ContactImportResult,
  ContactListPage,
  ContactPayload,
  ContactRow
} from '@/types'

export interface ContactWriteResult extends ContactRow {
  changes?: { field: string; before: unknown; after: unknown }[]
  warnings?: string[]
}

export interface ContactsApi {
  list(query?: Record<string, unknown>, options?: { signal?: AbortSignal }): Promise<ContactListPage>
  get(contactId: string, options?: { signal?: AbortSignal }): Promise<ContactRow>
  create(payload: ContactPayload): Promise<ContactWriteResult>
  update(contactId: string, payload: ContactPayload): Promise<ContactWriteResult>
  /** Soft delete: email history is kept. */
  archive(contactId: string): Promise<{ id: string }>
  restore(contactId: string): Promise<ContactRow>
  importPreview(payload: ContactImportPayload): Promise<ContactImportPreview>
  batchImport(payload: ContactImportPayload): Promise<ContactImportResult>
}

export function createContactsApi(client: ApiClient): ContactsApi {
  return {
    list: (query = {}, options = {}) => client.get<ContactListPage>('/contacts', query, { signal: options.signal }),
    get: (contactId, options = {}) => client.get<ContactRow>(`/contacts/${contactId}`, undefined, { signal: options.signal }),
    create: (payload) => client.post<ContactWriteResult>('/contacts', payload),
    update: (contactId, payload) => client.put<ContactWriteResult>(`/contacts/${contactId}`, payload),
    archive: (contactId) => client.delete<{ id: string }>(`/contacts/${contactId}`),
    restore: (contactId) => client.post<ContactRow>(`/contacts/${contactId}/restore`),
    importPreview: (payload) => client.post<ContactImportPreview>('/contacts/import-preview', payload),
    batchImport: (payload) =>
      client.post<ContactImportResult>('/contacts/batch-import', payload, { idempotencyKey: payload.idempotencyKey })
  }
}

export const contactsApi: ContactsApi = createContactsApi(api)
