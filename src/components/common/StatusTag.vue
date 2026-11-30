<template>
  <span class="pcb-tag" :class="`pcb-tag--${tone}`">{{ text }}</span>
</template>

<script setup lang="ts">
/**
 * Status tag (prototype components.js `UI.statusTag`): one enum → tone mapping for every module.
 * With `options` (utils/constants EnumOption list) the tone and translated label come from there;
 * without, the prototype fallback is used (value with spaces, tone from STATUS_TONE_FALLBACK).
 * null / unknown → "—" neutral.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { STATUS_TONE_FALLBACK, findOption, type EnumOption, type TagTone } from '@/utils/constants'
import { DASH } from '@/utils/format'

const props = defineProps<{
  value: string | null | undefined
  options?: readonly EnumOption<string>[]
  /** Explicit label (overrides options / fallback). */
  label?: string
  /** Explicit tone (overrides options / fallback). */
  tone?: TagTone
}>()

const { t } = useI18n()
const option = computed(() => (props.options ? findOption(props.options, props.value) : undefined))

const tone = computed<TagTone>(() => {
  if (props.tone) return props.tone
  if (option.value) return option.value.tagType
  return (props.value && STATUS_TONE_FALLBACK[props.value]) || 'neutral'
})

const text = computed(() => {
  if (props.label) return props.label
  if (option.value) return t(option.value.labelKey)
  return props.value ? String(props.value).replace(/_/g, ' ') : DASH
})
</script>

<style scoped>
.pcb-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 500;
  border: 1px solid transparent;
  white-space: nowrap;
  max-width: 100%;
}
.pcb-tag--success {
  background: #dcfce7;
  color: #166534;
}
.pcb-tag--warning {
  background: #fef3c7;
  color: #92400e;
}
.pcb-tag--danger {
  background: #fee2e2;
  color: #991b1b;
}
.pcb-tag--info {
  background: #dbeafe;
  color: #1e40af;
}
.pcb-tag--neutral {
  background: #f3f4f6;
  color: #374151;
}
.pcb-tag--outline {
  border-color: var(--pcb-border);
  color: #4b5563;
  background: #fff;
}
@media (max-width: 640px) {
  .pcb-tag {
    white-space: normal;
    height: auto;
    min-height: 22px;
    overflow-wrap: anywhere;
  }
}
</style>
