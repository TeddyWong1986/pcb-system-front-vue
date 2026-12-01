<template>
  <div class="tprog">
    <div class="tprog__bar" role="progressbar" :aria-valuenow="numericValue" aria-valuemin="0" aria-valuemax="100" :aria-label="ariaLabel">
      <i v-if="indeterminate" class="tprog__indet" />
      <i v-else :style="{ width: `${numericValue}%`, background: barColor }" />
    </div>
    <div class="tprog__note muted small">{{ note }}</div>
  </div>
</template>

<script setup lang="ts">
/**
 * Crawl-task progress (prototype pages-leadgen.js `progressCell`):
 * - PENDING → 0% bar + "Queued".
 * - The source cannot report a total (`knowsTotal: false`) → indeterminate bar + found count,
 *   never a fabricated percentage (UI-PAGE-MAP conflict note).
 * - Known total → percent + "{found} / {target} reported by source"; FAILED red, CANCELLED grey,
 *   PARTIAL_SUCCESS amber.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CrawlTaskView } from '@/types'

const props = defineProps<{ task: CrawlTaskView }>()
const { t } = useI18n()

const indeterminate = computed(() => props.task.status !== 'PENDING' && props.task.progress === null)
const numericValue = computed(() =>
  props.task.status === 'PENDING' ? 0 : props.task.progress === null ? 100 : props.task.progress
)

const barColor = computed(() => {
  if (props.task.status === 'FAILED') return 'var(--pcb-danger)'
  if (props.task.status === 'CANCELLED') return '#9CA3AF'
  if (props.task.status === 'PARTIAL_SUCCESS') return 'var(--pcb-warning)'
  return undefined
})

const note = computed(() => {
  const task = props.task
  if (task.status === 'PENDING') return t('leadgen.progress.queued')
  if (task.progress === null) return t('leadgen.progress.unknownTotal', { found: task.found })
  return t('leadgen.progress.knownTotal', { progress: task.progress, found: task.found, target: task.target })
})

const ariaLabel = computed(() => {
  const task = props.task
  if (task.status === 'PENDING') return t('leadgen.progress.queued')
  if (task.progress === null) return t('leadgen.progress.unknownTotal', { found: task.found })
  return `${task.progress}%`
})
</script>

<style scoped>
.tprog {
  min-width: 150px;
}
.tprog__bar {
  height: 6px;
  border-radius: 4px;
  background: #e5e7eb;
  overflow: hidden;
}
.tprog__bar i {
  display: block;
  height: 100%;
  background: var(--pcb-primary);
  border-radius: 4px;
  transition: width 0.3s;
}
.tprog__indet {
  width: 35%;
  animation: tprog-slide 1.1s ease-in-out infinite;
}
@keyframes tprog-slide {
  0% {
    margin-left: -35%;
  }
  100% {
    margin-left: 100%;
  }
}
.tprog__note {
  margin-top: 4px;
}
.muted {
  color: var(--pcb-text-secondary);
}
.small {
  font-size: 12px;
}
</style>
