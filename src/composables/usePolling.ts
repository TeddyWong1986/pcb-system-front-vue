/**
 * Polling (VUE-IMPLEMENTATION-TASKS T05; prototype pages-leadgen.js `poller`).
 * - Never overlaps: the next tick is scheduled only after the previous one finished.
 * - Pauses while the page is hidden (`document.visibilityState === 'hidden'`), resumes when visible.
 * - The task returning `false` stops polling (e.g. the job reached a final state).
 * - A throwing task does not stop polling (the caller shows its own error); stop() if needed.
 * - Stops automatically when the owning component / effect scope is disposed.
 */
import { getCurrentScope, onScopeDispose, readonly, ref, type Ref } from 'vue'

export type PollTask = () => Promise<boolean | void> | boolean | void

export interface UsePollingOptions {
  /** Delay between the end of one tick and the start of the next, ms (default 2000). */
  interval?: number
  /** Run the first tick right away on start() (default true). */
  immediate?: boolean
  /** Pause while the document is hidden (default true). */
  pauseWhenHidden?: boolean
}

export interface Polling {
  running: Readonly<Ref<boolean>>
  /** True while paused because the page is hidden. */
  paused: Readonly<Ref<boolean>>
  start(): void
  stop(): void
}

export function usePolling(task: PollTask, options: UsePollingOptions = {}): Polling {
  const interval = options.interval ?? 2000
  const pauseWhenHidden = options.pauseWhenHidden !== false
  const running = ref(false)
  const paused = ref(false)
  let timer: ReturnType<typeof setTimeout> | null = null
  let inFlight = false

  const hidden = (): boolean => pauseWhenHidden && typeof document !== 'undefined' && document.visibilityState === 'hidden'

  function clearTimer(): void {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  function schedule(): void {
    clearTimer()
    if (running.value && !paused.value) timer = setTimeout(() => void tick(), interval)
  }

  async function tick(): Promise<void> {
    timer = null
    if (!running.value || inFlight) return
    if (hidden()) {
      paused.value = true
      return
    }
    inFlight = true
    let result: boolean | void = undefined
    try {
      result = await task()
    } catch {
      /* keep polling */
    } finally {
      inFlight = false
    }
    if (result === false) stop()
    else schedule()
  }

  function onVisibility(): void {
    if (!running.value) return
    if (hidden()) {
      paused.value = true
      clearTimer()
    } else if (paused.value) {
      paused.value = false
      void tick()
    }
  }

  function start(): void {
    if (running.value) return
    running.value = true
    paused.value = false
    if (pauseWhenHidden && typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
    if (options.immediate === false) schedule()
    else void tick()
  }

  function stop(): void {
    running.value = false
    paused.value = false
    clearTimer()
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
  }

  if (getCurrentScope()) onScopeDispose(stop)

  return { running: readonly(running), paused: readonly(paused), start, stop }
}
