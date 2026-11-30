import { describe, it, expect } from 'vitest'
import { MAX_PAGE_RESULTS, SEARCH_DEBOUNCE_MS, isSearchShortcut, moveHighlight, searchPages } from '@/layouts/components/globalSearch'
import i18n from '@/i18n'

const tr = (key: string): string => i18n.global.t(key)

describe('layouts/globalSearch helpers (T03)', () => {
  it('debounces company search by 250 ms', () => {
    expect(SEARCH_DEBOUNCE_MS).toBe(250)
  })

  it('matches pages by translated title or path, case-insensitive, max 6', () => {
    expect(searchPages('', tr)).toEqual([])
    expect(searchPages('   ', tr)).toEqual([])
    const inbox = searchPages('INBOX', tr)
    expect(inbox).toHaveLength(1)
    expect(inbox[0]).toMatchObject({ kind: 'page', label: 'Inbox', to: '/email/inbox', id: 'gs-page-inbox' })
    expect(searchPages('/crm/', tr).map((r) => r.to)).toEqual([
      '/crm/companies', '/crm/contacts', '/crm/pipeline', '/crm/trade-records', '/crm/timeline'
    ])
    expect(searchPages('e', tr).length).toBeLessThanOrEqual(MAX_PAGE_RESULTS)
  })

  it('recognises Ctrl+K and ⌘+K only', () => {
    expect(isSearchShortcut({ key: 'k', ctrlKey: true, metaKey: false })).toBe(true)
    expect(isSearchShortcut({ key: 'K', ctrlKey: false, metaKey: true })).toBe(true)
    expect(isSearchShortcut({ key: 'k', ctrlKey: false, metaKey: false })).toBe(false)
    expect(isSearchShortcut({ key: 'j', ctrlKey: true, metaKey: false })).toBe(false)
  })

  it('keeps the highlighted row inside the result list', () => {
    expect(moveHighlight(0, -1, 5)).toBe(0)
    expect(moveHighlight(4, 1, 5)).toBe(4)
    expect(moveHighlight(1, 1, 5)).toBe(2)
    expect(moveHighlight(3, 1, 0)).toBe(0)
  })
})
