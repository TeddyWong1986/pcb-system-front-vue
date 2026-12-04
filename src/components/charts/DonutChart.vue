<template>
  <div class="donut">
    <slot v-if="isEmpty" name="empty"><EmptyState :title="emptyText ?? t('common.ui.noData')" /></slot>
    <div v-else class="donut__wrap">
      <div class="donut__chart" role="img" :aria-label="summary">
        <div ref="el" class="donut__canvas" aria-hidden="true" />
        <div class="donut__center" aria-hidden="true">
          <b>{{ (total ?? 0).toLocaleString('en-US') }}</b>
          <span>{{ centerLabel ?? t('common.chart.companies') }}</span>
        </div>
      </div>
      <ul class="donut__legend" :aria-label="t('common.chart.legend')">
        <li v-for="row in rows" :key="row.key">
          <button
            type="button"
            class="dl-item"
            :class="{ 'dl-item--dim': active !== null && active !== row.key }"
            :aria-label="t('common.chart.barRow', { label: row.label, count: row.count.toLocaleString('en-US'), share: row.share })"
            @mouseenter="highlight(row)"
            @mouseleave="highlight(null)"
            @focus="highlight(row)"
            @blur="highlight(null)"
            @click="emit('select', row)"
          >
            <span class="dl-item__dot" :class="{ 'dl-item__dot--dashed': row.dashed }" :style="{ background: row.color }" aria-hidden="true" />{{ ' ' }}
            <span class="dl-item__name">{{ row.label }}</span>{{ ' ' }}
            <b aria-hidden="true">{{ row.count.toLocaleString('en-US') }}</b>{{ ' ' }}
            <span class="dl-item__share" aria-hidden="true">{{ row.share }}</span>
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Donut with an HTML legend (prototype Charts.donut; ECharts pie). Grade colours come from the caller
 * (utils/constants GRADE_COLORS). Hover / focus on a legend item highlights its slice; clicking a
 * legend item or a slice emits `select` (drill-down). total 0 → EmptyState; shares with total 0 → "—".
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import EmptyState from '@/components/common/EmptyState.vue'
import { buildDonutOption, buildDonutRows, type DonutItem, type DonutRow } from './options'
import { useEChart } from './useEChart'

const props = withDefaults(
  defineProps<{
    items: DonutItem[]
    total: number | null
    /** Accessible chart name. */
    label: string
    centerLabel?: string
    emptyText?: string
  }>(),
  { centerLabel: undefined, emptyText: undefined }
)
const emit = defineEmits<{ select: [row: DonutRow] }>()
const { t } = useI18n()
const el = ref<HTMLElement | null>(null)
const active = ref<string | null>(null)

const rows = computed(() => buildDonutRows(props.items, props.total))
const isEmpty = computed(() => !props.total || props.items.every((i) => i.count === 0))
const summary = computed(() =>
  t('common.chart.summaryList', {
    label: props.label,
    items: rows.value.map((r) => `${r.label} ${r.count}`).join(', ')
  })
)
const option = computed(() => (isEmpty.value ? null : buildDonutOption(props.items)))

const { chart } = useEChart(el, option, {
  click: (params: unknown) => {
    const name = (params as { name?: unknown }).name
    const row = rows.value.find((r) => r.label === name)
    if (row) emit('select', row)
  }
})

function highlight(row: DonutRow | null): void {
  const c = chart.value
  if (c && active.value) c.dispatchAction({ type: 'downplay', seriesIndex: 0, name: rows.value.find((r) => r.key === active.value)?.label })
  active.value = row ? row.key : null
  if (c && row && row.count > 0) c.dispatchAction({ type: 'highlight', seriesIndex: 0, name: row.label })
}
</script>

<style scoped>
.donut__wrap {
  display: flex;
  align-items: center;
  gap: 20px;
  flex-wrap: wrap;
}
.donut__chart {
  position: relative;
  width: 168px;
  height: 168px;
  flex: none;
}
.donut__canvas {
  width: 168px;
  height: 168px;
}
.donut__center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.donut__center b {
  font-size: 22px;
  font-weight: 600;
}
.donut__center span {
  font-size: 11px;
  color: var(--pcb-text-secondary);
}
.donut__legend {
  list-style: none;
  margin: 0;
  padding: 0;
  flex: 1;
  min-width: 180px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dl-item {
  display: grid;
  grid-template-columns: 12px minmax(0, 1fr) auto 52px;
  gap: 8px;
  align-items: center;
  width: 100%;
  padding: 5px 6px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  color: var(--pcb-text);
}
.dl-item:hover,
.dl-item:focus-visible {
  background: #f9fafb;
}
.dl-item--dim {
  opacity: 0.55;
}
.dl-item__dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
.dl-item__dot--dashed {
  border: 1px dashed #9ca3af;
}
.dl-item__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dl-item b {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
.dl-item__share {
  font-size: 12px;
  color: var(--pcb-text-secondary);
  text-align: right;
}
</style>
