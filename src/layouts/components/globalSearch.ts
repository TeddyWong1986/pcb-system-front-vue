/**
 * Pure helpers of the global search (prototype app.js `bindGlobalSearch`), kept apart from the
 * component so they can be unit-tested.
 */
import { menuPages } from '@/router/menu'

export const SEARCH_DEBOUNCE_MS = 250
export const MAX_PAGE_RESULTS = 6
export const MAX_COMPANY_RESULTS = 5

export interface SearchResult {
  /** Stable id for aria-activedescendant. */
  id: string
  kind: 'page' | 'company'
  label: string
  sub: string
  to: string
}

/** Pages whose translated title or path contains the term (case-insensitive), at most 6. */
export function searchPages(term: string, translate: (key: string) => string): SearchResult[] {
  const q = term.trim().toLowerCase()
  if (!q) return []
  return menuPages()
    .filter((p) => translate(p.titleKey).toLowerCase().includes(q) || p.path.includes(q))
    .slice(0, MAX_PAGE_RESULTS)
    .map((p): SearchResult => ({ id: `gs-page-${p.key}`, kind: 'page', label: translate(p.titleKey), sub: p.path, to: p.path }))
}

/** True for Ctrl+K / ⌘+K. */
export function isSearchShortcut(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey'>): boolean {
  return (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k'
}

/** Move the highlighted index within [0, length - 1]. */
export function moveHighlight(current: number, delta: number, length: number): number {
  if (length <= 0) return 0
  return Math.min(length - 1, Math.max(0, current + delta))
}
