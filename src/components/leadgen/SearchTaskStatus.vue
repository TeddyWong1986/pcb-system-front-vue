<template>
  <section class="card">
    <div class="card-head">
      <div class="card-head__text">
        <h3 class="card-title">
          {{ t('leadgen.searchStatus.title') }}
          <span class="mono">{{ data.search.id }}</span>
          <StatusTag :value="data.search.status" :options="CRAWL_STATUS_OPTIONS" />
        </h3>
        <p class="card-sub muted">{{ criteriaSummary }}</p>
      </div>
      <div class="card-head__actions">
        <el-button size="small" @click="emit('openTasks')">
          <List :size="14" aria-hidden="true" class="btn-icon" /> {{ t('leadgen.searchStatus.openTasks') }}
        </el-button>
      </div>
    </div>
    <div class="card-body">
      <div class="table-wrap">
        <table class="dt" :aria-label="t('leadgen.searchStatus.title')">
          <thead>
            <tr>
              <th scope="col">{{ t('leadgen.searchStatus.source') }}</th>
              <th scope="col">{{ t('leadgen.searchStatus.task') }}</th>
              <th scope="col">{{ t('leadgen.searchStatus.status') }}</th>
              <th scope="col" style="width: 210px">{{ t('leadgen.searchStatus.progress') }}</th>
              <th scope="col">{{ t('leadgen.searchStatus.found') }}</th>
              <th scope="col">{{ t('leadgen.searchStatus.stored') }}</th>
              <th scope="col">{{ t('leadgen.searchStatus.duplicates') }}</th>
              <th scope="col">{{ t('leadgen.searchStatus.failed') }}</th>
              <th scope="col" class="dt-actions">{{ t('leadgen.common.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="task in data.tasks" :key="task.id">
              <td class="nowrap">
                <span class="src-tag"><component :is="iconOf(task.source)" :size="12" aria-hidden="true" /> {{ task.sourceName }}</span>
              </td>
              <td class="nowrap mono">
                {{ task.id }}
                <span v-if="task.attempt > 1" class="muted small">{{ t('leadgen.task.attemptN', { n: task.attempt }) }}</span>
              </td>
              <td>
                <StatusTag :value="task.status" :options="CRAWL_STATUS_OPTIONS" />
                <StatusTag v-if="task.cancelRequested && isRunning(task)" :value="null" :label="t('leadgen.task.cancelRequested')" tone="warning" />
                <div v-if="task.error" class="task-error small">{{ task.error }}</div>
              </td>
              <td><TaskProgress :task="task" /></td>
              <td>{{ task.found }}</td>
              <td>{{ task.stored }}</td>
              <td>{{ task.duplicates }}</td>
              <td>{{ task.failed }}</td>
              <td class="dt-actions">
                <el-button link size="small" @click="emit('details', task)">{{ t('leadgen.common.details') }}</el-button>
                <el-button link size="small" @click="emit('logs', task)">{{ t('leadgen.common.logs') }}</el-button>
                <el-button v-if="canRetry(task)" link size="small" type="primary" @click="onRetry(task)">{{ t('common.ui.retry') }}</el-button>
                <el-button v-if="isRunning(task) && !task.cancelRequested" link size="small" type="danger" @click="onCancel(task)">{{ t('leadgen.common.cancel') }}</el-button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * Task status strip of Global Search (prototype renderStatus): search id + aggregated status
 * (rule TBD-03), per-source task rows with progress from real task counters, and the per-task
 * Details / Logs / Retry / Cancel actions. Retry / Cancel are confirmed in helpers.ts.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { List, Search, FileText, Users, Link, Building2, CalendarDays } from 'lucide-vue-next'
import type { Component } from 'vue'
import StatusTag from '@/components/common/StatusTag.vue'
import TaskProgress from './TaskProgress.vue'
import { cancelTask, isRunning, retryTask } from './helpers'
import { CRAWL_STATUS_OPTIONS } from '@/utils/constants'
import type { CrawlTaskView, SearchWithTasks } from '@/types'

const props = defineProps<{ data: SearchWithTasks }>()
const emit = defineEmits<{
  openTasks: []
  details: [task: CrawlTaskView]
  logs: [task: CrawlTaskView]
  changed: []
}>()
const { t } = useI18n()

const ICONS: Record<string, Component> = {
  GOOGLE: Search,
  CUSTOMS: FileText,
  LINKEDIN: Users,
  WEBSITE: Link,
  B2B: Building2,
  EXHIBITION: CalendarDays
}
const iconOf = (id: string): Component => ICONS[id] ?? Search

const criteriaSummary = computed(() => {
  const s = props.data.search
  const bits: string[] = [s.keyword, s.countryName]
  if (s.region) bits.push(s.region)
  if (s.industry) bits.push(s.industry)
  bits.push(t('leadgen.criteria.limitLabel', { limit: s.limit }))
  if (s.filters.websiteRequired) bits.push(t('leadgen.criteria.websiteRequired'))
  if (s.filters.emailRequired) bits.push(t('leadgen.criteria.emailRequired'))
  return bits.join(' · ')
})

const canRetry = (task: CrawlTaskView): boolean => task.status === 'FAILED' || task.status === 'PARTIAL_SUCCESS'

function onRetry(task: CrawlTaskView): void {
  void retryTask(task, () => emit('changed'))
}
function onCancel(task: CrawlTaskView): void {
  void cancelTask(task, () => emit('changed'))
}
</script>

<style scoped>
.card {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  overflow: hidden;
}
.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 16px 20px 0;
}
.card-head__actions {
  display: flex;
  gap: 8px;
}
.card-title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.card-sub {
  margin: 0;
  font-size: 13px;
}
.card-body {
  padding: 12px 20px 20px;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12.5px;
}
.muted {
  color: var(--pcb-text-secondary);
}
.small {
  font-size: 12px;
}
.nowrap {
  white-space: nowrap;
}
.src-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
}
.task-error {
  color: var(--pcb-danger);
  max-width: 240px;
  margin-top: 2px;
  overflow-wrap: anywhere;
}
.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius-sm, 6px);
}
.dt {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  background: #fff;
}
.dt th {
  background: #f9fafb;
  text-align: left;
  font-weight: 500;
  color: var(--pcb-text-secondary);
  font-size: 12.5px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--pcb-border);
  white-space: nowrap;
}
.dt td {
  padding: 8px 10px;
  border-bottom: 1px solid #f3f4f6;
  vertical-align: top;
}
.dt tbody tr:last-child td {
  border-bottom: 0;
}
.dt-actions {
  text-align: right;
  white-space: nowrap;
}
.btn-icon {
  margin-right: 4px;
}
</style>
