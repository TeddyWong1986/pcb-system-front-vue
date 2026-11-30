import { describe, it, expect, vi } from 'vitest'
import { ApiError } from '@/api/errors'
import { nextSort, useTable, type TableQuery } from '@/composables/useTable'
import type { PageResult } from '@/types'

interface Row {
  id: number
  name: string
}

const ROWS: Row[] = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `[DEMO] Row ${i + 1}` }))

function pageOf(q: TableQuery, rows: Row[] = ROWS): PageResult<Row> {
  return { records: rows.slice((q.page - 1) * q.size, q.page * q.size), total: rows.length, page: q.page, size: q.size }
}

describe('composables/useTable (T05)', () => {
  it('loads a page and sends page / size / sort / params', async () => {
    const fetcher = vi.fn((q: TableQuery) => Promise.resolve(pageOf(q)))
    const table = useTable(fetcher, { immediate: false, size: 10, params: { country: 'DE' } })
    await table.load()
    expect(fetcher).toHaveBeenLastCalledWith({ country: 'DE', page: 1, size: 10 })
    expect(table.rows).toHaveLength(10)
    expect(table.total).toBe(25)
    expect(table.loaded).toBe(true)
    await table.toggleSort('name')
    expect(fetcher).toHaveBeenLastCalledWith({ country: 'DE', page: 1, size: 10, sort: 'name,asc' })
  })

  it('sort cycles asc → desc → none and resets to page 1', async () => {
    expect(nextSort(null, 'a')).toBe('a,asc')
    expect(nextSort('a,asc', 'a')).toBe('a,desc')
    expect(nextSort('a,desc', 'a')).toBeNull()
    expect(nextSort('b,desc', 'a')).toBe('a,asc')
    const table = useTable((q) => Promise.resolve(pageOf(q)), { immediate: false })
    await table.setPage(3)
    await table.toggleSort('name')
    expect(table.page).toBe(1)
    expect(table.sortOf('name')).toBe('asc')
  })

  it('query() resets the page and clears the selection', async () => {
    const table = useTable((q) => Promise.resolve(pageOf(q)), { immediate: false })
    await table.setPage(2)
    table.toggleRow(11)
    table.setPageSelection([12, 13], true)
    expect(table.selected).toEqual([11, 12, 13])
    table.setPageSelection([12], false)
    expect(table.selected).toEqual([11, 13])
    await table.query({ keyword: 'pcb' })
    expect(table.page).toBe(1)
    expect(table.selected).toEqual([])
    expect(table.params).toEqual({ keyword: 'pcb' })
  })

  it('falls back to the last page when the current page became empty', async () => {
    let rows = ROWS
    const fetcher = vi.fn((q: TableQuery) => Promise.resolve(pageOf(q, rows)))
    const table = useTable(fetcher, { immediate: false })
    await table.setPage(3)
    expect(table.rows).toHaveLength(5)
    rows = ROWS.slice(0, 20) // 5 rows archived
    await table.reload()
    expect(table.page).toBe(2)
    expect(table.rows).toHaveLength(10)
  })

  it('a failed load clears the rows (no stale numbers); a failed silent refresh keeps them as stale', async () => {
    let fail = false
    const table = useTable(
      (q) => (fail ? Promise.reject(new ApiError({ code: 503, message: 'down' })) : Promise.resolve(pageOf(q))),
      { immediate: false }
    )
    await table.load()
    fail = true
    await table.reload({ silent: true })
    expect(table.rows).toHaveLength(10)
    expect(table.stale?.code).toBe(503)
    expect(table.error).toBeNull()
    await table.load()
    expect(table.rows).toEqual([])
    expect(table.total).toBe(0)
    expect(table.error?.code).toBe(503)
    fail = false
    await table.load()
    expect(table.error).toBeNull()
    expect(table.stale).toBeNull()
  })

  it('ignores out-of-order responses', async () => {
    const resolvers: ((v: PageResult<Row>) => void)[] = []
    const table = useTable(() => new Promise<PageResult<Row>>((r) => resolvers.push(r)), { immediate: false })
    const first = table.load()
    const second = table.load()
    resolvers[1]({ records: [ROWS[1]], total: 1, page: 1, size: 10 })
    resolvers[0]({ records: [ROWS[0]], total: 1, page: 1, size: 10 })
    await Promise.all([first, second])
    expect(table.rows.map((r) => r.id)).toEqual([2])
  })
})
