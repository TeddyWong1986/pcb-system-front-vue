<template>
  <span v-if="isEmpty" class="raw raw--empty">{{ empty ?? DASH }}</span>
  <span v-else class="raw" :class="{ 'raw--inline': inline }" :title="inline ? text : undefined">{{ text }}</span>
</template>

<script setup lang="ts">
/**
 * Raw source value shown exactly as received (prototype `rawv()` / `.rawval`, Phase 4):
 * leading / trailing spaces stay visible (pre-wrap), never "cleaned" for display.
 * `inline` = single line with ellipsis (tables). null / undefined → "—" (or `empty`).
 * Rendered as text — never as HTML.
 */
import { computed } from 'vue'
import { DASH } from '@/utils/format'

const props = defineProps<{
  value: unknown
  inline?: boolean
  empty?: string
}>()

const isEmpty = computed(() => props.value === null || props.value === undefined)
const text = computed(() => {
  const v = props.value
  if (typeof v === 'string') return v
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
})
</script>

<style scoped>
.raw {
  font-family: var(--font-mono);
  font-size: 12px;
  background: #f3f4f6;
  border-radius: 3px;
  padding: 0 4px;
  white-space: pre-wrap;
  word-break: break-word;
}
.raw--inline {
  display: inline-block;
  max-width: 100%;
  white-space: pre;
  overflow: hidden;
  text-overflow: ellipsis;
  vertical-align: bottom;
}
.raw--empty {
  color: var(--pcb-text-secondary);
  background: none;
}
</style>
