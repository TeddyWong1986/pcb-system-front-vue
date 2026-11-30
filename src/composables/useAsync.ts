/**
 * Async data with loading / error / data / retry (VUE-IMPLEMENTATION-TASKS T05).
 * - Errors become ApiError and are kept in `error`; `run()` never throws.
 * - A failed run clears `data`: no stale or sample values are shown in place of real data.
 * - Only the latest run updates the state (out-of-order responses are ignored).
 * - `retry()` repeats the last run with the same arguments.
 */
import { ref, shallowRef, type Ref, type ShallowRef } from 'vue'
import { toApiError, type ApiError } from '@/api/errors'

export interface UseAsyncOptions<A extends unknown[]> {
  /** Run once right away with these arguments. */
  immediate?: boolean
  args?: A
}

export interface AsyncState<T, A extends unknown[]> {
  data: ShallowRef<T | null>
  error: ShallowRef<ApiError | null>
  loading: Ref<boolean>
  /** At least one run succeeded. */
  loaded: Ref<boolean>
  run(...args: A): Promise<T | null>
  retry(): Promise<T | null>
}

export function useAsync<T, A extends unknown[] = []>(
  fn: (...args: A) => Promise<T>,
  options: UseAsyncOptions<A> = {}
): AsyncState<T, A> {
  const data = shallowRef<T | null>(null)
  const error = shallowRef<ApiError | null>(null)
  const loading = ref(false)
  const loaded = ref(false)
  let lastArgs: A | null = options.args ?? null
  let seq = 0

  async function run(...args: A): Promise<T | null> {
    lastArgs = args
    const id = ++seq
    loading.value = true
    try {
      const result = await fn(...args)
      if (id !== seq) return null
      data.value = result
      error.value = null
      loaded.value = true
      return result
    } catch (e: unknown) {
      if (id !== seq) return null
      error.value = toApiError(e)
      data.value = null
      return null
    } finally {
      if (id === seq) loading.value = false
    }
  }

  function retry(): Promise<T | null> {
    return run(...((lastArgs ?? []) as A))
  }

  if (options.immediate) void retry()

  return { data, error, loading, loaded, run, retry }
}
