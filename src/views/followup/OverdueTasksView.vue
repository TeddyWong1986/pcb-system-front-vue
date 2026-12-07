<template>
  <section class="page">
    <header class="page__head">
      <div>
        <h1 class="page__title">{{ t('followup.overdue.title') }}</h1>
        <p class="page__sub">{{ t('followup.overdue.subtitle') }}</p>
      </div>
    </header>

    <FilterPanel :fields="filterFields" v-model="filters" :label="t('followup.overdue.title')" @search="onSearch" @reset="onSearch" />

    <DataTable :table="table" :columns="columns" :caption="t('followup.overdue.title')" selectable :empty-text="t('common.ui.emptyFiltered')">
      <template #bulk="{ selected, clear }">
        <el-button size="small" @click="bulkReschedule(selected, clear)">{{ t('followup.overdue.bulkReschedule') }}</el-button>
        <el-button size="small" @click="bulkPause(selected, clear)">{{ t('followup.overdue.bulkPause') }}</el-button>
      </template>
      <template #cell-company="{ row }">
        <RouterLink :to="`/crm/companies/${row.companyId}?tab=follow-up`" class="link">{{ row.companyName }}</RouterLink>
        <GradeTag v-if="row.companyGrade !== 'UNKNOWN'" :grade="row.companyGrade" />
        <div class="cellsub">{{ row.countryCode }}</div>
      </template>
      <template #cell-contact="{ row }">{{ row.contactName ?? DASH }}</template>
      <template #cell-type="{ row }">
        <button type="button" class="link" @click="openDrawer(row)">{{ row.type }}</button>
        <StatusTag :value="row.kind" :options="FOLLOWUP_KIND_OPTIONS" />
      </template>
      <template #cell-dueAt="{ row }">
        {{ fmtDateTime(row.dueAt) }}
        <div class="cellsub" :class="{ 'cellsub--over': row.overdueDays > 7 }">{{ t('followup.overdue.days', { n: row.overdueDays }) }}</div>
      </template>
      <template #cell-overdueBucket="{ row }">
        <span :class="{ 'overbuck--hot': row.overdueDays > 7 }">{{ bucket(row) }}</span>
      </template>
      <template #cell-display="{ row }">
        <StatusTag :value="row.display" :options="FOLLOWUP_DISPLAY_OPTIONS" />
      </template>
      <template #cell-actions="{ row }">
        <el-button size="small" @click="openReschedule(row)">{{ t('followup.today.reschedule') }}</el-button>
        <el-button size="small" @click="openPause(row)">{{ t('followup.today.pause') }}</el-button>
        <el-button size="small" @click="openDrawer(row)">{{ t('followup.today.view') }}</el-button>
      </template>
    </DataTable>

    <TaskDrawer v-model="drawerOpen" :task="drawerTask" />
    <RescheduleDialog v-model="rescheduleOpen" :task="activeTask" @done="onActionDone" />

    <el-dialog v-model="pauseOpen" :title="t('followup.pause.title', { id: activeTask?.id ?? '' })" width="min(480px, calc(100vw - 32px))" append-to-body>
      <el-input v-model="pauseReason" type="textarea" :rows="2" :placeholder="t('followup.pause.reason')" :aria-label="t('followup.pause.reason')" />
      <template #footer>
        <el-button @click="pauseOpen = false">{{ t('common.ui.cancel') }}</el-button>
        <el-button type="primary" :loading="busy" @click="submitPause">{{ t('common.ui.confirm') }}</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
/**
 * Overdue Tasks (T14; prototype pages-followup.js `overdue`): duration buckets (1-3 / 4-7 / 8-30 /
 * 31+ days), grade / country / keyword filters, bulk reschedule & pause. >7 days shows red.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import FilterPanel from '@/components/common/FilterPanel.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import DataTable from '@/components/common/DataTable.vue'
import TaskDrawer from '@/components/followup/TaskDrawer.vue'
import RescheduleDialog from '@/components/followup/RescheduleDialog.vue'
import { useTable, type RowKey } from '@/composables/useTable'
import { followupApi } from '@/api/modules/followup'
import { toApiError } from '@/api/errors'
import { DASH, fmtDate, fmtDateTime } from '@/utils/format'
import { LEAD_GRADES, FOLLOWUP_DISPLAY_OPTIONS, FOLLOWUP_KIND_OPTIONS } from '@/utils/constants'
import type { FollowupTask } from '@/types'
import type { FilterField, FilterValues, TableColumn } from '@/components/common/types'

const { t } = useI18n()

const drawerOpen = ref(false)
const rescheduleOpen = ref(false)
const pauseOpen = ref(false)
const drawerTask = ref<FollowupTask | null>(null)
const activeTask = ref<FollowupTask | null>(null)
const pauseReason = ref('')
const busy = ref(false)
const filters = ref<FilterValues>({})

const table = useTable<FollowupTask>(async (q) => {
  return followupApi.listOverdue({ ...q, view: 'open', overdue: filters.value.overdueDuration || undefined, grade: filters.value.grade || undefined, country: filters.value.country || undefined, keyword: filters.value.keyword || undefined })
})

const filterFields = computed<FilterField[]>(() => [
  {
    key: 'overdueDuration',
    label: t('followup.overdue.overdueDuration'),
    type: 'select',
    options: [
      { value: '1-3', label: t('followup.overdue.od1_3') },
      { value: '4-7', label: t('followup.overdue.od4_7') },
      { value: '8-30', label: t('followup.overdue.od8_30') },
      { value: '31+', label: t('followup.overdue.od31') }
    ]
  },
  { key: 'grade', label: t('followup.overdue.grade'), type: 'select', options: LEAD_GRADES.map((g) => ({ value: g, label: g })) },
  { key: 'country', label: t('followup.overdue.country'), type: 'text' },
  { key: 'keyword', label: t('followup.history.filterKeyword'), type: 'text' }
])

const columns = computed<TableColumn[]>(() => [
  { key: 'company', label: t('followup.today.colCompany') },
  { key: 'contact', label: t('followup.today.colContact') },
  { key: 'type', label: t('followup.today.colTask'), width: '170px' },
  { key: 'dueAt', label: t('followup.today.colDue'), width: '150px', sortable: true },
  { key: 'overdueBucket', label: t('followup.overdue.colOverdueBy'), width: '120px' },
  { key: 'display', label: t('followup.today.colStatus'), width: '110px' },
  { key: 'actions', label: t('followup.today.colActions'), width: '210px' }
])

function bucket(row: FollowupTask): string {
  const d = row.overdueDays
  if (d <= 3) return t('followup.overdue.od1_3')
  if (d <= 7) return t('followup.overdue.od4_7')
  if (d <= 30) return t('followup.overdue.od8_30')
  return t('followup.overdue.od31')
}

function onSearch(): void {
  void table.query({ ...filters.value })
}

function openDrawer(row: FollowupTask): void {
  drawerTask.value = row
  drawerOpen.value = true
}

function openReschedule(row: FollowupTask): void {
  activeTask.value = row
  rescheduleOpen.value = true
}

function openPause(row: FollowupTask): void {
  activeTask.value = row
  pauseReason.value = ''
  pauseOpen.value = true
}

function onActionDone(): void {
  void table.reload()
}

async function submitPause(): Promise<void> {
  if (!activeTask.value) return
  if (pauseReason.value.trim().length < 3) {
    ElMessage.error(t('followup.complete.errNote'))
    return
  }
  busy.value = true
  try {
    await followupApi.pauseTask(activeTask.value.id, { reason: pauseReason.value.trim() })
    ElMessage.success(t('followup.pause.doneMsg', { id: activeTask.value.id }))
    pauseOpen.value = false
    await table.reload()
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
}

async function bulkReschedule(keys: RowKey[], clear: () => void): Promise<void> {
  if (!keys.length) return
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  tomorrow.setHours(10, 0, 0, 0)
  busy.value = true
  try {
    const r = await followupApi.bulkAction({ ids: keys as number[], action: 'reschedule', dueAt: fmtDate(tomorrow) })
    ElMessage.success(t('followup.bulk.doneMsg', { done: r.done, failed: r.failed.length }))
    clear()
    await table.reload()
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
}

async function bulkPause(keys: RowKey[], clear: () => void): Promise<void> {
  if (!keys.length) return
  busy.value = true
  try {
    const r = await followupApi.bulkAction({ ids: keys as number[], action: 'pause', reason: 'Bulk pause from the overdue page' })
    ElMessage.success(t('followup.bulk.doneMsg', { done: r.done, failed: r.failed.length }))
    clear()
    await table.reload()
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
}
</script>
