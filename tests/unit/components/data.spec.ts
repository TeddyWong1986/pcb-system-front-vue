import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { ElInput, ElPagination } from 'element-plus'
import { ApiError } from '@/api/errors'
import { useTable, type TableQuery } from '@/composables/useTable'
import type { PageResult } from '@/types'
import AppPagination from '@/components/common/AppPagination.vue'
import DataTable from '@/components/common/DataTable.vue'
import DateRangePicker from '@/components/common/DateRangePicker.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import { checkRange } from '@/components/common/dateRange'
import { mountWith } from '../helpers'

interface Row {
  id: number
  name: string
  city: string | null
}
const ROWS: Row[] = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `[DEMO] Co ${i + 1}`, city: i === 0 ? null : 'Berlin' }))
const COLUMNS = [
  { key: 'name', label: 'Name', sortable: true },
  { key: 'city', label: 'City' }
]

function page(q: TableQuery, rows: Row[] = ROWS): PageResult<Row> {
  return { records: rows.slice((q.page - 1) * q.size, q.page * q.size), total: rows.length, page: q.page, size: q.size }
}

describe('FilterPanel', () => {
  const fields = [
    { key: 'keyword', label: 'Keyword' },
    { key: 'country', label: 'Country', type: 'select' as const, options: [{ value: 'DE', label: 'Germany' }] }
  ]
  it('renders labelled fields and Search / Reset', () => {
    const w = mountWith(FilterPanel, { props: { fields } })
    expect(w.findAll('label').map((l) => l.text())).toEqual(['Keyword', 'Country'])
    expect(w.text()).toContain('Search')
    expect(w.text()).toContain('Reset')
  })
  it('submit (Enter) emits only non-empty, trimmed values', async () => {
    const w = mountWith(FilterPanel, { props: { fields, modelValue: { country: 'DE' } } })
    w.findComponent(ElInput).vm.$emit('update:modelValue', '  pcb  ')
    await w.find('form').trigger('submit')
    expect(w.emitted('search')?.[0]).toEqual([{ keyword: 'pcb', country: 'DE' }])
    w.findComponent(ElInput).vm.$emit('update:modelValue', '   ')
    await w.find('form').trigger('submit')
    expect(w.emitted('search')?.[1]).toEqual([{ country: 'DE' }])
  })
  it('Reset clears every field and emits reset + search({})', async () => {
    const w = mountWith(FilterPanel, { props: { fields, modelValue: { keyword: 'x', country: 'DE' } } })
    await w.findAll('button').find((b) => b.text().includes('Reset'))?.trigger('click')
    expect(w.emitted('reset')).toHaveLength(1)
    expect(w.emitted('search')?.[0]).toEqual([{}])
    expect(w.emitted('update:modelValue')?.[0]).toEqual([{}])
  })
})

describe('DataTable + useTable', () => {
  it('renders rows, "—" for empty cells and a pager', async () => {
    const table = useTable((q) => Promise.resolve(page(q)), { immediate: false })
    const w = mountWith(DataTable, { props: { table, columns: COLUMNS, caption: 'Companies' } })
    await table.load()
    await flushPromises()
    expect(w.findAll('tbody tr')).toHaveLength(10)
    expect(w.find('tbody tr td:nth-child(2)').text()).toBe('—')
    expect(w.find('caption').text()).toBe('Companies')
    expect(w.findComponent(AppPagination).exists()).toBe(true)
  })
  it('sortable header is a keyboard-reachable button with aria-sort', async () => {
    const fetcher = vi.fn((q: TableQuery) => Promise.resolve(page(q)))
    const table = useTable(fetcher, { immediate: false })
    const w = mountWith(DataTable, { props: { table, columns: COLUMNS } })
    await table.load()
    await flushPromises()
    const btn = w.find('th button.dt__sort')
    expect(btn.element.tagName).toBe('BUTTON')
    expect(btn.attributes('aria-label')).toBe('Sort by Name')
    expect(w.find('th').attributes('aria-sort')).toBe('none')
    await btn.trigger('click')
    await flushPromises()
    expect(fetcher).toHaveBeenLastCalledWith({ page: 1, size: 10, sort: 'name,asc' })
    expect(w.find('th').attributes('aria-sort')).toBe('ascending')
  })
  it('selection shows the bulk bar; select-page checkbox selects the page', async () => {
    const table = useTable((q) => Promise.resolve(page(q)), { immediate: false })
    const w = mountWith(DataTable, { props: { table, columns: COLUMNS, selectable: true }, slots: { bulk: '<button class="bulk-x">Archive</button>' } })
    await table.load()
    await flushPromises()
    await w.findAll('tbody input[type=checkbox]')[1].setValue(true)
    expect(w.find('.bulkbar').text()).toContain('1 selected')
    expect(w.find('.bulk-x').exists()).toBe(true)
    await w.find('thead input[type=checkbox]').setValue(true)
    expect(table.selected).toHaveLength(10)
    expect(w.find('thead input').attributes('aria-label')).toBe('Select all rows on this page')
  })
  it('Loading / Empty / Error (Retry) and the stale-data warning', async () => {
    let mode: 'ok' | 'empty' | 'fail' = 'empty'
    const table = useTable(
      (q) => (mode === 'fail' ? Promise.reject(new ApiError({ code: 503, message: 'down' })) : Promise.resolve(page(q, mode === 'empty' ? [] : ROWS))),
      { immediate: false }
    )
    const w = mountWith(DataTable, { props: { table, columns: COLUMNS, emptyText: 'No companies' } })
    const loading = table.load()
    await w.vm.$nextTick()
    expect(w.find('[role=status]').exists()).toBe(true)
    await loading
    await flushPromises()
    expect(w.text()).toContain('No companies')
    mode = 'fail'
    await table.load()
    await flushPromises()
    expect(w.text()).toContain('[503] down')
    mode = 'ok'
    await w.find('[role=alert] button').trigger('click')
    await flushPromises()
    expect(w.findAll('tbody tr')).toHaveLength(10)
    mode = 'fail'
    await table.reload({ silent: true })
    await flushPromises()
    expect(w.find('.stale').text()).toContain('Refresh failed ([503] down)')
    expect(w.findAll('tbody tr')).toHaveLength(10)
  })
})

describe('AppPagination', () => {
  it('shows the total and emits the next page', async () => {
    const w = mountWith(AppPagination, { props: { total: 45, page: 1, size: 10 } })
    expect(w.text()).toContain('45')
    await w.find('button.btn-next').trigger('click')
    expect(w.emitted('change')?.[0]).toEqual([2, 10])
  })
  it('a new page size goes back to page 1; the same page emits nothing', () => {
    const w = mountWith(AppPagination, { props: { total: 45, page: 3, size: 10 } })
    const p = w.findComponent(ElPagination)
    p.vm.$emit('update:page-size', 20)
    p.vm.$emit('update:current-page', 3)
    expect(w.emitted('change')).toEqual([[1, 20]])
    expect(p.props('pageSizes')).toEqual([10, 20, 50])
  })
})

describe('DateRangePicker', () => {
  it('renders presets with aria-pressed and emits a preset', async () => {
    const w = mountWith(DateRangePicker, { props: { modelValue: { preset: '30' } } })
    const buttons = w.findAll('button')
    expect(buttons.map((b) => b.text())).toEqual(['Last 7 days', 'Last 30 days', 'Last 90 days', 'Custom'])
    expect(buttons[1].attributes('aria-pressed')).toBe('true')
    await buttons[0].trigger('click')
    expect(w.emitted('change')?.[0]).toEqual([{ preset: '7' }])
  })
  it('custom range: start after end shows an error and emits nothing; a valid range is emitted', async () => {
    const w = mountWith(DateRangePicker, { props: { modelValue: { preset: 'custom' } } })
    const [from, to] = w.findAll('input[type=date]')
    await from.setValue('2026-11-20')
    await to.setValue('2026-11-10')
    await to.trigger('change')
    expect(w.find('[role=alert]').text()).toBe('Start date must be before end date')
    expect(w.emitted('change')).toBeUndefined()
    await to.setValue('2026-11-25')
    await to.trigger('change')
    expect(w.emitted('change')?.[0]).toEqual([{ preset: 'custom', from: '2026-11-20', to: '2026-11-25' }])
    expect(w.findAll('label').map((l) => l.text())).toEqual(['Start date', 'End date'])
  })
  it('extra presets and the pure range check', () => {
    const w = mountWith(DateRangePicker, { props: { modelValue: { preset: 'all' }, presets: ['365', 'all'], allowCustom: false } })
    expect(w.findAll('button').map((b) => b.text())).toEqual(['Last 365 days', 'All time'])
    expect(checkRange('', '2026-01-01')).toBe('incomplete')
    expect(checkRange('2026-01-02', '2026-01-01')).toBe('order')
    expect(checkRange('2026-01-01', '2026-01-01')).toBe('ok')
  })
})
