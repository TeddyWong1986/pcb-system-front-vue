<template>
  <div class="barlist">
    <slot v-if="isEmpty" name="empty"><EmptyState :title="emptyText ?? t('common.ui.noData')" /></slot>
    <ul v-else class="barlist__list" :aria-label="label">
      <li v-for="row in rows" :key="row.key">
        <component
          :is="isClickable(row) ? 'button' : 'div'"
          :type="isClickable(row) ? 'button' : undefined"
          class="bar-row"
          :class="{ 'bar-row--click': isClickable(row) }"
          :aria-label="rowLabel(row)"
          @click="isClickable(row) && emit('select', row)"
        >
          <span class="bar-row__label" :title="row.label">{{ row.label }}{{ ' ' }}</span>
          <span class="bar-row__track" aria-hidden="true">
            <i :style="{ width: `${row.width}%`, background: row.color ?? color }" />
          </span>
          <span class="bar-row__val" aria-hidden="true">
            {{ row.count.toLocaleString('en-US') }}<span v-if="showShare" class="bar-row__share"> · {{ row.share }}</span>
          </span>
        </component>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
/**
 * Ranked horizontal bars (prototype Charts.barList): Top N + "Other (n)", count + share of `total`
 * ("—" when the total is 0), click / Enter to drill down. Rendered as HTML, not ECharts: every row is
 * a real button (keyboard + screen reader), and no chart engine is needed for bars of text.
 * The "Other" row is never clickable; set `clickable` false for a read-only list, or pass
 * `isRowClickable` to exclude rows (e.g. the "OTHER" source).
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import EmptyState from '@/components/common/EmptyState.vue'
import { CHART_COLORS, buildBarRows, type BarItem, type BarRow } from './options'

const props = withDefaults(
  defineProps<{
    items: BarItem[]
    total: number | null
    /** Accessible list name. */
    label: string
    max?: number
    color?: string
    showShare?: boolean
    clickable?: boolean
    isRowClickable?: (row: BarRow) => boolean
    emptyText?: string
  }>(),
  { max: 8, color: CHART_COLORS.primary, showShare: true, clickable: true, isRowClickable: undefined, emptyText: undefined }
)
const emit = defineEmits<{ select: [row: BarRow] }>()
const { t } = useI18n()

const rows = computed(() => buildBarRows(props.items, props.total, props.max, (n) => t('common.chart.other', { count: n })))
const isEmpty = computed(() => props.items.length === 0 || props.items.every((i) => i.count === 0))

function isClickable(row: BarRow): boolean {
  return props.clickable && !row.other && (props.isRowClickable ? props.isRowClickable(row) : true)
}

function rowLabel(row: BarRow): string {
  return props.showShare
    ? t('common.chart.barRow', { label: row.label, count: row.count.toLocaleString('en-US'), share: row.share })
    : t('common.chart.barRowNoShare', { label: row.label, count: row.count.toLocaleString('en-US') })
}
</script>

<style scoped>
.barlist__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.bar-row {
  display: grid;
  grid-template-columns: minmax(90px, 32%) minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  width: 100%;
  padding: 5px 6px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  font: inherit;
  font-size: 13px;
  text-align: left;
  color: var(--pcb-text);
}
.bar-row--click {
  cursor: pointer;
}
.bar-row--click:hover,
.bar-row--click:focus-visible {
  background: #f9fafb;
}
.bar-row__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.bar-row__track {
  height: 8px;
  background: #f3f4f6;
  border-radius: 4px;
  overflow: hidden;
  min-width: 0;
}
.bar-row__track i {
  display: block;
  height: 100%;
  border-radius: 4px;
}
.bar-row__val {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  font-weight: 500;
}
.bar-row__share {
  color: var(--pcb-text-secondary);
  font-weight: 400;
}
@media (max-width: 640px) {
  .bar-row {
    grid-template-columns: minmax(70px, 34%) minmax(0, 1fr) auto;
  }
}
</style>
