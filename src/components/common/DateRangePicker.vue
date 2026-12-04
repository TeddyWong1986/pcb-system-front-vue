<template>
  <div class="daterange">
    <div class="seg" role="group" :aria-label="t('common.ui.dateRange')">
      <button
        v-for="p in options"
        :key="p.value"
        type="button"
        :class="{ 'seg--on': modelValue.preset === p.value }"
        :aria-pressed="modelValue.preset === p.value"
        @click="pick(p.value)"
      >
        {{ p.label }}
      </button>
    </div>
    <span v-if="modelValue.preset === CUSTOM" class="daterange__custom">
      <label class="sr-only" :for="`${uid}-from`">{{ t('common.ui.dateFrom') }}</label>
      <input :id="`${uid}-from`" v-model="from" type="date" class="daterange__input" :max="to || undefined" @change="apply" />
      <span aria-hidden="true">–</span>
      <label class="sr-only" :for="`${uid}-to`">{{ t('common.ui.dateTo') }}</label>
      <input :id="`${uid}-to`" v-model="to" type="date" class="daterange__input" :min="from || undefined" @change="apply" />
      <span v-if="orderError" class="daterange__error" role="alert">{{ t('common.ui.dateOrder') }}</span>
    </span>
  </div>
</template>

<script setup lang="ts">
/**
 * Date range (prototype `UI.dateRange`): presets (7 / 30 / 90 by default; T17 adds 365 / all) and
 * Custom. A custom range is emitted only when both dates are set and start ≤ end; otherwise an inline
 * error is shown and nothing is emitted.
 */
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DateRangeValue } from './types'
import { checkRange } from './dateRange'

const CUSTOM = 'custom'

const props = withDefaults(
  defineProps<{
    modelValue: DateRangeValue
    presets?: string[]
    allowCustom?: boolean
    /** Optional per-preset label override (e.g. `{ 365: '12 months' }` in the prototype). */
    labels?: Record<string, string>
  }>(),
  { presets: () => ['7', '30', '90'], allowCustom: true, labels: undefined }
)
const emit = defineEmits<{ 'update:modelValue': [value: DateRangeValue]; change: [value: DateRangeValue] }>()

const { t } = useI18n()
const uid = useId()
const from = ref(props.modelValue.from ?? '')
const to = ref(props.modelValue.to ?? '')
const orderError = ref(false)

watch(
  () => props.modelValue,
  (v) => {
    from.value = v.from ?? ''
    to.value = v.to ?? ''
  }
)

const options = computed(() => {
  const list = props.presets.map((p) => ({
    value: p,
    label: props.labels?.[p] ?? (p === 'all' ? t('common.ui.allTime') : t('common.ui.lastDays', { count: p }))
  }))
  if (props.allowCustom) list.push({ value: CUSTOM, label: t('common.ui.custom') })
  return list
})

function emitValue(value: DateRangeValue): void {
  emit('update:modelValue', value)
  emit('change', value)
}

function pick(value: string): void {
  orderError.value = false
  if (value === CUSTOM) {
    // Switching to Custom shows the date inputs; nothing is emitted until both dates are valid.
    emit('update:modelValue', { preset: CUSTOM, from: from.value || undefined, to: to.value || undefined })
    return
  }
  if (value !== props.modelValue.preset) emitValue({ preset: value })
}

function apply(): void {
  const check = checkRange(from.value, to.value)
  orderError.value = check === 'order'
  if (check === 'ok') emitValue({ preset: CUSTOM, from: from.value, to: to.value })
}
</script>

<style scoped>
.daterange {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
.seg {
  display: inline-flex;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: #fff;
  flex-wrap: wrap;
}
.seg button {
  border: 0;
  background: none;
  padding: 0 12px;
  height: 30px;
  cursor: pointer;
  font-size: 13px;
  color: var(--pcb-text-secondary);
}
.seg button + button {
  border-left: 1px solid var(--pcb-border);
}
.seg .seg--on {
  background: var(--pcb-primary-50);
  color: var(--pcb-primary);
  font-weight: 500;
}
.daterange__custom {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
}
.daterange__input {
  height: 30px;
  border: 1px solid #d1d5db;
  border-radius: var(--radius-sm);
  padding: 0 8px;
  background: #fff;
  width: 150px;
}
.daterange__error {
  font-size: 12px;
  color: var(--pcb-danger);
}
</style>
