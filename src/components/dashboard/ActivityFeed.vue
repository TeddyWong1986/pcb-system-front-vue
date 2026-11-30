<script setup lang="ts">
/**
 * ActivityFeed — recent business activity list (T07).
 * Displays up to 8 items from GET /activities.
 * Each item has: type ("company" | "email" | "reply" | "stop"), text, at (epoch ms), route.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Building2,
  Mail,
  MessageSquare,
  XCircle
} from 'lucide-vue-next'

export interface ActivityItem {
  type: string
  text: string
  at: number
  route: string
}

const props = defineProps<{
  items: ActivityItem[]
}>()

const emit = defineEmits<{
  (e: 'click', item: ActivityItem): void
}>()

const { t, locale } = useI18n()

const iconMap: Record<string, typeof Building2> = {
  company: Building2,
  email: Mail,
  reply: MessageSquare,
  stop: XCircle
}

const colorMap: Record<string, string> = {
  company: 'var(--pcb-primary)',
  email: 'var(--pcb-success)',
  reply: 'var(--pcb-warning)',
  stop: 'var(--pcb-danger)'
}

function getIcon(type: string) {
  return iconMap[type] ?? Building2
}

function getColor(type: string): string {
  return colorMap[type] ?? 'var(--pcb-text-secondary)'
}

/** Relative time — compact, matches prototype `rel()`. */
function relTime(epochMs: number): string {
  const d0 = new Date()
  d0.setHours(0, 0, 0, 0)
  const diffDays = Math.round((new Date(epochMs).setHours(0, 0, 0, 0) - d0.getTime()) / 86_400_000)
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Tomorrow'
  if (diffDays === -1) return '1 day ago'
  if (diffDays < 0) return `${-diffDays} days ago`
  return `in ${diffDays} days`
}

function absTime(epochMs: number): string {
  return new Date(epochMs).toLocaleDateString(locale.value === 'zh-CN' ? 'zh-CN' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

const rows = computed(() => props.items.slice(0, 8))
</script>

<template>
  <ul class="activity-feed" role="list" :aria-label="t('dashboard.activitiesTitle')">
    <li v-for="item in rows" :key="`${item.type}-${item.at}-${item.text}`" class="activity-row">
      <button
        type="button"
        class="activity-btn"
        @click="emit('click', item)"
        :aria-label="`${item.text} (${absTime(item.at)})`"
      >
        <span class="activity-icon" :style="{ color: getColor(item.type) }" aria-hidden="true">
          <component :is="getIcon(item.type)" :size="16" />
        </span>
        <span class="activity-content">
          <span class="activity-text">{{ item.text }}</span>
          <span class="activity-time" :title="absTime(item.at)">{{ relTime(item.at) }}</span>
        </span>
      </button>
    </li>
  </ul>
</template>

<style scoped>
.activity-feed {
  list-style: none;
  margin: 0;
  padding: 0;
}

.activity-row + .activity-row {
  border-top: 1px solid var(--pcb-border);
}

.activity-btn {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: 10px 0;
  background: none;
  border: none;
  cursor: pointer;
  text-align: left;
  color: inherit;
  border-radius: var(--pcb-radius);
  transition: background 0.15s;
}

.activity-btn:hover,
.activity-btn:focus-visible {
  background: var(--pcb-bg-hover, #f8fafc);
  outline: 2px solid var(--pcb-primary);
  outline-offset: 2px;
}

.activity-icon {
  flex-shrink: 0;
  margin-top: 2px;
}

.activity-content {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.activity-text {
  flex: 1;
  font-size: 13px;
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--pcb-text);
}

.activity-time {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--pcb-text-secondary);
  white-space: nowrap;
}
</style>
