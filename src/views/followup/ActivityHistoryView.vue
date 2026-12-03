<template>
  <section class="page">
    <header class="page__head">
      <div>
        <h1 class="page__title">{{ t('followup.history.title') }}</h1>
        <p class="page__sub">{{ t('followup.history.subtitle') }}</p>
      </div>
      <div class="page__btns">
        <el-button @click="exportOpen = true">
          <Download :size="15" aria-hidden="true" class="btn-icon" />{{ t('followup.history.export') }}
        </el-button>
      </div>
    </header>

    <StatusBar v-model="event" :items="eventItems" @change="onSearch" />

    <FilterPanel :fields="filterFields" v-model="filters" :label="t('followup.history.title')" @search="onSearch" @reset="onSearch" />

    <DataTable :table="table" :columns="columns" :caption="t('followup.history.title')" :empty-text="t('common.ui.emptyFiltered')">
      <template #cell-at="{ row }">{{ fmtDateTime(row.at) }}</template>
      <template #cell-company="{ row }">
        {{ row.companyName }}
        <div v-if="row.contactName" class="cellsub">{{ row.contactName }}</div>
      </template>
      <template #cell-type="{ row }">
        <button type="button" class="link" @click="openDrawer(row)">{{ row.type }}</button>
      </template>
      <template #cell-event="{ row }">
        <StatusTag :value="row.event" :options="eventOptions(row.event)" />
      </template>
      <template #cell-detail="{ row }">{{ row.detail ?? DASH }}</template>
      <template #cell-by="{ row }">{{ row.by }}</template>
    </DataTable>

    <TaskDrawer v-model="drawerOpen" :task="drawerTask" />

    <ExportDialog v-model="exportOpen" :columns="exportColumns" :filename="exportName" :get-rows="exportRows" />
  </section>
</template>

<script setup lang="ts">
/**
 * Follow-up Activity History (T14; prototype pages-followup.js `history`): event pills with counts,
 * keyword / plan-step / date-range filters (from after to is rejected), drawer per task, CSV export.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { Download } from 'lucide-vue-next'
import StatusBar from '@/components/common/StatusBar.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import DataTable from '@/components/common/DataTable.vue'
import ExportDialog from '@/components/common/ExportDialog.vue'
import TaskDrawer from '@/components/followup/TaskDrawer.vue'
import { useTable, type TableQuery } from '@/composables/useTable'
import { followupApi } from '@/api/modules/followup'
import { toApiError } from '@/api/errors'
import { DASH, fmtDateTime } from '@/utils/format'
import type { FollowupEventCounts, FollowupHistoryItem, FollowupTask } from '@/types'
import type { EnumOption, TagTone } from '@/utils/constants'
import type { FilterField, FilterValues, TableColumn, StatusBarItem } from '@/components/common/types'

const { t } = useI18n()

const event = ref('all')
const filters = ref<FilterValues>({})
const drawerOpen = ref(false)
const drawerTask = ref<FollowupTask | null>(null)
const exportOpen = ref(false)
const stats = ref<FollowupEventCounts | null>(null)

const table = useTable<FollowupHistoryItem>(async (q: TableQuery) => {
  const res = await followupApi.listHistory({ ...q, event: event.value === 'all' ? undefined : event.value, keyword: filters.value.keyword || undefined, ruleId: filters.value.ruleId || undefined, from: filters.value.from || undefined, to: filters.value.to || undefined })
  stats.value = res.counts
  return res
})
const eventItems = computed<StatusBarItem[]>(() => [
  { value: 'all', label: t('followup.history.evAll'), count: stats.value?.all },
  { value: 'created', label: t('followup.history.evCreated'), count: stats.value?.created },
  { value: 'completed', label: t('followup.history.evCompleted'), count: stats.value?.completed },
  { value: 'rescheduled', label: t('followup.history.evRescheduled'), count: stats.value?.rescheduled },
  { value: 'paused', label: t('followup.history.evPaused'), count: stats.value?.paused },
  { value: 'resumed', label: t('followup.history.evResumed'), count: stats.value?.resumed },
  { value: 'cancelled', label: t('followup.history.evCancelled'), count: stats.value?.cancelled },
  { value: 'auto', label: t('followup.history.evAuto'), count: stats.value?.auto }
])

const filterFields = computed<FilterField[]>(() => [
  { key: 'keyword', label: t('followup.history.filterKeyword'), type: 'text' },
  { key: 'ruleId', label: t('followup.history.filterRule'), type: 'text', placeholder: 'FR-1 · MANUAL' },
  { key: 'from', label: t('followup.history.filterFrom'), type: 'text', placeholder: 'YYYY-MM-DD' },
  { key: 'to', label: t('followup.history.filterTo'), type: 'text', placeholder: 'YYYY-MM-DD' }
])

const columns = computed<TableColumn[]>(() => [
  { key: 'at', label: t('followup.history.colTime'), width: '160px', sortable: true },
  { key: 'company', label: t('followup.history.colCompany') },
  { key: 'type', label: t('followup.history.colTask'), width: '170px' },
  { key: 'event', label: t('followup.history.colEvent'), width: '130px' },
  { key: 'detail', label: t('followup.history.colDetail') },
  { key: 'by', label: t('followup.history.colBy'), width: '150px' }
])

const exportColumns = [
  { key: 'at', label: 'Time' },
  { key: 'companyName', label: 'Company' },
  { key: 'contactName', label: 'Contact' },
  { key: 'taskId', label: 'Task ID' },
  { key: 'type', label: 'Task' },
  { key: 'event', label: 'Event' },
  { key: 'detail', label: 'Detail' },
  { key: 'by', label: 'By' }
]

const exportName = computed(() => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `followup-history-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
})

function eventOptions(ev: string): EnumOption<string>[] {
  const key = ev.startsWith('Auto') || ev.startsWith('自动') ? 'evAuto' : `ev${ev}`
  const label = t(`followup.history.${key}`)
  const tagType: TagTone = ev === 'AUTO' ? 'info' : ev === 'Cancelled' ? 'danger' : ev === 'Completed' ? 'success' : ev === 'Paused' ? 'warning' : 'neutral'
  return [{ value: ev, labelKey: label, tagType }]
}

function onSearch(): void {
  if (filters.value.from && filters.value.to && String(filters.value.from) > String(filters.value.to)) {
    ElMessage.error(t('followup.history.errFromTo'))
    return
  }
  void table.query({ ...filters.value })
}

async function openDrawer(row: FollowupHistoryItem): Promise<void> {
  // The history row is not a task view; fetch the full task before opening the drawer.
  try {
    drawerTask.value = await followupApi.getTask(row.taskId)
    drawerOpen.value = true
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  }
}

async function exportRows(): Promise<Record<string, unknown>[]> {
  try {
    const res = await followupApi.listHistory({ page: 1, size: 200, event: event.value === 'all' ? undefined : event.value, keyword: filters.value.keyword || undefined, ruleId: filters.value.ruleId || undefined, from: filters.value.from || undefined, to: filters.value.to || undefined })
    return res.records.map((r) => ({ ...r }))
  } catch (e) {
    ElMessage.error(toApiError(e).message)
    return []
  }
}
</script>
