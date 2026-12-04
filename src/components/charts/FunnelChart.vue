<template>
  <div class="funnel">
    <slot v-if="isEmpty" name="empty"><EmptyState :title="emptyText ?? t('common.ui.noData')" /></slot>
    <ol v-else class="funnel__list" :aria-label="label">
      <li v-for="row in rows" :key="row.key">
        <component
          :is="clickable ? 'button' : 'div'"
          :type="clickable ? 'button' : undefined"
          class="fn-row"
          :class="{ 'fn-row--click': clickable }"
          :aria-label="rowLabel(row)"
          @click="clickable && emit('select', row)"
        >
          <span class="fn-row__label">{{ row.label }}</span>{{ ' ' }}
          <span class="fn-row__track" aria-hidden="true">
            <i :style="{ width: `${row.width}%`, background: shade(row.index) }" />
          </span>{{ ' ' }}
          <b class="fn-row__val" aria-hidden="true">{{ row.count.toLocaleString('en-US') }}</b>{{ ' ' }}
          <span class="fn-row__conv" aria-hidden="true">
            <template v-if="row.step === null">
              <span class="fn-row__muted">{{ t('common.chart.entryStage') }}</span>
            </template>
            <template v-else>
              <span :title="t('common.chart.stepTitle')">↓ {{ row.step }}</span>{{ ' ' }}
              <span class="fn-row__muted" :title="t('common.chart.overallTitle')">{{ t('common.chart.overall', { rate: row.overall }) }}</span>
            </template>
          </span>
        </component>
      </li>
    </ol>
  </div>
</template>

<script setup lang="ts">
/**
 * Funnel (prototype Charts.funnel): stage counts with step conversion (from the previous stage) and
 * cumulative conversion (from the first stage). A 0 denominator shows "—", never 0%. Rendered as an
 * HTML ordered list of buttons (keyboard + screen reader) instead of an ECharts funnel.
 * Empty (no stages / first stage 0) → EmptyState.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import EmptyState from '@/components/common/EmptyState.vue'
import { buildFunnelRows, type FunnelRow, type FunnelStageInput } from './options'

const props = withDefaults(
  defineProps<{
    stages: FunnelStageInput[]
    label: string
    clickable?: boolean
    emptyText?: string
  }>(),
  { clickable: true, emptyText: undefined }
)
const emit = defineEmits<{ select: [row: FunnelRow] }>()
const { t } = useI18n()

const rows = computed(() => buildFunnelRows(props.stages))
const isEmpty = computed(() => props.stages.length === 0 || !props.stages[0].count)

const shade = (i: number): string => `rgba(37, 99, 235, ${Math.max(0.3, 1 - i * 0.08).toFixed(2)})`

function rowLabel(row: FunnelRow): string {
  const count = row.count.toLocaleString('en-US')
  if (row.step === null) return t('common.chart.funnelEntry', { label: row.label, count })
  // {overall} carries the full visible run ("累计 62.8%") so the accessible name matches the
  // rendered text (axe label-content-name-mismatch).
  return t('common.chart.funnelRow', {
    label: row.label,
    count,
    step: row.step,
    overall: t('common.chart.overall', { rate: row.overall })
  })
}
</script>

<style scoped>
.funnel__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.fn-row {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr) 56px 150px;
  gap: 10px;
  align-items: center;
  width: 100%;
  padding: 6px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  font: inherit;
  font-size: 13px;
  text-align: left;
  color: var(--pcb-text);
}
.fn-row--click {
  cursor: pointer;
}
.fn-row--click:hover,
.fn-row--click:focus-visible {
  background: #f9fafb;
}
.fn-row__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fn-row__track {
  height: 18px;
  background: #f3f4f6;
  border-radius: 4px;
  overflow: hidden;
}
.fn-row__track i {
  display: block;
  height: 100%;
  border-radius: 4px;
}
.fn-row__val {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.fn-row__conv {
  display: flex;
  gap: 8px;
  align-items: baseline;
  font-size: 12.5px;
  white-space: nowrap;
}
.fn-row__muted {
  color: var(--pcb-text-secondary);
  font-size: 12px;
}
@media (max-width: 640px) {
  .fn-row {
    grid-template-columns: 76px minmax(0, 1fr) 40px;
  }
  .fn-row__conv {
    grid-column: 2 / -1;
    font-size: 12px;
  }
}
</style>
