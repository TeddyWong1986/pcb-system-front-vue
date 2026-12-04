/**
 * In-memory mock database + browser persistence (port of prototype mock-persist.js).
 *
 * - Key `localStorage['pcb.mock.v2']` (v1 was the prototype's key), snapshot carries a schema
 *   version; a snapshot with another version (or unreadable JSON) is dropped and the demo re-seeded.
 * - Save is throttled to once per 1.5 s after a change (`markDirty`), plus on `pagehide`.
 * - Storage full / blocked: warn listeners once, keep working in memory.
 * - Mock control flags are not persisted (see state.ts).
 * - `reset()` = "Reset demo data": clears the snapshot and re-seeds.
 *
 * Handlers must read `db.data` at call time (reset replaces the object).
 * Real backend: not applicable — data lives in PostgreSQL.
 */
import type { MockData } from './types'
import { seedAll } from './seed'

export const MOCK_STORAGE_KEY = 'pcb.mock.v2'
/** Bump whenever a task changes the seed or the stored shape. T09 added `datacenter` → v3; T10 `crm` → v4; T12 `email` → v5; T13 campaigns / inbox / suppression seed → v7; T14 follow-up plan → v8; T15 `settings` + `ai` collections → v9; T16 `sales` collections → v10; T18 settings shape + `backups` → v11. */
export const MOCK_SCHEMA_VERSION = 11
export const SAVE_THROTTLE_MS = 1500

export type PersistWarning = 'STORAGE_UNAVAILABLE_OR_FULL'

export interface MockSnapshot {
  schema: number
  savedAt: number
  version: number
  data: MockData
}

export interface MockDbOptions {
  /** Defaults to window.localStorage when usable, otherwise no persistence. */
  storage?: Storage | null
  key?: string
  schema?: number
  seed?: (now: number) => MockData
  now?: () => number
  throttleMs?: number
  /** Where `pagehide` is listened for. Defaults to window; null disables. */
  eventTarget?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null
}

export interface MockDb {
  readonly data: MockData
  /** True when the current data came from a saved snapshot. */
  readonly restored: boolean
  readonly savedAt: number | null
  /** False when localStorage is blocked / missing. */
  readonly available: boolean
  /** Data version; increases on every change so pages can reload (prototype `bump`). */
  readonly version: number
  markDirty(): void
  bump(): void
  /** Write the snapshot now. Returns false when it could not be stored. */
  save(): boolean
  /** Save immediately if there are unsaved changes. */
  flush(): void
  reset(): void
  onWarning(listener: (warning: PersistWarning) => void): () => void
  dispose(): void
}

function defaultStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const s = window.localStorage
    s.getItem(MOCK_STORAGE_KEY) // throws when blocked
    return s
  } catch {
    return null
  }
}

function isSnapshot(value: unknown, schema: number): value is MockSnapshot {
  if (value === null || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  if (v.schema !== schema || typeof v.data !== 'object' || v.data === null) return false
  const d = v.data as Record<string, unknown>
  // T08: `leadgen` carries the source / search / task collections — its absence means the
  // snapshot predates the collection and cannot be merged (schema check catches the version).
  // T09: same for `datacenter` (normalized layer, review cases, import batches).
  // T10: `crm` (contacts, trade records, analyses, activities).
  // T12: `email` (accounts, templates, campaigns, jobs, suppressions, syncs).
  // T14: `followup` (plan rules + plan meta).
  // T15: `settings` (demo settings incl. ai config) and `ai` (drafts, runs).
  // T16: `sales` (opportunities, RFQs, quotations).
  const email = typeof d.email === 'object' && d.email !== null ? (d.email as Record<string, unknown>) : null
  const fu = typeof d.followup === 'object' && d.followup !== null ? (d.followup as Record<string, unknown>) : null
  const fuRules = fu !== null && Array.isArray(fu.rules) ? (fu.rules as Record<string, unknown>[]) : null
  const ai = typeof d.ai === 'object' && d.ai !== null ? (d.ai as Record<string, unknown>) : null
  const sales = typeof d.sales === 'object' && d.sales !== null ? (d.sales as Record<string, unknown>) : null
  return (
    Array.isArray(d.companies) &&
    Array.isArray(d.emails) &&
    Array.isArray(d.tasks) &&
    typeof d.leadgen === 'object' &&
    d.leadgen !== null &&
    typeof d.datacenter === 'object' &&
    d.datacenter !== null &&
    typeof d.crm === 'object' &&
    d.crm !== null &&
    email !== null &&
    Array.isArray(email.accounts) &&
    Array.isArray(email.templates) &&
    Array.isArray(email.campaigns) &&
    Array.isArray(email.jobs) &&
    Array.isArray(email.suppressions) &&
    Array.isArray(email.syncs) &&
    fu !== null &&
    fuRules !== null &&
    fuRules.length > 0 &&
    typeof fu.meta === 'object' &&
    fu.meta !== null &&
    typeof d.settings === 'object' &&
    d.settings !== null &&
    ai !== null &&
    Array.isArray(ai.drafts) &&
    Array.isArray(ai.runs) &&
    sales !== null &&
    Array.isArray(sales.opps) &&
    Array.isArray(sales.rfqs) &&
    Array.isArray(sales.quotes) &&
    // T18: simulated backups.
    Array.isArray(d.backups)
  )
}

export function createMockDb(options: MockDbOptions = {}): MockDb {
  const storage = options.storage === undefined ? defaultStorage() : options.storage
  const key = options.key ?? MOCK_STORAGE_KEY
  const schema = options.schema ?? MOCK_SCHEMA_VERSION
  const seed = options.seed ?? seedAll
  const now = options.now ?? Date.now
  const throttleMs = options.throttleMs ?? SAVE_THROTTLE_MS
  const target =
    options.eventTarget === undefined ? (typeof window === 'undefined' ? null : window) : options.eventTarget

  let data: MockData
  let restored = false
  let savedAt: number | null = null
  let version = 0
  let dirty = false
  let warned = false
  let disabled = false
  let timer: ReturnType<typeof setTimeout> | null = null
  const listeners = new Set<(w: PersistWarning) => void>()

  function load(): void {
    try {
      const raw = storage?.getItem(key)
      if (raw) {
        const parsed: unknown = JSON.parse(raw)
        if (isSnapshot(parsed, schema)) {
          data = parsed.data
          restored = true
          savedAt = parsed.savedAt
          version = (parsed.version || 0) + 1
          return
        }
        storage?.removeItem(key) // other schema version → rebuild
      }
    } catch {
      try {
        storage?.removeItem(key)
      } catch {
        /* storage blocked */
      }
    }
    data = seed(now())
    restored = false
    savedAt = null
  }

  function warnOnce(): void {
    if (warned) return
    warned = true
    listeners.forEach((l) => l('STORAGE_UNAVAILABLE_OR_FULL'))
  }

  function save(): boolean {
    if (!storage || disabled) return false
    try {
      const snapshot: MockSnapshot = { schema, savedAt: now(), version, data }
      storage.setItem(key, JSON.stringify(snapshot))
      savedAt = snapshot.savedAt
      dirty = false
      return true
    } catch {
      warnOnce()
      return false
    }
  }

  function schedule(): void {
    if (timer !== null) return
    timer = setTimeout(() => {
      timer = null
      if (dirty) save()
    }, throttleMs)
  }

  function markDirty(): void {
    dirty = true
    schedule()
  }

  function flush(): void {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
    if (dirty) save()
  }

  const onPageHide = (): void => flush()

  load()
  target?.addEventListener('pagehide', onPageHide)

  return {
    get data() {
      return data
    },
    get restored() {
      return restored
    },
    get savedAt() {
      return savedAt
    },
    get available() {
      return storage !== null
    },
    get version() {
      return version
    },
    markDirty,
    bump() {
      version++
      markDirty()
    },
    save,
    flush,
    reset() {
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      try {
        storage?.removeItem(key)
      } catch {
        /* storage blocked */
      }
      data = seed(now())
      restored = false
      savedAt = null
      dirty = false
      version++
    },
    onWarning(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    dispose() {
      disabled = true
      if (timer !== null) clearTimeout(timer)
      timer = null
      target?.removeEventListener('pagehide', onPageHide)
      listeners.clear()
    }
  }
}

let instance: MockDb | null = null

/** The application-wide mock database (created on first use). */
export function getMockDb(): MockDb {
  if (!instance) instance = createMockDb()
  return instance
}

/** "Reset demo data" (DevBanner). */
export function resetDemoData(): void {
  getMockDb().reset()
}
