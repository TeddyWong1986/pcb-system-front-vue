/**
 * Mock control state for the DevBanner (T03). Only meaningful when VITE_USE_MOCK=true.
 * Flags live in src/mock/state.ts (reactive, read by the adapter). Persistence info and
 * "reset demo data" come from src/mock/db.ts, which is imported lazily inside a build-time
 * constant branch so a production build contains no demo data.
 */
import { defineStore } from 'pinia'
import { computed, ref, toRefs } from 'vue'
import { DEFAULT_LATENCY_MS, mockControls } from '@/mock/state'

export const useMockStore = defineStore('mock', () => {
  /** Mock mode (build-time flag). A ref so component tests can render the DevBanner. */
  const enabled = ref(import.meta.env.VITE_USE_MOCK === 'true')
  const { latency, failAll, failNext, forceEmpty, tickMs } = toRefs(mockControls)

  /** Persistence status, filled by `refreshPersistInfo()`. */
  const persistAvailable = ref<boolean | null>(null)
  const restored = ref(false)
  const savedAt = ref<number | null>(null)
  const storageWarning = ref(false)
  /** Increases after "Reset demo data" so pages can reload. */
  const dataVersion = ref(0)

  const anyFailure = computed(() => failAll.value || failNext.value)

  function setLatency(ms: number): void {
    mockControls.latency = Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : DEFAULT_LATENCY_MS
  }

  function setFailAll(value: boolean): void {
    mockControls.failAll = value
  }

  function failNextRequest(): void {
    mockControls.failNext = true
  }

  function setForceEmpty(value: boolean): void {
    mockControls.forceEmpty = value
  }

  async function refreshPersistInfo(): Promise<void> {
    if (import.meta.env.VITE_USE_MOCK === 'true') {
      const { getMockDb } = await import('@/mock/db')
      const db = getMockDb()
      persistAvailable.value = db.available
      restored.value = db.restored
      savedAt.value = db.savedAt
    }
  }

  let unsubscribe: (() => void) | null = null
  async function watchStorageWarnings(): Promise<void> {
    if (import.meta.env.VITE_USE_MOCK === 'true') {
      if (unsubscribe) return
      const { getMockDb } = await import('@/mock/db')
      unsubscribe = getMockDb().onWarning(() => {
        storageWarning.value = true
      })
    }
  }

  async function resetDemoData(): Promise<void> {
    if (import.meta.env.VITE_USE_MOCK === 'true') {
      const { resetDemoData: reset } = await import('@/mock/db')
      reset()
      dataVersion.value++
      await refreshPersistInfo()
    }
  }

  return {
    enabled,
    latency,
    failAll,
    failNext,
    forceEmpty,
    tickMs,
    anyFailure,
    persistAvailable,
    restored,
    savedAt,
    storageWarning,
    dataVersion,
    setLatency,
    setFailAll,
    failNextRequest,
    setForceEmpty,
    refreshPersistInfo,
    watchStorageWarnings,
    resetDemoData
  }
})
