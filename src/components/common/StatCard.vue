<template>
  <div
    class="stat"
    :class="{ 'stat--clickable': clickable }"
    :role="clickable ? 'link' : undefined"
    :tabindex="clickable ? 0 : undefined"
    :aria-label="clickable ? ariaLabel : undefined"
    @click="activate"
    @keydown.enter.prevent="activate"
    @keydown.space.prevent="activate"
  >
    <div class="stat__head">
      <span class="stat__label">{{ label }}{{ hint ? ' ' : '' }}<span v-if="hint" class="stat__hint" :title="hint"><Info :size="14" aria-hidden="true" /><span class="sr-only">{{ hint }}</span></span></span>
      <span v-if="icon" class="stat__icon" aria-hidden="true"><component :is="icon" :size="18" /></span>
    </div> <div class="stat__value">
      <span v-if="na !== undefined" class="stat__na">{{ t('common.ui.notApplicable') }}</span>
      <template v-else>{{ displayValue }}</template>
    </div> <span v-if="na !== undefined" class="stat__sub">{{ ' ' }}{{ na }}</span>
    <template v-else>
      <span v-if="delta === null" class="stat__delta" :title="t('common.ui.statNoBaselineHint')">{{ t('common.ui.statNoBaseline') }}</span>
      <span v-else-if="delta !== undefined" class="stat__delta" :class="delta >= 0 ? 'stat__delta--up' : 'stat__delta--down'"><component :is="delta >= 0 ? TrendingUp : TrendingDown" :size="14" aria-hidden="true" />{{ deltaText }}</span>
      <span v-if="sub" class="stat__sub">{{ ' ' }}{{ sub }}</span>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * Metric card (prototype components.js `UI.statCard`).
 * - `delta`: number → "±x% vs prev. period"; `null` → "— vs prev. period" (no baseline, never a fake %);
 *   omitted → hidden.
 * - `na`: shows "N/A" instead of the value plus this explanation (e.g. Delivered without reliable events).
 * - `value` null / undefined → "—".
 * - `clickable`: role=link, Tab-focusable, Enter / Space emit `click`.
 */
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info, TrendingDown, TrendingUp } from 'lucide-vue-next'
import { DASH } from '@/utils/format'

const props = defineProps<{
  label: string
  value?: string | number | null
  delta?: number | null
  icon?: Component
  na?: string
  hint?: string
  sub?: string
  clickable?: boolean
}>()

const emit = defineEmits<{ click: [] }>()
const { t } = useI18n()

const displayValue = computed(() => {
  const v = props.value
  if (v === null || v === undefined || v === '') return DASH
  return typeof v === 'number' ? v.toLocaleString('en-US') : v
})

const deltaText = computed(() => {
  const d = props.delta
  if (d === null || d === undefined) return ''
  return d >= 0 ? t('common.ui.statDeltaUp', { value: d }) : t('common.ui.statDeltaDown', { value: d })
})

// Space-joined so the accessible name contains every visible text run verbatim
// (axe label-content-name-mismatch): label + value + delta + sub. The hint is excluded — it lives
// in a visually-hidden sr-only span (already announced) plus the title tooltip, so axe's visible-text
// check would flag it if it were part of the name.
const ariaLabel = computed(() => {
  const parts: string[] = [props.label]
  parts.push(props.na !== undefined ? t('common.ui.notApplicable') : displayValue.value)
  if (deltaText.value) parts.push(deltaText.value)
  if (props.sub) parts.push(props.sub)
  return parts.join(' ')
})

function activate(): void {
  if (props.clickable) emit('click')
}
</script>

<style scoped>
.stat {
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 16px 20px;
  min-width: 0;
}
.stat__head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.stat__label {
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1 1 auto;
}
.stat__hint {
  display: inline-flex;
  flex: none;
  color: var(--pcb-text-muted);
}
.stat__icon {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  background: var(--pcb-primary-50);
  color: var(--pcb-primary);
  margin-left: auto;
  flex: none;
}
.stat__value {
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
}
.stat__na {
  font-size: 18px;
  color: var(--pcb-text-secondary);
}
.stat__delta {
  font-size: 12px;
  color: var(--pcb-text-secondary);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.stat__delta--up {
  color: #15803d;
}
.stat__delta--down {
  color: var(--pcb-danger);
}
.stat__sub {
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
}
.stat--clickable {
  cursor: pointer;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.stat--clickable:hover,
.stat--clickable:focus-visible {
  border-color: #bfdbfe;
  box-shadow: 0 0 0 3px var(--pcb-primary-50);
  outline: none;
}
</style>
