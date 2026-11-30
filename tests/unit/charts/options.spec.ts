import { describe, it, expect } from 'vitest'
import {
  buildBarRows,
  buildColumnOption,
  buildDonutOption,
  buildDonutRows,
  buildFunnelRows,
  buildLineOption,
  columnTotals,
  escapeHtml,
  isColumnEmpty,
  lineSummary,
  withAlpha,
  type TrendPoint
} from '@/components/charts/options'
import { chartDates } from '@/components/charts/chartFormat'

const points: TrendPoint[] = [
  { date: '2026-11-23T00:00:00', count: 1 },
  { date: '2026-11-24T00:00:00', count: 4 },
  { date: '2026-11-25T00:00:00', count: 0 }
]

type Rec = Record<string, unknown>
const seriesOf = (o: unknown): Rec[] => ((o as Rec).series as Rec[]) ?? []
const axis = (o: unknown, k: 'xAxis' | 'yAxis'): Rec => (o as Rec)[k] as Rec
const fmt = (o: unknown): ((p: unknown) => string) => ((o as Rec).tooltip as Rec).formatter as (p: unknown) => string

describe('charts/options — helpers (T06)', () => {
  it('escapes HTML for tooltips and builds rgba colours', () => {
    expect(escapeHtml('<img src=x onerror="a()">&')).toBe('&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;')
    expect(escapeHtml(null)).toBe('')
    expect(withAlpha('#2563EB', 0.22)).toBe('rgba(37, 99, 235, 0.22)')
    expect(withAlpha('red', 0.5)).toBe('red')
  })
  it('formats chart dates per locale; invalid → —', () => {
    expect(chartDates('en-US').formatDay('2026-11-25T10:00:00')).toBe('Nov 25')
    expect(chartDates('en-US').formatDayLong('2026-11-25T10:00:00')).toBe('Wed, Nov 25')
    expect(chartDates('en-US').formatDay('nope')).toBe('—')
  })
})

describe('LineChart option (T06)', () => {
  it('summarises total / days / peak', () => {
    expect(lineSummary(points)).toEqual({ total: 5, days: 3, peak: points[1] })
    expect(lineSummary([])).toEqual({ total: 0, days: 0, peak: null })
  })
  it('maps points to a category axis + one area line series; dots only ≤ 31 points', () => {
    const o = buildLineOption({ points, formatDay: (d) => d.slice(5, 10), formatDayLong: (d) => d, formatValue: (n) => `${n} x` })
    expect(axis(o, 'xAxis').data).toEqual(['11-23', '11-24', '11-25'])
    const s = seriesOf(o)
    expect(s).toHaveLength(1)
    expect(s[0].type).toBe('line')
    expect(s[0].data).toEqual([1, 4, 0])
    expect(s[0].showSymbol).toBe(true)
    expect(s[0].areaStyle).toBeTruthy()
    const many = Array.from({ length: 90 }, (_, i) => ({ date: `2026-01-${i}`, count: i }))
    expect(seriesOf(buildLineOption({ points: many, formatDay: String, formatDayLong: String, formatValue: String }))[0].showSymbol).toBe(false)
  })
  it('tooltip shows the long date and unit, escaped', () => {
    const o = buildLineOption({ points, formatDay: String, formatDayLong: () => '<b>Tue</b>', formatValue: (n) => `${n} new companies` })
    expect(fmt(o)([{ dataIndex: 1 }])).toBe('<b>&lt;b&gt;Tue&lt;/b&gt;</b><br>4 new companies')
    expect(fmt(o)([])).toBe('')
  })
})

describe('BarList rows (T06)', () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ key: `K${i}`, label: `L${i}`, count: 10 - i }))
  it('keeps the top N and folds the rest into "Other (n)" (not clickable)', () => {
    const rows = buildBarRows(items, 55, 7, (n) => `Other (${n})`)
    expect(rows).toHaveLength(8)
    expect(rows[7]).toMatchObject({ label: 'Other (3)', count: 3 + 2 + 1, other: true })
    expect(rows[0]).toMatchObject({ width: 100, share: '18.2%', other: false })
    expect(rows[6].width).toBe(40)
  })
  it('share is "—" when the total is 0 or unknown (never 0%)', () => {
    expect(buildBarRows(items.slice(0, 2), 0, 8, String).map((r) => r.share)).toEqual(['—', '—'])
    expect(buildBarRows(items.slice(0, 1), null, 8, String)[0].share).toBe('—')
    expect(buildBarRows([], 10, 8, String)).toEqual([])
  })
})

describe('DonutChart option (T06)', () => {
  const items = [
    { key: 'A', label: 'A Grade', count: 9, color: '#16A34A' },
    { key: 'UNKNOWN', label: 'Unknown', count: 0, color: '#D1D5DB', dashed: true }
  ]
  it('pie series uses the grade colours and skips 0 slices; shares use the total', () => {
    const data = seriesOf(buildDonutOption(items))[0].data as Rec[]
    expect(data).toEqual([{ name: 'A Grade', value: 9, itemStyle: { color: '#16A34A' } }])
    expect(seriesOf(buildDonutOption(items))[0].type).toBe('pie')
    expect(buildDonutRows(items, 9).map((r) => r.share)).toEqual(['100.0%', '0.0%'])
    expect(buildDonutRows(items, 0).map((r) => r.share)).toEqual(['—', '—'])
  })
  it('tooltip escapes the slice name', () => {
    expect(fmt(buildDonutOption(items))({ name: '<x>', value: 3 })).toBe('&lt;x&gt;: <b>3</b>')
  })
})

describe('FunnelChart rows (T06)', () => {
  it('step conversion from the previous stage and overall from the first', () => {
    const rows = buildFunnelRows([
      { key: 'a', label: 'New Lead', count: 80 },
      { key: 'b', label: 'Contacted', count: 40 },
      { key: 'c', label: 'Replied', count: 10 }
    ])
    expect(rows.map((r) => [r.step, r.overall])).toEqual([[null, null], ['50.0%', '50.0%'], ['25.0%', '12.5%']])
    expect(rows.map((r) => r.width)).toEqual([100, 50, 12.5])
  })
  it('a 0 denominator shows "—" (never 0% or NaN); widths stay ≥ 4%', () => {
    const rows = buildFunnelRows([
      { key: 'a', label: 'A', count: 10 },
      { key: 'b', label: 'B', count: 0 },
      { key: 'c', label: 'C', count: 0 }
    ])
    expect(rows[1].step).toBe('0.0%')
    expect(rows[2].step).toBe('—')
    expect(rows[2].width).toBe(4)
    const zero = buildFunnelRows([
      { key: 'a', label: 'A', count: 0 },
      { key: 'b', label: 'B', count: 0 }
    ])
    expect(zero[1]).toMatchObject({ step: '—', overall: '—', width: 4 })
  })
})

describe('ColumnChart option (T06)', () => {
  const series = [
    { key: 'sent', label: 'Sent', color: '#2563EB' },
    { key: 'replied', label: 'Replied', color: '#16A34A' }
  ]
  const buckets = [
    { label: 'W1', values: { sent: 3, replied: 1 } },
    { label: 'W2', values: { sent: 5, replied: null } }
  ]
  it('one bar series per key; unknown values stay gaps (null)', () => {
    const o = buildColumnOption(buckets, series)
    expect(axis(o, 'xAxis').data).toEqual(['W1', 'W2'])
    expect(seriesOf(o).map((s) => [s.type, s.name, s.data])).toEqual([
      ['bar', 'Sent', [3, 5]],
      ['bar', 'Replied', [1, null]]
    ])
    expect(columnTotals(buckets, series)).toEqual({ sent: 8, replied: 1 })
  })
  it('empty detection and escaped tooltip', () => {
    expect(isColumnEmpty([], series)).toBe(true)
    expect(isColumnEmpty([{ label: 'W', values: { sent: 0, replied: null } }], series)).toBe(true)
    expect(isColumnEmpty(buckets, series)).toBe(false)
    const o = buildColumnOption([{ label: '<W>', values: { sent: 1 } }], series.slice(0, 1))
    expect(fmt(o)([{ dataIndex: 0, seriesName: 'Sent', value: 1 }])).toBe('<b>&lt;W&gt;</b><br>Sent: <b>1</b>')
  })
})
