/**
 * Mock control flags (DEV mock mode only). Ported from prototype mock.js `state`.
 * Reactive so the DevBanner (T03, via stores/mock.ts) shows changes made by the adapter itself
 * (e.g. `failNext` is consumed by the next request). Flags are NOT persisted (prototype mock-persist.js).
 * This file holds no demo data, so importing it never pulls seed strings into a bundle.
 */
import { reactive } from 'vue'

export const DEFAULT_LATENCY_MS = 450
export const DEFAULT_TICK_MS = 700

export interface MockControls {
  /** Simulated network latency per request, ms. */
  latency: number
  /** Every request fails with 503. */
  failAll: boolean
  /** The next request fails with 503, then the flag resets itself. */
  failNext: boolean
  /** Handlers return empty collections (empty-state testing). */
  forceEmpty: boolean
  /** Step of simulated background jobs (crawl tasks, send worker — T08 / T13). */
  tickMs: number
}

export function createMockControls(overrides: Partial<MockControls> = {}): MockControls {
  return reactive<MockControls>({
    latency: DEFAULT_LATENCY_MS,
    failAll: false,
    failNext: false,
    forceEmpty: false,
    tickMs: DEFAULT_TICK_MS,
    ...overrides
  })
}

/** The application-wide control flags used by the mock adapter. */
export const mockControls: MockControls = createMockControls()

/** Prototype `C()` / `E()` / `T()`: collections are empty while "force empty" is on. */
export function visible<T>(rows: readonly T[], controls: MockControls = mockControls): T[] {
  return controls.forceEmpty ? [] : rows.slice()
}
