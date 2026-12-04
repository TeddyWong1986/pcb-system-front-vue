<template>
  <div class="afb">
    <DateRangePicker
      :model-value="range"
      :presets="PRESETS"
      :labels="rangeLabels"
      @update:model-value="onRange"
    />
    <label v-for="f in fields" :key="f.key" class="afb__field">
      <span class="sr-only">{{ f.label }}</span>
      <el-select
        :model-value="values[f.key] ?? ''"
        :placeholder="f.placeholder ?? f.label"
        clearable
        class="afb__select"
        @update:model-value="(v: string | null) => onField(f.key, v ?? '')"
      >
        <el-option :label="t('common.ui.all')" value="" />
        <el-option v-for="o in f.options" :key="o.value" :label="o.label" :value="o.value" />
      </el-select>
    </label>
    <span class="afb__note small muted">{{ t('analytics.common.demoOnly') }}</span>
  </div>
</template>

<script setup lang="ts">
/**
 * Analytics filter bar (prototype pages-analytics.js `filterBar`): one period control
 * (7 / 30 / 90 / 365 / all / custom) plus the page's own selects, on a single row.
 * Custom ranges are validated by DateRangePicker — an invalid range is never emitted.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import DateRangePicker from '@/components/common/DateRangePicker.vue'
import type { DateRangeValue, FilterField, FilterValues } from '@/components/common/types'

const PRESETS = ['7', '30', '90', '365', 'all']

const props = defineProps<{
  range: DateRangeValue
  fields: FilterField[]
  values: FilterValues
}>()
const emit = defineEmits<{ change: [payload: { range: DateRangeValue; values: FilterValues }] }>()

const { t } = useI18n()

// Prototype labels: the 365-day preset reads "12 months".
const rangeLabels = computed<Record<string, string>>(() => ({ 365: t('analytics.common.last12Months') }))

function onRange(value: DateRangeValue): void {
  emit('change', { range: value, values: { ...props.values } })
}

function onField(key: string, value: string): void {
  const values: FilterValues = { ...props.values }
  if (value) values[key] = value
  else delete values[key]
  emit('change', { range: props.range, values })
}
</script>

<style scoped>
.afb {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
.afb__field {
  display: inline-flex;
  min-width: 0;
}
.afb__select {
  width: 160px;
}
.afb__note {
  margin-left: auto;
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-muted);
}
@media (max-width: 640px) {
  .afb__select {
    width: 100%;
  }
  .afb__field {
    flex: 1 1 160px;
  }
}
</style>
