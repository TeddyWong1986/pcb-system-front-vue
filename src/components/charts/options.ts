/**
 * Pure data → chart helpers (T06). No ECharts runtime import here, so they are cheap to unit-test.
 * Rules (VUE-IMPLEMENTATION-TASKS §1.4): shares and conversion rates with a 0 / unknown denominator
 * are "—" (utils/format fmtRate), never a fabricated 0%. Tooltip HTML is built from escaped text only.
 */
import type { ChartOption } from './echarts'
import { fmtRate } from '@/utils/format'

export const CHART_COLORS = {
  primary: '#2563EB',
  grid: '#EEF0F4',
  axis: '#9CA3AF',
  text: '#6B7280',
  other: '#9CA3AF'
} as const

/** Escape text for ECharts' HTML tooltip (series / category names come from data). */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** "#2563EB" + 0.22 → "rgba(37, 99, 235, 0.22)" (gradient stops). Non-hex input is returned as-is. */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

// ---------------------------------------------------------------- LineChart

export interface TrendPoint {
  /** ISO date / datetime. */
  date: string
  count: number
}

export interface LineSummary {
  total: number
  days: number
  /** null for an empty series. */
  peak: TrendPoint | null
}

export function lineSummary(points: TrendPoint[]): LineSummary {
  let peak: TrendPoint | null = null
  let total = 0
  for (const p of points) {
    total += p.count
    if (!peak || p.count > peak.count) peak = p
  }
  return { total, days: points.length, peak }
}

export interface LineOptionInput {
  points: TrendPoint[]
  color?: string
  /** "Nov 25" for the axis. */
  formatDay: (iso: string) => string
  /** "Tue, Nov 25" for the tooltip title. */
  formatDayLong: (iso: string) => string
  /** "3 new companies" for the tooltip value. */
  formatValue: (count: number) => string
}

/** Daily series with area fill (prototype Charts.line). Dots only for ≤ 31 points. */
export function buildLineOption(input: LineOptionInput): ChartOption {
  const color = input.color ?? CHART_COLORS.primary
  const { points } = input
  return {
    animation: false,
    grid: { left: 8, right: 12, top: 12, bottom: 4, containLabel: true },
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: { type: 'line', lineStyle: { color: CHART_COLORS.axis, type: 'dashed' } },
      formatter: (params: unknown) => {
        const first = Array.isArray(params) ? (params[0] as { dataIndex?: number } | undefined) : undefined
        const p = first && typeof first.dataIndex === 'number' ? points[first.dataIndex] : undefined
        if (!p) return ''
        return `<b>${escapeHtml(input.formatDayLong(p.date))}</b><br>${escapeHtml(input.formatValue(p.count))}`
      }
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: points.map((p) => input.formatDay(p.date)),
      axisLine: { lineStyle: { color: CHART_COLORS.grid } },
      axisTick: { show: false },
      axisLabel: { color: CHART_COLORS.text, fontSize: 11, hideOverlap: true }
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: CHART_COLORS.grid } },
      axisLabel: { color: CHART_COLORS.text, fontSize: 11 }
    },
    series: [
      {
        type: 'line',
        data: points.map((p) => p.count),
        smooth: false,
        showSymbol: points.length <= 31,
        symbolSize: 5,
        lineStyle: { color, width: 2 },
        itemStyle: { color },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: withAlpha(color, 0.22) },
              { offset: 1, color: withAlpha(color, 0) }
            ]
          }
        }
      }
    ]
  }
}

// ---------------------------------------------------------------- BarList

export interface BarItem {
  /** Stable key passed back on click (country code, source …). */
  key: string
  label: string
  count: number
  color?: string
}

export interface BarRow extends BarItem {
  /** Bar length relative to the largest row, 0–100. */
  width: number
  /** "34.9%" or "—" when the total is 0 / unknown. */
  share: string
  /** The aggregated "Other (n)" row — never clickable. */
  other: boolean
}

/** Top N + "Other (n)" (prototype Charts.barList). */
export function buildBarRows(items: BarItem[], total: number | null | undefined, max: number, otherLabel: (n: number) => string): BarRow[] {
  const limit = Math.max(1, Math.trunc(max))
  const shown = items.slice(0, limit)
  const rest = items.slice(limit)
  const restCount = rest.reduce((s, i) => s + i.count, 0)
  const all: (BarItem & { other: boolean })[] = shown.map((i) => ({ ...i, other: false }))
  if (rest.length) all.push({ key: '__other__', label: otherLabel(rest.length), count: restCount, color: CHART_COLORS.other, other: true })
  const top = Math.max(1, ...all.map((i) => i.count))
  return all.map((i) => ({ ...i, width: Math.round((i.count / top) * 1000) / 10, share: fmtRate(i.count, total) }))
}

// ---------------------------------------------------------------- DonutChart

export interface DonutItem {
  key: string
  label: string
  count: number
  color: string
  /** Dashed legend dot (Unknown grade). */
  dashed?: boolean
}

export interface DonutRow extends DonutItem {
  share: string
}

export function buildDonutRows(items: DonutItem[], total: number | null | undefined): DonutRow[] {
  return items.map((i) => ({ ...i, share: fmtRate(i.count, total) }))
}

export function buildDonutOption(items: DonutItem[]): ChartOption {
  return {
    animation: false,
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: (params: unknown) => {
        const p = params as { name?: unknown; value?: unknown; percent?: unknown }
        return `${escapeHtml(p.name)}: <b>${escapeHtml(p.value)}</b>`
      }
    },
    series: [
      {
        type: 'pie',
        radius: ['58%', '82%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: false,
        label: { show: false },
        labelLine: { show: false },
        emphasis: { scale: true, scaleSize: 4 },
        itemStyle: { borderColor: '#fff', borderWidth: 2 },
        data: items.filter((i) => i.count > 0).map((i) => ({ name: i.label, value: i.count, itemStyle: { color: i.color } }))
      }
    ]
  }
}

// ---------------------------------------------------------------- FunnelChart

export interface FunnelStageInput {
  key: string
  label: string
  count: number
}

export interface FunnelRow extends FunnelStageInput {
  index: number
  /** Width relative to the first stage, min 4% so the row stays visible. */
  width: number
  /** Conversion from the previous stage; null for the entry stage; "—" when the previous is 0. */
  step: string | null
  /** Conversion from the first stage; null for the entry stage; "—" when the first is 0. */
  overall: string | null
}

export function buildFunnelRows(stages: FunnelStageInput[]): FunnelRow[] {
  const top = stages[0]?.count ?? 0
  return stages.map((s, i) => ({
    ...s,
    index: i,
    width: top ? Math.max(4, Math.round((s.count / top) * 1000) / 10) : 4,
    step: i === 0 ? null : fmtRate(s.count, stages[i - 1].count),
    overall: i === 0 ? null : fmtRate(s.count, top)
  }))
}

// ---------------------------------------------------------------- ColumnChart

export interface ColumnSeries {
  key: string
  label: string
  color: string
}

export interface ColumnBucket {
  label: string
  values: Record<string, number | null | undefined>
}

/** Sum per series (for the aria summary and the legend); unknown values count as 0 only here. */
export function columnTotals(buckets: ColumnBucket[], series: ColumnSeries[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const s of series) out[s.key] = buckets.reduce((sum, b) => sum + (b.values[s.key] ?? 0), 0)
  return out
}

/** Grouped columns (prototype pages-analytics.js `columns`). Unknown values stay gaps (null), not 0. */
export function buildColumnOption(buckets: ColumnBucket[], series: ColumnSeries[]): ChartOption {
  return {
    animation: false,
    grid: { left: 8, right: 12, top: 12, bottom: 4, containLabel: true },
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? (params as { dataIndex?: number; seriesName?: unknown; value?: unknown }[]) : []
        const idx = list[0]?.dataIndex
        const title = typeof idx === 'number' ? buckets[idx]?.label : ''
        const rows = list.map((p) => `${escapeHtml(p.seriesName)}: <b>${escapeHtml(p.value ?? '—')}</b>`)
        return [`<b>${escapeHtml(title)}</b>`, ...rows].join('<br>')
      }
    },
    xAxis: {
      type: 'category',
      data: buckets.map((b) => b.label),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: CHART_COLORS.grid } },
      axisLabel: { color: CHART_COLORS.text, fontSize: 11, hideOverlap: true }
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: CHART_COLORS.grid } },
      axisLabel: { color: CHART_COLORS.text, fontSize: 11 }
    },
    series: series.map((s) => ({
      type: 'bar',
      name: s.label,
      data: buckets.map((b) => b.values[s.key] ?? null),
      itemStyle: { color: s.color, borderRadius: [2, 2, 0, 0] },
      barMaxWidth: 18
    }))
  }
}

/** True when there is nothing to draw (no buckets / every value 0 or unknown). */
export function isColumnEmpty(buckets: ColumnBucket[], series: ColumnSeries[]): boolean {
  return buckets.length === 0 || series.every((s) => buckets.every((b) => !b.values[s.key]))
}
