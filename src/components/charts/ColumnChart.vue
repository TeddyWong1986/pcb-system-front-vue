<template>
  <div class="chart">
    <div v-if="isEmpty" class="chart__empty">
      <slot name="empty"><EmptyState :title="emptyText ?? t('common.ui.noData')" /></slot>
    </div>
    <template v-else>
      <div class="chart__frame" role="img" :aria-label="summary">
        <div ref="el" class="chart__canvas" :style="{ height: `${height}px` }" aria-hidden="true" />
      </div>
      <ul class="chart__legend" :aria-label="t('common.chart.legend')">
        <li v-for="s in series" :key="s.key">
          <span class="chart__key" :style="{ background: s.color }" aria-hidden="true" />{{ s.label }}
          <span class="sr-only">{{ totals[s.key] }}</span>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * Grouped column chart for Analytics (prototype pages-analytics.js `columns`; ECharts bar).
 * Unknown values are gaps (null), not zeros. No buckets / all zero → EmptyState.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import EmptyState from '@/components/common/EmptyState.vue'
import { buildColumnOption, columnTotals, isColumnEmpty, type ColumnBucket, type ColumnSeries } from './options'
import { useEChart } from './useEChart'

const props = withDefaults(
  defineProps<{
    buckets: ColumnBucket[]
    series: ColumnSeries[]
    label: string
    height?: number
    emptyText?: string
  }>(),
  { height: 240, emptyText: undefined }
)
const { t } = useI18n()
const el = ref<HTMLElement | null>(null)

const isEmpty = computed(() => isColumnEmpty(props.buckets, props.series))
const totals = computed(() => columnTotals(props.buckets, props.series))
const summary = computed(() =>
  t('common.chart.summaryList', {
    label: props.label,
    items: props.series.map((s) => `${s.label} ${totals.value[s.key]}`).join(', ')
  })
)
const option = computed(() => (isEmpty.value ? null : buildColumnOption(props.buckets, props.series)))

useEChart(el, option)
</script>

<style scoped src="./chart.css"></style>
