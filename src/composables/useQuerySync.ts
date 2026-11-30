/**
 * Two-way sync between page filters and the URL query (VUE-IMPLEMENTATION-TASKS T04; prototype
 * app.js `parse` / `setQuery`): refresh, deep links and browser back / forward restore the state.
 *
 * - The type of each key comes from its default: string, number, boolean or string[].
 * - Values equal to their default (and empty values) are left out of the URL.
 * - Query keys the page does not own are preserved.
 * - Writes use `router.replace` by default (filters do not flood the history); pass
 *   `history: 'push'` for state that should be a history entry (e.g. tabs).
 * - Under <keep-alive> a cached page only reacts to URL changes of its own path.
 * - State is shallow: assign a new array instead of mutating one (`state.ids = [...]`).
 */
import { shallowReactive, watch } from 'vue'
import { useRoute, useRouter, type LocationQuery, type LocationQueryRaw, type LocationQueryValue } from 'vue-router'

export type QueryValue = string | number | boolean | string[]
export type QueryShape = Record<string, QueryValue>

type RawValue = LocationQueryValue | LocationQueryValue[] | undefined

function firstString(raw: RawValue): string | undefined {
  const v = Array.isArray(raw) ? raw[0] : raw
  return typeof v === 'string' ? v : undefined
}

/** Parse one raw query value using the default's type; invalid → default. */
export function parseQueryValue<V extends QueryValue>(raw: RawValue, fallback: V): V {
  if (raw === undefined || raw === null) return fallback
  if (Array.isArray(fallback)) {
    const list = (Array.isArray(raw) ? raw : [raw]).filter((x): x is string => typeof x === 'string' && x !== '')
    return list as V
  }
  const s = firstString(raw)
  if (s === undefined) return fallback
  if (typeof fallback === 'number') {
    const n = Number(s)
    return (s.trim() !== '' && Number.isFinite(n) ? n : fallback) as V
  }
  if (typeof fallback === 'boolean') {
    if (s === 'true' || s === '1') return true as V
    if (s === 'false' || s === '0') return false as V
    return fallback
  }
  return s as V
}

/** Read the whole shape from a route query. */
export function readQuery<T extends QueryShape>(query: LocationQuery, defaults: T): T {
  const out: QueryShape = {}
  for (const key of Object.keys(defaults)) out[key] = parseQueryValue(query[key], defaults[key])
  return out as T
}

function sameValue(a: QueryValue, b: QueryValue): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i])
  }
  return a === b
}

/** Merge the state into a query: owned keys equal to their default / empty are removed. */
export function writeQuery<T extends QueryShape>(state: T, defaults: T, base: LocationQuery = {}): LocationQueryRaw {
  const out: LocationQueryRaw = { ...base }
  for (const key of Object.keys(defaults)) {
    const value = state[key]
    const empty = value === '' || (Array.isArray(value) && value.length === 0)
    if (empty || sameValue(value, defaults[key])) delete out[key]
    else out[key] = Array.isArray(value) ? [...value] : String(value)
  }
  return out
}

/** Stable string form of the owned part of a query (used to detect real changes). */
export function queryKey(query: LocationQueryRaw | LocationQuery, keys: string[]): string {
  return JSON.stringify(
    keys.map((k) => {
      const v = query[k]
      return Array.isArray(v) ? v.map(String) : v === undefined || v === null ? null : String(v)
    })
  )
}

export interface QuerySyncOptions {
  history?: 'replace' | 'push'
}

export interface QuerySync<T extends QueryShape> {
  /** Reactive state; changing it updates the URL. */
  state: T
  /** Back to the defaults (and remove the keys from the URL). */
  reset(): void
}

export function useQuerySync<T extends QueryShape>(defaults: T, options: QuerySyncOptions = {}): QuerySync<T> {
  const route = useRoute()
  const router = useRouter()
  const ownPath = route.path
  const keys = Object.keys(defaults)
  const state: T = shallowReactive<T>({ ...readQuery(route.query, defaults) })

  function apply(values: T): void {
    for (const key of keys) {
      if (!sameValue(state[key], values[key])) (state as QueryShape)[key] = values[key]
    }
  }

  // URL → state (refresh is covered by the initial read; this handles back / forward and links).
  watch(
    () => route.query,
    (query) => {
      if (route.path !== ownPath) return
      apply(readQuery(query, defaults))
    }
  )

  // state → URL
  watch(
    () => keys.map((k) => state[k]),
    () => {
      if (router.currentRoute.value.path !== ownPath) return
      const current = router.currentRoute.value.query
      const next = writeQuery(state, defaults, current)
      if (queryKey(next, keys) === queryKey(current, keys)) return
      const to = { path: ownPath, query: next, hash: router.currentRoute.value.hash }
      void (options.history === 'push' ? router.push(to) : router.replace(to))
    }
  )

  function reset(): void {
    apply({ ...defaults })
  }

  return { state, reset }
}
