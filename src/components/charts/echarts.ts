/**
 * ECharts, tree-shaken (VUE-IMPLEMENTATION-TASKS T06): only the chart types and components the app
 * uses are registered, so the `echarts` chunk does not carry the full library.
 *
 *   charts:     line (LineChart), bar (ColumnChart), pie (DonutChart)
 *   components: grid, tooltip
 *   renderer:   SVG (crisp at any zoom, no canvas needed, smaller than canvas + SVG)
 *
 * BarList and FunnelChart are accessible HTML (buttons, keyboard), not ECharts — see their headers.
 * Legends are HTML too (keyboard + highlight linkage), so LegendComponent is not registered.
 * Anything not listed here will not render: add it here first.
 */
import { init, use, type ComposeOption, type EChartsType } from 'echarts/core'
import { BarChart, LineChart, PieChart, type BarSeriesOption, type LineSeriesOption, type PieSeriesOption } from 'echarts/charts'
import { GridComponent, TooltipComponent, type GridComponentOption, type TooltipComponentOption } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'

use([LineChart, BarChart, PieChart, GridComponent, TooltipComponent, SVGRenderer])

/** Option type limited to what is registered. */
export type ChartOption = ComposeOption<
  LineSeriesOption | BarSeriesOption | PieSeriesOption | GridComponentOption | TooltipComponentOption
>

export type ChartInstance = EChartsType

export function createChart(el: HTMLElement): ChartInstance {
  return init(el, null, { renderer: 'svg' })
}

/** Registered series types (documented in VUE-PROGRESS T06 and asserted by the bundle check). */
export const REGISTERED_SERIES = ['line', 'bar', 'pie'] as const
