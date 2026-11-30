import { describe, it, expect, vi } from 'vitest'
import { ApiError } from '@/api/errors'
import { useAsync } from '@/composables/useAsync'

describe('composables/useAsync (T05)', () => {
  it('tracks loading and data on success', async () => {
    const fn = vi.fn((n: number) => Promise.resolve(n * 2))
    const s = useAsync(fn)
    const p = s.run(21)
    expect(s.loading.value).toBe(true)
    await expect(p).resolves.toBe(42)
    expect(s.loading.value).toBe(false)
    expect(s.data.value).toBe(42)
    expect(s.loaded.value).toBe(true)
    expect(s.error.value).toBeNull()
  })

  it('keeps the error as ApiError, never throws, and clears data (no stale values)', async () => {
    let fail = false
    const s = useAsync(() => (fail ? Promise.reject(new ApiError({ code: 503, message: 'down' })) : Promise.resolve('ok')))
    await s.run()
    fail = true
    await expect(s.run()).resolves.toBeNull()
    expect(s.error.value?.code).toBe(503)
    expect(s.data.value).toBeNull()
    const plain = useAsync(() => Promise.reject(new Error('plain')))
    await plain.run()
    expect(plain.error.value).toBeInstanceOf(ApiError)
  })

  it('retry() repeats the last run with the same arguments', async () => {
    const fn = vi.fn((a: string, b: number) => Promise.resolve(`${a}${b}`))
    const s = useAsync(fn)
    await s.run('x', 1)
    await s.retry()
    expect(fn).toHaveBeenCalledTimes(2)
    expect(fn).toHaveBeenLastCalledWith('x', 1)
  })

  it('immediate runs once with the given args; only the latest run wins', async () => {
    const fn = vi.fn((n: number) => Promise.resolve(n))
    const s = useAsync(fn, { immediate: true, args: [5] })
    await Promise.resolve()
    expect(fn).toHaveBeenCalledWith(5)
    const resolvers: ((v: number) => void)[] = []
    const slow = useAsync(() => new Promise<number>((r) => resolvers.push(r)))
    const a = slow.run()
    const b = slow.run()
    resolvers[1](2)
    resolvers[0](1)
    await Promise.all([a, b])
    expect(slow.data.value).toBe(2)
    expect(s.loading.value).toBe(false)
  })
})
