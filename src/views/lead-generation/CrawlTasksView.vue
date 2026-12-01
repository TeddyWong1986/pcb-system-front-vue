<template>
  <div class="ct">
    <PageHeader :title="t('leadgen.tasks.title')" :subtitle="t('leadgen.tasks.subtitle')">
      <template #actions>
        <el-button type="primary" @click="go('/lead-generation/search')">
          <Search :size="14" aria-hidden="true" /> {{ t('leadgen.history.newSearch') }}
        </el-button>
      </template>
    </PageHeader>

    <div class="ct-stats">
      <StatCard :label="t('leadgen.tasks.statTotal')" :value="stats?.total ?? null" :icon="ListIcons.List" :sub="t('leadgen.tasks.statTotalSub')" clickable @click="setStatus('')" />
      <StatCard :label="t('leadgen.tasks.statRunning')" :value="stats ? stats.running + stats.pending : null" :icon="Clock" :sub="pendingSub" clickable @click="setStatus('RUNNING')" />
      <StatCard :label="t('leadgen.tasks.statCompleted')" :value="stats?.completed ?? null" :icon="CircleCheck" :sub="partialSub" clickable @click="setStatus('COMPLETED')" />
      <StatCard :label="t('leadgen.tasks.statFailed')" :value="stats?.failed ?? null" :icon="TriangleAlert" :sub="t('leadgen.tasks.statFailedSub')" clickable @click="setStatus('FAILED')" />
      <StatCard :label="t('leadgen.tasks.statCancelled')" :value="stats?.cancelled ?? null" :icon="CircleSlash" :sub="t('leadgen.tasks.statCancelledSub')" clickable @click="setStatus('CANCELLED')" />
    </div>

    <section class="card">
      <div class="card-body">
        <FilterPanel v-model="filterValues" :fields="fields" :label="t('leadgen.tasks.filters')" @search="applyFilters" />
        <p class="muted small auto-note">
          <component :is="runningOnPage ? RefreshCw : CircleCheck" :size="13" aria-hidden="true" />
          {{ autoNote }}
        </p>
        <DataTable
          :table="table"
          :columns="columns"
          :caption="t('leadgen.tasks.title')"
          :empty-text="t('leadgen.tasks.empty')"
          row-key="id"
        >
          <template #cell-id="{ row }">
            <button type="button" class="mono task-link" :aria-label="t('leadgen.tasks.detailsAria', { id: row.id })" @click="openDetailsById(row.id)">
              {{ row.id }}
            </button>
            <div class="small"><RouterLink class="mono sub-link" :to="`/lead-generation/search?search=${row.searchId}`">{{ row.searchId }}</RouterLink></div>
          </template>
          <template #cell-source="{ row }">
            <span class="src-tag"><component :is="iconOf(row.source)" :size="12" aria-hidden="true" /> {{ row.sourceName }}</span>
          </template>
          <template #cell-keyword="{ row }">
            <span class="ellipsis" :title="row.keyword">{{ row.keyword }}</span>
          </template>
          <template #cell-progress="{ row }"><TaskProgress :task="row" /></template>
          <template #cell-stored="{ row }">
            <b>{{ fmtNumber(row.stored) }}</b>
            <div class="muted small">{{ t('leadgen.tasks.collectedSub', { dup: row.duplicates, failed: row.failed }) }}</div>
          </template>
          <template #cell-startedAt="{ row }"><span class="small">{{ fmtDateTime(row.startedAt) }}</span></template>
          <template #cell-duration="{ row }">{{ dur(row.startedAt, row.finishedAt) }}</template>
          <template #cell-status="{ row }">
            <StatusTag :value="row.status" :options="CRAWL_STATUS_OPTIONS" />
            <span v-if="row.attempt > 1" class="muted small">#{{ row.attempt }}</span>
            <div v-if="row.cancelRequested && isRunning(row)"><StatusTag :value="null" :label="t('leadgen.task.cancelRequested')" tone="warning" /></div>
            <div v-if="row.error" class="task-error ellipsis" :title="row.error">{{ row.error }}</div>
          </template>
          <template #cell-actions="{ row }">
            <el-button link size="small" @click="openDetailsById(row.id)">{{ t('leadgen.common.details') }}</el-button>
            <el-button v-if="row.status === 'FAILED' || row.status === 'PARTIAL_SUCCESS'" link size="small" type="primary" @click="onRetry(row)">
              {{ t('common.ui.retry') }}
            </el-button>
            <el-button v-if="isRunning(row) && !row.cancelRequested" link size="small" type="danger" @click="onCancel(row)">
              {{ t('leadgen.common.cancel') }}
            </el-button>
            <el-button link size="small" @click="openLogsById(row.id)">{{ t('leadgen.common.logs') }}</el-button>
          </template>
        </DataTable>
      </div>
    </section>

    <TaskDetailDrawer v-model="detailOpen" :task-id="detailId" @changed="onChanged" @logs="openLogsById" />
    <TaskLogsDrawer v-model="logsOpen" :task-id="logsId" />
  </div>
</template>

<script setup lang="ts">
/**
 * Crawl Tasks (T08; prototype pages-leadgen.js `crawlTasks`): stat cards filter the table,
 * silent auto-refresh every 1.5 s while tasks on this page are running (paused on hidden tabs),
 * progress comes from real task counters, Retry keeps history, Cancel is cooperative.
 */
import { computed, onActivated, onDeactivated, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { CircleCheck, CircleSlash, Clock, List, RefreshCw, Search, TriangleAlert, Building2, CalendarDays, FileText, Link, Users } from 'lucide-vue-next'
import type { Component } from 'vue'
import PageHeader from '@/components/common/PageHeader.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import DataTable from '@/components/common/DataTable.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import TaskProgress from '@/components/leadgen/TaskProgress.vue'
import TaskDetailDrawer from '@/components/leadgen/TaskDetailDrawer.vue'
import TaskLogsDrawer from '@/components/leadgen/TaskLogsDrawer.vue'
import { useTable, type UseTable } from '@/composables/useTable'
import { useQuerySync } from '@/composables/useQuerySync'
import { usePolling } from '@/composables/usePolling'
import { leadgenApi } from '@/api/modules/leadgen'
import { cancelTask, dur, isRunning, retryTask } from '@/components/leadgen/helpers'
import { CRAWL_STATUS_OPTIONS, SOURCE_TYPE_OPTIONS } from '@/utils/constants'
import { fmtDateTime, fmtNumber } from '@/utils/format'
import type { TableColumn, FilterField, FilterValues } from '@/components/common/types'
import type { CrawlTaskStats, CrawlTaskView } from '@/types'

const { t } = useI18n()
const router = useRouter()
function go(path: string): void {
  void router.push(path)
}

const { state } = useQuerySync({ keyword: '', source: '', status: '', search: '' })

const fields: FilterField[] = [
  { key: 'keyword', label: t('leadgen.tasks.fKeyword'), placeholder: t('leadgen.tasks.fKeywordHint') },
  {
    key: 'source',
    label: t('leadgen.searchStatus.source'),
    type: 'select',
    options: SOURCE_TYPE_OPTIONS.filter((o) => ['GOOGLE', 'CUSTOMS', 'LINKEDIN', 'WEBSITE', 'B2B', 'EXHIBITION'].includes(o.value)).map((o) => ({ value: o.value, label: t(o.labelKey) }))
  },
  {
    key: 'status',
    label: t('leadgen.history.fStatus'),
    type: 'select',
    options: (['PENDING', 'RUNNING', 'COMPLETED', 'PARTIAL_SUCCESS', 'FAILED', 'CANCELLED'] as const).map((s) => ({ value: s, label: t(`common.enums.crawlStatus.${s}`) }))
  },
  { key: 'search', label: t('leadgen.tasks.fSearch'), placeholder: t('leadgen.tasks.fSearchHint') }
]
const filterValues = ref<FilterValues>({})

function nonEmpty(v: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, val] of Object.entries(v)) if (val !== '') out[k] = val
  return out
}

const stats = ref<CrawlTaskStats | null>(null)
const table: UseTable<CrawlTaskView> = useTable(async (query) => {
  const res = await leadgenApi.listCrawlTasks(query)
  stats.value = res.stats
  return res
}, { params: nonEmpty(state) })

function applyFilters(values: FilterValues): void {
  Object.assign(state, values)
}

watch(state, (v) => void table.query(nonEmpty(v)))

const ListIcons = { List } as const

const runningOnPage = computed(() => table.rows.some(isRunning))
const pendingSub = computed(() => {
  const pending = stats.value?.pending ?? 0
  return pending ? t('leadgen.tasks.statPendingSub', { n: pending }) : t('leadgen.tasks.statRunningSub')
})
const partialSub = computed(() => {
  const partial = stats.value?.partial ?? 0
  return partial ? t('leadgen.tasks.statPartialSub', { n: partial }) : t('leadgen.tasks.statNoPartial')
})
const autoNote = computed(() =>
  runningOnPage.value
    ? t('leadgen.tasks.autoNoteRunning', { n: runningOnPage.value })
    : t('leadgen.tasks.autoNoteIdle')
)

function setStatus(status: string): void {
  state.status = status
}

// Silent refresh while tasks run; stops when none on the page are running anymore.
const poll = usePolling(
  async () => {
    await table.reload({ silent: true })
    return table.rows.some(isRunning)
  },
  { interval: 1500, immediate: false }
)

watch(runningOnPage, (running) => {
  if (running) poll.start()
  else poll.stop()
})

// keep-alive: stop polling off-screen, resume on return.
onDeactivated(() => poll.stop())
onActivated(() => {
  if (runningOnPage.value) poll.start()
  else void table.reload({ silent: true })
})

function onChanged(): void {
  if (runningOnPage.value) poll.start()
  void table.reload({ silent: true })
}

function onRetry(task: CrawlTaskView): void {
  void retryTask(task, onChanged)
}
function onCancel(task: CrawlTaskView): void {
  void cancelTask(task, onChanged)
}

const detailOpen = ref(false)
const detailId = ref('')
const logsOpen = ref(false)
const logsId = ref('')
function openDetailsById(id: string): void {
  detailId.value = id
  detailOpen.value = true
}
function openLogsById(id: string): void {
  logsId.value = id
  logsOpen.value = true
}

const columns: TableColumn[] = [
  { key: 'id', label: t('leadgen.tasks.colId'), sortable: true, nowrap: true },
  { key: 'source', label: t('leadgen.searchStatus.source'), sortable: true, nowrap: true },
  { key: 'keyword', label: t('leadgen.history.keyword'), sortable: true },
  { key: 'countryCode', label: t('leadgen.history.country') },
  { key: 'progress', label: t('leadgen.searchStatus.progress') },
  { key: 'stored', label: t('leadgen.tasks.colCollected'), sortable: true },
  { key: 'startedAt', label: t('leadgen.tasks.colStart'), sortable: true, nowrap: true },
  { key: 'duration', label: t('leadgen.tasks.duration') },
  { key: 'status', label: t('leadgen.searchStatus.status'), sortable: true },
  { key: 'actions', label: t('leadgen.common.actions'), align: 'right' }
]

const ICONS: Record<string, Component> = {
  GOOGLE: Search,
  CUSTOMS: FileText,
  LINKEDIN: Users,
  WEBSITE: Link,
  B2B: Building2,
  EXHIBITION: CalendarDays
}
const iconOf = (id: string): Component => ICONS[id] ?? Search
</script>

<style scoped>
.ct {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: hidden;
}
.ct-stats {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}
.card {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  overflow: hidden;
}
.card-body {
  padding: 16px 20px 20px;
}
.auto-note {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 12px 0 8px;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12.5px;
}
.task-link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--pcb-primary);
  cursor: pointer;
  font: inherit;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12.5px;
}
.task-link:hover {
  text-decoration: underline;
}
.sub-link {
  color: var(--pcb-text-secondary);
}
.src-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
  white-space: nowrap;
}
.ellipsis {
  display: inline-block;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}
.task-error {
  color: var(--pcb-danger);
  max-width: 180px;
  margin-top: 2px;
}
.muted {
  color: var(--pcb-text-secondary);
}
.small {
  font-size: 12px;
}
@media (max-width: 1100px) {
  .ct-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 560px) {
  .ct-stats {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
