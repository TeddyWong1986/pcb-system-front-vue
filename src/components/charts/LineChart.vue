<template>
  <div class="chart">
    <div v-if="isEmpty" class="chart__empty">
      <slot name="empty"><EmptyState :title="emptyText ?? t('common.ui.noData')" /></slot>
    </div>
    <div v-else class="chart__frame" role="img" :aria-label="summary">
      <div ref="el" class="chart__canvas" :style="{ height: `${height}px` }" aria-hidden="true" />
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Daily series with area fill (prototype Charts.line; ECharts line). Tooltip per day, auto-resize,
 * aria-label summary (total, days, peak). Empty series (or all zero when `emptyWhenZero`) → EmptyState
 * instead of empty axes. `unitKey` is a plural message ("{n} new company | {n} new companies").
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import EmptyState from '@/components/common/EmptyState.vue'
import { buildLineOption, lineSummary, type TrendPoint } from './options'
import { useEChart } from './useEChart'
import { useChartDates } from './chartFormat'

const props = withDefaults(
  defineProps<{
    points: TrendPoint[]
    /** Accessible chart name, e.g. "Lead acquisition trend". */
    label: string
    unitKey?: string
    color?: string
    height?: number
    emptyText?: string
    emptyWhenZero?: boolean
  }>(),
  { unitKey: 'common.chart.newCompanies', color: undefined, height: 240, emptyText: undefined, emptyWhenZero: true }
)

const { t } = useI18n()
const { formatDay, formatDayLong } = useChartDates()
const el = ref<HTMLElement | null>(null)

const stats = computed(() => lineSummary(props.points))
const isEmpty = computed(() => props.points.length === 0 || (props.emptyWhenZero && stats.value.total === 0))
const unit = (n: number): string => t(props.unitKey, n)

const summary = computed(() => {
  const s = stats.value
  return t('common.chart.summaryLine', {
    label: props.label,
    value: unit(s.total),
    days: s.days,
    peak: s.peak?.count ?? 0,
    date: s.peak ? formatDay(s.peak.date) : '—'
  })
})

const option = computed(() =>
  isEmpty.value
    ? null
    : buildLineOption({ points: props.points, color: props.color, formatDay, formatDayLong, formatValue: unit })
)

useEChart(el, option)
</script>

<style scoped src="./chart.css"></style>
