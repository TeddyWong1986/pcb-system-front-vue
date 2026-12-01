import { describe, it, expect, vi, afterEach } from 'vitest'
import { MOCK_SCHEMA_VERSION, MOCK_STORAGE_KEY, SAVE_THROTTLE_MS, createMockDb, type MockSnapshot } from '@/mock/db'
import { seedAll } from '@/mock/seed'

/** Minimal in-memory Storage; `full` makes setItem throw like a full quota. */
class MemoryStorage {
  private map = new Map<string, string>()
  full = false
  setCalls = 0
  get length(): number {
    return this.map.size
  }
  clear(): void {
    this.map.clear()
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null
  }
  key(i: number): string | null {
    return [...this.map.keys()][i] ?? null
  }
  removeItem(key: string): void {
    this.map.delete(key)
  }
  setItem(key: string, value: string): void {
    this.setCalls++
    if (this.full) throw new DOMException('quota', 'QuotaExceededError')
    this.map.set(key, value)
  }
}

const NOW = new Date(2026, 10, 25, 12, 0).getTime()
const base = { now: () => NOW, eventTarget: null } as const
/** MemoryStorage has no `[key: string]: any` index signature, so it is passed through this cast. */
const asStorage = (m: MemoryStorage): Storage => m as unknown as Storage

afterEach(() => vi.useRealTimers())

describe('mock/db persistence (T02)', () => {
  it('uses the pcb.mock.v2 key and seeds when nothing is stored', () => {
    expect(MOCK_STORAGE_KEY).toBe('pcb.mock.v2')
    const storage = new MemoryStorage()
    const db = createMockDb({ ...base, storage: asStorage(storage) })
    expect(db.restored).toBe(false)
    expect(db.available).toBe(true)
    expect(db.data.companies).toHaveLength(95)
    expect(storage.getItem(MOCK_STORAGE_KEY)).toBeNull()
  })

  it('round-trips a change through localStorage (throttled 1.5 s)', () => {
    vi.useFakeTimers()
    const storage = new MemoryStorage()
    const db = createMockDb({ ...base, storage: asStorage(storage) })
    db.data.companies[0].companyName = '[DEMO] Renamed 01'
    db.bump()
    db.markDirty()
    db.markDirty()
    vi.advanceTimersByTime(SAVE_THROTTLE_MS - 1)
    expect(storage.setCalls).toBe(0)
    vi.advanceTimersByTime(1)
    expect(storage.setCalls).toBe(1) // three changes → one write

    const raw = storage.getItem(MOCK_STORAGE_KEY)
    const snap = JSON.parse(raw ?? '{}') as MockSnapshot
    expect(snap.schema).toBe(MOCK_SCHEMA_VERSION)

    const again = createMockDb({ ...base, storage: asStorage(storage) })
    expect(again.restored).toBe(true)
    expect(again.data.companies[0].companyName).toBe('[DEMO] Renamed 01')
    expect(again.version).toBeGreaterThan(db.version - 1)
    db.dispose()
    again.dispose()
  })

  it('rebuilds when the stored schema version differs (and drops the old snapshot)', () => {
    const storage = new MemoryStorage()
    const stale = { schema: MOCK_SCHEMA_VERSION + 99, savedAt: 1, version: 3, data: { ...seedAll(NOW), companies: [] } }
    storage.setItem(MOCK_STORAGE_KEY, JSON.stringify(stale))
    const db = createMockDb({ ...base, storage: asStorage(storage) })
    expect(db.restored).toBe(false)
    expect(db.data.companies).toHaveLength(95)
    expect(storage.getItem(MOCK_STORAGE_KEY)).toBeNull()
  })

  it('rebuilds when the snapshot is not valid JSON', () => {
    const storage = new MemoryStorage()
    storage.setItem(MOCK_STORAGE_KEY, '{not json')
    const db = createMockDb({ ...base, storage: asStorage(storage) })
    expect(db.restored).toBe(false)
    expect(db.data.companies).toHaveLength(95)
  })

  it('saves on pagehide', () => {
    const storage = new MemoryStorage()
    const target = new EventTarget()
    const db = createMockDb({ ...base, storage: asStorage(storage), eventTarget: target })
    db.markDirty()
    target.dispatchEvent(new Event('pagehide'))
    expect(storage.getItem(MOCK_STORAGE_KEY)).not.toBeNull()
    db.dispose()
  })

  it('warns once when storage is full and keeps working in memory', () => {
    const storage = new MemoryStorage()
    storage.full = true
    const db = createMockDb({ ...base, storage: asStorage(storage) })
    const warn = vi.fn()
    db.onWarning(warn)
    expect(db.save()).toBe(false)
    expect(db.save()).toBe(false)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(db.data.companies).toHaveLength(95)
  })

  it('works without storage (blocked) — no persistence, no crash', () => {
    const db = createMockDb({ ...base, storage: null })
    expect(db.available).toBe(false)
    expect(db.save()).toBe(false)
  })

  it('reset() clears the snapshot and re-seeds the demo', () => {
    const storage = new MemoryStorage()
    const db = createMockDb({ ...base, storage: asStorage(storage) })
    db.data.companies.splice(0, 10)
    db.save()
    const v = db.version
    db.reset()
    expect(storage.getItem(MOCK_STORAGE_KEY)).toBeNull()
    expect(db.data.companies).toHaveLength(95)
    // T09 seeds imported companies at the head of the list, so assert on the core seed instead.
    expect(db.data.companies.some((c) => c.companyName === '[DEMO] Sample Electronics 01')).toBe(true)
    expect(db.version).toBe(v + 1)
  })
})
