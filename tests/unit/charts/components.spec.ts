import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, h, KeepAlive, nextTick, ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import BarList from '@/components/charts/BarList.vue'
import ColumnChart from '@/components/charts/ColumnChart.vue'
import DonutChart from '@/components/charts/DonutChart.vue'
import FunnelChart from '@/components/charts/FunnelChart.vue'
import LineChart from '@/components/charts/LineChart.vue'
import { mountWith } from '../helpers'

interface FakeChart {
  setOption: ReturnType<typeof vi.fn>
  resize: ReturnType<typeof vi.fn>
  dispose: ReturnType<typeof vi.fn>
  on: ReturnType<typeof vi.fn>
  off: ReturnType<typeof vi.fn>
  dispatchAction: ReturnType<typeof vi.fn>
}
const charts: FakeChart[] = []
vi.mock('@/components/charts/echarts', () => ({
  createChart: () => {
    const c: FakeChart = { setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn(), on: vi.fn(), off: vi.fn(), dispatchAction: vi.fn() }
    charts.push(c)
    return c
  }
}))

/** Controllable ResizeObserver: `fire()` simulates a container resize. */
const observers: { cb: () => void; disconnected: boolean }[] = []
class FakeResizeObserver {
  private rec: { cb: () => void; disconnected: boolean }
  constructor(cb: () => void) {
    this.rec = { cb, disconnected: false }
    observers.push(this.rec)
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {
    this.rec.disconnected = true
  }
}
const fire = (): void => observers.forEach((o) => !o.disconnected && o.cb())

const POINTS = [
  { date: '2026-11-24T00:00:00', count: 2 },
  { date: '2026-11-25T00:00:00', count: 3 }
]

beforeEach(() => {
  charts.length = 0
  observers.length = 0
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => {
    cb()
    return 1
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('LineChart (T06)', () => {
  it('creates one chart with the line option and an aria summary', async () => {
    const w = mountWith(LineChart, { props: { points: POINTS, label: 'Lead acquisition trend' } })
    await flushPromises()
    expect(charts).toHaveLength(1)
    const option = charts[0].setOption.mock.calls[0][0] as { series: { type: string; data: number[] }[] }
    expect(option.series[0]).toMatchObject({ type: 'line', data: [2, 3] })
    expect(w.find('[role=img]').attributes('aria-label')).toBe('Lead acquisition trend: 5 new companies over 2 days, peak 3 on Nov 25')
  })
  it('resizes on container resize and disposes on unmount (no leak)', async () => {
    const w = mountWith(LineChart, { props: { points: POINTS, label: 'X' } })
    await flushPromises()
    fire()
    expect(charts[0].resize).toHaveBeenCalledTimes(1)
    w.unmount()
    expect(charts[0].dispose).toHaveBeenCalledTimes(1)
    expect(observers.every((o) => o.disconnected)).toBe(true)
  })
  it('updates the option when the data changes', async () => {
    const w = mountWith(LineChart, { props: { points: POINTS, label: 'X' } })
    await flushPromises()
    await w.setProps({ points: [{ date: '2026-11-25T00:00:00', count: 7 }] })
    await flushPromises()
    expect(charts).toHaveLength(1)
    expect(charts[0].setOption).toHaveBeenCalledTimes(2)
  })
  it('empty / all-zero series shows EmptyState and never draws axes', async () => {
    const w = mountWith(LineChart, { props: { points: POINTS.map((p) => ({ ...p, count: 0 })), label: 'X', emptyText: 'No new companies' } })
    await flushPromises()
    expect(w.text()).toContain('No new companies')
    expect(charts).toHaveLength(0)
    await w.setProps({ points: POINTS })
    await flushPromises()
    expect(charts).toHaveLength(1)
    await w.setProps({ points: [] })
    await flushPromises()
    expect(charts[0].dispose).toHaveBeenCalledTimes(1)
  })
  it('resizes again when re-activated under keep-alive', async () => {
    const show = ref(true)
    const Host = defineComponent({
      setup: () => () => h(KeepAlive, null, [show.value ? h(LineChart, { key: 'c', points: POINTS, label: 'X' }) : h('div', { key: 'o' })])
    })
    mountWith(Host)
    await flushPromises()
    show.value = false
    await nextTick()
    show.value = true
    await nextTick()
    await flushPromises()
    expect(charts).toHaveLength(1)
    expect(charts[0].resize).toHaveBeenCalled()
    expect(charts[0].dispose).not.toHaveBeenCalled()
  })
})

describe('BarList (T06)', () => {
  const items = Array.from({ length: 9 }, (_, i) => ({ key: `C${i}`, label: `Country ${i}`, count: 9 - i }))
  it('renders Top N + Other with counts and shares; rows are labelled buttons', () => {
    const w = mountWith(BarList, { props: { items, total: 45, max: 7, label: 'Countries' } })
    const rows = w.findAll('.bar-row')
    expect(rows).toHaveLength(8)
    expect(rows[0].element.tagName).toBe('BUTTON')
    expect(rows[0].attributes('aria-label')).toBe('Country 0: 9 (20.0%)')
    expect(rows[7].element.tagName).toBe('DIV') // Other is not clickable
    expect(rows[7].text()).toContain('Other (2)')
  })
  it('click drills down with the row; isRowClickable can exclude rows', async () => {
    const w = mountWith(BarList, { props: { items: items.slice(0, 3), total: 24, label: 'X', isRowClickable: (r: { key: string }) => r.key !== 'C1' } })
    await w.findAll('button.bar-row')[0].trigger('click')
    expect(w.emitted('select')?.[0][0]).toMatchObject({ key: 'C0', count: 9 })
    expect(w.findAll('.bar-row')[1].element.tagName).toBe('DIV')
  })
  it('total 0 → share "—"; no items → EmptyState', () => {
    const w = mountWith(BarList, { props: { items: items.slice(0, 1), total: 0, label: 'X' } })
    expect(w.find('.bar-row__share').text()).toBe('· —')
    expect(mountWith(BarList, { props: { items: [], total: 0, label: 'X', emptyText: 'No companies yet' } }).text()).toContain('No companies yet')
  })
})

describe('DonutChart (T06)', () => {
  const items = [
    { key: 'A', label: 'A Grade', count: 9, color: '#16A34A' },
    { key: 'B', label: 'B Grade', count: 3, color: '#2563EB' }
  ]
  it('renders the centre total, legend buttons with shares and an aria summary', async () => {
    const w = mountWith(DonutChart, { props: { items, total: 12, label: 'Grades' } })
    await flushPromises()
    expect(w.find('.donut__center b').text()).toBe('12')
    expect(w.findAll('.dl-item').map((b) => b.attributes('aria-label'))).toEqual(['A Grade: 9 (75.0%)', 'B Grade: 3 (25.0%)'])
    expect(w.find('[role=img]').attributes('aria-label')).toBe('Grades: A Grade 9, B Grade 3')
  })
  it('legend hover / focus highlights the slice; click and slice click emit select', async () => {
    const w = mountWith(DonutChart, { props: { items, total: 12, label: 'Grades' } })
    await flushPromises()
    await w.findAll('.dl-item')[1].trigger('focus')
    expect(charts[0].dispatchAction).toHaveBeenCalledWith({ type: 'highlight', seriesIndex: 0, name: 'B Grade' })
    expect(w.findAll('.dl-item')[0].classes()).toContain('dl-item--dim')
    await w.findAll('.dl-item')[1].trigger('click')
    expect(w.emitted('select')?.[0][0]).toMatchObject({ key: 'B' })
    const onClick = charts[0].on.mock.calls.find((c) => c[0] === 'click')?.[1] as (p: unknown) => void
    onClick({ name: 'A Grade' })
    expect(w.emitted('select')?.[1][0]).toMatchObject({ key: 'A' })
  })
  it('total 0 → EmptyState, no chart', () => {
    const w = mountWith(DonutChart, { props: { items, total: 0, label: 'Grades', emptyText: 'No companies yet' } })
    expect(w.text()).toContain('No companies yet')
    expect(charts).toHaveLength(0)
  })
})

describe('FunnelChart (T06)', () => {
  const stages = [
    { key: 'a', label: 'New Lead', count: 10 },
    { key: 'b', label: 'Contacted', count: 0 },
    { key: 'c', label: 'Replied', count: 0 }
  ]
  it('shows step / overall conversion and "—" for a 0 denominator', () => {
    const w = mountWith(FunnelChart, { props: { stages, label: 'Sales funnel' } })
    const rows = w.findAll('.fn-row')
    expect(rows[0].text()).toContain('entry stage')
    expect(rows[1].attributes('aria-label')).toBe('Contacted: 0, 0.0% from previous stage, 0.0% from the first stage')
    expect(rows[2].attributes('aria-label')).toBe('Replied: 0, — from previous stage, 0.0% from the first stage')
  })
  it('rows are buttons that emit the stage; first stage 0 → EmptyState', async () => {
    const w = mountWith(FunnelChart, { props: { stages, label: 'F' } })
    await w.findAll('button.fn-row')[1].trigger('click')
    expect(w.emitted('select')?.[0][0]).toMatchObject({ key: 'b', index: 1 })
    const e = mountWith(FunnelChart, { props: { stages: stages.map((s) => ({ ...s, count: 0 })), label: 'F', emptyText: 'No leads in the funnel yet' } })
    expect(e.text()).toContain('No leads in the funnel yet')
  })
})

describe('ColumnChart (T06)', () => {
  const series = [
    { key: 'sent', label: 'Sent', color: '#2563EB' },
    { key: 'replied', label: 'Replied', color: '#16A34A' }
  ]
  it('draws grouped bars, an HTML legend and an aria summary', async () => {
    const w = mountWith(ColumnChart, { props: { buckets: [{ label: 'W1', values: { sent: 3, replied: 1 } }], series, label: 'Emails' } })
    await flushPromises()
    const option = charts[0].setOption.mock.calls[0][0] as { series: { type: string }[] }
    expect(option.series.map((s) => s.type)).toEqual(['bar', 'bar'])
    expect(w.findAll('.chart__legend li')).toHaveLength(2)
    expect(w.find('[role=img]').attributes('aria-label')).toBe('Emails: Sent 3, Replied 1')
  })
  it('no buckets → EmptyState', () => {
    expect(mountWith(ColumnChart, { props: { buckets: [], series, label: 'E', emptyText: 'Nothing sent' } }).text()).toContain('Nothing sent')
    expect(charts).toHaveLength(0)
  })
})
