<template>
  <ul v-if="items.length" class="timeline">
    <li v-for="(item, i) in items" :key="item.id ?? i">
      <span class="timeline__dot" :class="item.tone ? `timeline__dot--${item.tone}` : ''" aria-hidden="true" />
      <div class="timeline__text">{{ item.text }}</div>
      <div class="timeline__meta">
        <time :datetime="isoOf(item.at)">{{ fmtDateTime(item.at) }}</time><template v-if="item.meta"> · {{ item.meta }}</template>
      </div>
    </li>
  </ul>
  <EmptyState v-else :title="emptyText ?? t('common.ui.timelineEmpty')" />
</template>

<script setup lang="ts">
/** Event timeline (prototype `UI.timeline`): text + time + optional meta + tone dot. Text only (no HTML). */
import { useI18n } from 'vue-i18n'
import { fmtDateTime } from '@/utils/format'
import EmptyState from './EmptyState.vue'
import type { TimelineItem } from './types'

defineProps<{
  items: TimelineItem[]
  emptyText?: string
}>()
const { t } = useI18n()

function isoOf(at: string | number | Date): string | undefined {
  const d = new Date(at)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}
</script>

<style scoped>
.timeline {
  list-style: none;
  margin: 0;
  padding: 0;
}
.timeline li {
  position: relative;
  padding: 0 0 16px 22px;
}
.timeline li::before {
  content: '';
  position: absolute;
  left: 5px;
  top: 14px;
  bottom: 0;
  width: 2px;
  background: var(--pcb-border);
}
.timeline li:last-child::before {
  display: none;
}
.timeline__dot {
  position: absolute;
  left: 0;
  top: 4px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid var(--pcb-primary);
  background: #fff;
}
.timeline__dot--success {
  border-color: var(--pcb-success);
}
.timeline__dot--warning {
  border-color: var(--pcb-warning);
}
.timeline__dot--danger {
  border-color: var(--pcb-danger);
}
.timeline__dot--info {
  border-color: var(--pcb-info);
}
.timeline__text {
  overflow-wrap: anywhere;
}
.timeline__meta {
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
</style>
