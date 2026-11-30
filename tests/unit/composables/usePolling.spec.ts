import { describe, it, expect, vi, afterEach } from 'vitest'
import { usePolling } from '@/composables/usePolling'

function setVisibility(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  document.dispatchEvent(new Event('visibilitychange'))
}

async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}

afterEach(() => {
  vi.useRealTimers()
  setVisibility('visible')
})

describe('composables/usePolling (T05)', () => {
  it('runs right away, then every interval after the previous tick finished', async () => {
    vi.useFakeTimers()
    const task = vi.fn(() => Promise.resolve())
    const p = usePolling(task, { interval: 1000 })
    p.start()
    await flush()
    expect(task).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(999)
    expect(task).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(task).toHaveBeenCalledTimes(2)
    p.stop()
    await vi.advanceTimersByTimeAsync(5000)
    expect(task).toHaveBeenCalledTimes(2)
    expect(p.running.value).toBe(false)
  })

  it('never overlaps a slow tick', async () => {
    vi.useFakeTimers()
    let release: () => void = () => {}
    const task = vi.fn(() => new Promise<void>((r) => (release = r)))
    const p = usePolling(task, { interval: 100 })
    p.start()
    await vi.advanceTimersByTimeAsync(1000)
    expect(task).toHaveBeenCalledTimes(1) // still in flight
    release()
    await flush()
    await vi.advanceTimersByTimeAsync(100)
    expect(task).toHaveBeenCalledTimes(2)
    p.stop()
  })

  it('stops when the task returns false', async () => {
    vi.useFakeTimers()
    let n = 0
    const task = vi.fn(() => Promise.resolve(++n < 3))
    const p = usePolling(task, { interval: 10 })
    p.start()
    await vi.advanceTimersByTimeAsync(100)
    expect(task).toHaveBeenCalledTimes(3)
    expect(p.running.value).toBe(false)
  })

  it('pauses while the page is hidden and resumes when visible', async () => {
    vi.useFakeTimers()
    const task = vi.fn(() => Promise.resolve())
    const p = usePolling(task, { interval: 100 })
    p.start()
    await flush()
    expect(task).toHaveBeenCalledTimes(1)
    setVisibility('hidden')
    expect(p.paused.value).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(task).toHaveBeenCalledTimes(1)
    setVisibility('visible')
    await flush()
    expect(p.paused.value).toBe(false)
    expect(task).toHaveBeenCalledTimes(2)
    p.stop()
  })

  it('keeps polling after a failing tick', async () => {
    vi.useFakeTimers()
    const task = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined)
    const p = usePolling(task, { interval: 50 })
    p.start()
    await vi.advanceTimersByTimeAsync(60)
    expect(task).toHaveBeenCalledTimes(2)
    p.stop()
  })
})
