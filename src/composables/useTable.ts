/**
 * Server-side paginated table state (VUE-IMPLEMENTATION-TASKS T05; prototype components.js
 * `UI.dataTable`). Used with components/common/DataTable.vue.
 *
 * - `query(params)`: new filters → page 1, selection cleared.
 * - `toggleSort(key)`: asc → desc → none, back to page 1. Sort is sent as "key,asc" / "key,desc".
 * - `reload({ silent: true })`: refresh without the skeleton (polling). If a silent refresh fails
 *   the last rows stay on screen but `stale` is set, so the table says the data is not current.
 * - A page that became empty (after delete / archive / import) falls back to the last page.
 * - Out-of-order responses are ignored (only the latest request wins).
 * - A failed (non-silent) load clears the rows: no stale or sample numbers in place of real data.
 */
import { shallowReactive } from 'vue'
import { toApiError, type ApiError } from '@/api/errors'
import type { PageResult } from '@/types'

export type RowKey = string | number

export interface TableQuery {
  page: number
  size: number
  sort?: string
  [key: string]: unknown
}

export type TableFetcher<T> = (query: TableQuery) => Promise<PageResult<T>>

export interface UseTableOptions {
  size?: number
  sort?: string | null
  params?: Record<string, unknown>
  /** Load right away (default true). */
  immediate?: boolean
}

export interface LoadOptions {
  silent?: boolean
}

export interface UseTable<T> {
  rows: T[]
  total: number
  page: number
  size: number
  sort: string | null
  params: Record<string, unknown>
  /** Non-silent load in progress (DataTable shows the skeleton). */
  loading: boolean
  /** Silent refresh in progress. */
  refreshing: boolean
  /** At least one load succeeded. */
  loaded: boolean
  error: ApiError | null
  /** Error of the last silent refresh; rows are from the last successful load. */
  stale: ApiError | null
  selected: RowKey[]
  load(options?: LoadOptions): Promise<void>
  reload(options?: LoadOptions): Promise<void>
  query(params: Record<string, unknown>): Promise<void>
  setPage(page: number): Promise<void>
  setSize(size: number): Promise<void>
  toggleSort(key: string): Promise<void>
  sortOf(key: string): 'asc' | 'desc' | null
  isSelected(key: RowKey): boolean
  toggleRow(key: RowKey): void
  setPageSelection(keys: RowKey[], selected: boolean): void
  clearSelection(): void
}

export function nextSort(current: string | null, key: string): string | null {
  if (current === `${key},asc`) return `${key},desc`
  if (current === `${key},desc`) return null
  return `${key},asc`
}

export function useTable<T>(fetcher: TableFetcher<T>, options: UseTableOptions = {}): UseTable<T> {
  let seq = 0

  async function load(opts: LoadOptions = {}): Promise<void> {
    const silent = opts.silent === true && table.rows.length > 0
    const id = ++seq
    if (silent) table.refreshing = true
    else table.loading = true
    try {
      const query: TableQuery = { ...table.params, page: table.page, size: table.size }
      if (table.sort) query.sort = table.sort
      const res = await fetcher(query)
      if (id !== seq) return
      table.rows = res.records
      table.total = res.total
      table.error = null
      table.stale = null
      table.loaded = true
      if (res.records.length === 0 && res.total > 0 && table.page > 1) {
        table.page = Math.max(1, Math.ceil(res.total / table.size))
        await load(opts)
      }
    } catch (e: unknown) {
      if (id !== seq) return
      const err = toApiError(e)
      if (silent) {
        table.stale = err
      } else {
        table.error = err
        table.rows = []
        table.total = 0
      }
    } finally {
      if (id === seq) {
        table.loading = false
        table.refreshing = false
      }
    }
  }

  const table: UseTable<T> = shallowReactive<UseTable<T>>({
    rows: [],
    total: 0,
    page: 1,
    size: options.size ?? 10,
    sort: options.sort ?? null,
    params: { ...(options.params ?? {}) },
    loading: false,
    refreshing: false,
    loaded: false,
    error: null,
    stale: null,
    selected: [],
    load,
    reload: (opts) => load(opts),
    query(params) {
      table.params = { ...params }
      table.page = 1
      table.selected = []
      return load()
    },
    setPage(page) {
      table.page = Math.max(1, Math.trunc(page))
      return load()
    },
    setSize(size) {
      table.size = size
      table.page = 1
      return load()
    },
    toggleSort(key) {
      table.sort = nextSort(table.sort, key)
      table.page = 1
      return load()
    },
    sortOf(key) {
      if (table.sort === `${key},asc`) return 'asc'
      if (table.sort === `${key},desc`) return 'desc'
      return null
    },
    isSelected: (key) => table.selected.includes(key),
    toggleRow(key) {
      table.selected = table.selected.includes(key) ? table.selected.filter((k) => k !== key) : [...table.selected, key]
    },
    setPageSelection(keys, selected) {
      const rest = table.selected.filter((k) => !keys.includes(k))
      table.selected = selected ? [...rest, ...keys] : rest
    },
    clearSelection() {
      table.selected = []
    }
  })

  if (options.immediate !== false) void load()
  return table
}
