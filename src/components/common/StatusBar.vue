<template>
  <div class="statusbar" role="group" :aria-label="label ?? t('common.ui.statusFilter')">
    <button
      v-for="item in items"
      :key="item.value"
      type="button"
      class="statusbar__pill"
      :class="{ 'statusbar__pill--on': item.value === modelValue }"
      :aria-pressed="item.value === modelValue"
      @click="select(item.value)"
    >
      {{ item.label }}<b>{{ item.count === null || item.count === undefined ? DASH : item.count.toLocaleString('en-US') }}</b>
    </button>
  </div>
</template>

<script setup lang="ts">
/**
 * Status filter pills with counts (prototype `.statusbar`, Phase 4). Use value '' for "All".
 * Count null / undefined → "—" (unknown, never 0).
 */
import { useI18n } from 'vue-i18n'
import { DASH } from '@/utils/format'
import type { StatusBarItem } from './types'

const props = defineProps<{
  items: StatusBarItem[]
  modelValue: string
  label?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string]; change: [value: string] }>()
const { t } = useI18n()

function select(value: string): void {
  if (value === props.modelValue) return
  emit('update:modelValue', value)
  emit('change', value)
}
</script>

<style scoped>
.statusbar {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 12px;
}
.statusbar__pill {
  border: 1px solid var(--pcb-border);
  background: #fff;
  border-radius: 16px;
  padding: 4px 12px;
  font-size: 12.5px;
  cursor: pointer;
  color: var(--pcb-text-secondary);
}
.statusbar__pill b {
  color: var(--pcb-text);
  font-weight: 600;
  margin-left: 4px;
  font-variant-numeric: tabular-nums;
}
.statusbar__pill:hover {
  border-color: #93c5fd;
}
.statusbar__pill--on {
  background: var(--pcb-primary);
  border-color: var(--pcb-primary);
  color: #fff;
}
.statusbar__pill--on b {
  color: #fff;
}
</style>
