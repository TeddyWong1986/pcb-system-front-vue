/**
 * Contacts API (T10: create / update / archive from the company detail tabs; T11 adds the list page
 * and the CSV import). Contact emails are never guessed and BOUNCED / UNSUBSCRIBED can only come
 * from real email events (EMAIL-FLOW §10).
 */
import { api, type ApiClient } from '@/api/http'
import type { ContactPayload, ContactRow } from '@/types'

export interface ContactWriteResult extends ContactRow {
  changes?: { field: string; before: unknown; after: unknown }[]
  warnings?: string[]
}

export interface ContactsApi {
  create(payload: ContactPayload): Promise<ContactWriteResult>
  update(contactId: string, payload: ContactPayload): Promise<ContactWriteResult>
  /** Soft delete: email history is kept. */
  archive(contactId: string): Promise<{ id: string }>
  restore(contactId: string): Promise<ContactRow>
}

export function createContactsApi(client: ApiClient): ContactsApi {
  return {
    create: (payload) => client.post<ContactWriteResult>('/contacts', payload),
    update: (contactId, payload) => client.put<ContactWriteResult>(`/contacts/${contactId}`, payload),
    archive: (contactId) => client.delete<{ id: string }>(`/contacts/${contactId}`),
    restore: (contactId) => client.post<ContactRow>(`/contacts/${contactId}/restore`)
  }
}

export const contactsApi: ContactsApi = createContactsApi(api)
