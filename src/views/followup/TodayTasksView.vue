<template>
  <section class="page">
    <header class="page__head">
      <div>
        <h1 class="page__title">{{ t('followup.today.title') }}</h1>
        <p class="page__sub">{{ t('followup.today.subtitle') }}</p>
      </div>
      <div class="page__btns">
        <el-button type="primary" @click="newOpen = true">
          <Plus :size="15" aria-hidden="true" class="btn-icon" />{{ t('followup.newTask.title') }}
        </el-button>
      </div>
    </header>

    <div class="stats">
      <StatCard :label="t('followup.today.statDue')" :value="stats?.dueToday ?? null" :sub="t('followup.today.statDueSub', { n: stats?.completedToday ?? 0 })" clickable @activate="switchTo('today')" />
      <StatCard :label="t('followup.today.statOverdue')" :value="stats?.overdue ?? null" :sub="t('followup.today.statOverdueSub')" clickable @activate="goOverdue" />
      <StatCard :label="t('followup.today.statCompleted')" :value="stats?.completed7 ?? null" :sub="t('followup.today.statCompletedSub')" clickable @activate="switchTo('completed')" />
      <StatCard :label="t('followup.today.statPaused')" :value="stats?.paused ?? null" :sub="t('followup.today.statPausedSub')" clickable @activate="switchTo('paused')" />
    </div>

    <el-alert type="info" :closable="false" show-icon :title="t('followup.today.info')" class="page__alert" />

    <div class="seg" role="tablist" :aria-label="t('followup.today.viewCalendar')">
      <button role="tab" :aria-selected="mode === 'list'" class="seg__btn" :class="{ 'seg__btn--on': mode === 'list' }" @click="setMode('list')">{{ t('followup.today.tabList') }}</button>
      <button role="tab" :aria-selected="mode === 'calendar'" class="seg__btn" :class="{ 'seg__btn--on': mode === 'calendar' }" @click="setMode('calendar')">{{ t('followup.today.tabCalendar') }}</button>
    </div>

    <StatusBar v-model="view" :items="statusPills" @change="onView" />

    <el-input
      v-model="keyword"
      :placeholder="t('followup.today.searchPh')"
      clearable
      class="page__search"
      :aria-label="t('followup.today.searchPh')"
      @keyup.enter="onSearch"
      @clear="onSearch"
    />

    <template v-if="mode === 'list'">
      <DataTable
        :table="table"
        :columns="columns"
        :empty-text="t('common.ui.emptyFiltered')"
        :caption="t('followup.today.title')"
        selectable
        @selection-change="onSelection"
      >
        <template #bulk="{ selected, clear }">
          <el-button size="small" @click="bulkReschedule(selected, clear)">{{ t('followup.today.reschedule') }}</el-button>
          <el-button size="small" @click="bulkPause(selected, clear)">{{ t('followup.today.pause') }}</el-button>
        </template>
        <template #cell-company="{ row }">
          <RouterLink :to="`/crm/companies/${row.companyId}?tab=follow-up`" class="link">{{ row.companyName }}</RouterLink>
          <GradeTag v-if="row.companyGrade !== 'UNKNOWN'" :grade="row.companyGrade" />
          <div class="cellsub">{{ row.countryCode }}{{ row.companyArchived ? ' · ' + t('common.enums.leadStatus.ARCHIVED') : '' }}</div>
        </template>
        <template #cell-contact="{ row }">
          {{ row.contactName ?? DASH }}
          <div v-if="row.contactEmail" class="cellsub">{{ row.contactEmail }}</div>
        </template>
        <template #cell-type="{ row }">
          <button type="button" class="link taskbtn" @click="openDrawer(row)">
            {{ row.type }}
          </button>
          <StatusTag :value="row.kind" :options="FOLLOWUP_KIND_OPTIONS" />
        </template>
        <template #cell-dueAt="{ row }">
          {{ fmtDateTime(row.dueAt) }}
          <div class="cellsub" :class="{ 'cellsub--warn': row.display === 'OVERDUE' }">{{ relDay(row) }}</div>
        </template>
        <template #cell-completedAt="{ row }">
          <template v-if="view === 'completed'">{{ fmtDateTime(row.completedAt) }}</template>
          <template v-else>{{ DASH }}</template>
        </template>
        <template #cell-relatedEmail="{ row }">
          <template v-if="row.relatedEmail">
            <RouterLink :to="`/email/sent?job=${row.relatedEmail.id}`" class="link">{{ row.relatedEmail.subject ?? `#${row.relatedEmail.id}` }}</RouterLink>
            <div class="cellsub">{{ row.relatedEmail.status }}</div>
          </template>
          <template v-else>{{ DASH }}</template>
        </template>
        <template #cell-display="{ row }">
          <StatusTag :value="row.display" :options="FOLLOWUP_DISPLAY_OPTIONS" />
        </template>
        <template #cell-actions="{ row }">
          <el-button
            v-if="row.state === 'PENDING' && row.kind === 'EMAIL'"
            size="small"
            type="primary"
            :disabled="!row.canSend"
            :title="row.canSend ? undefined : row.contactEmail ? t('followup.today.sendDisabledArchived') : t('followup.today.sendDisabledNoEmail')"
            @click="sendEmail(row)"
          >{{ t('followup.today.sendEmail') }}</el-button>
          <el-button v-if="row.state === 'PENDING'" size="small" @click="openComplete(row)">{{ t('followup.today.done') }}</el-button>
          <el-button v-if="row.state === 'PAUSED'" size="small" type="primary" @click="resume(row)">{{ t('followup.today.resume') }}</el-button>
          <el-button v-if="row.state === 'PENDING' || row.state === 'PAUSED'" size="small" @click="openReschedule(row)">{{ t('followup.today.reschedule') }}</el-button>
          <el-button v-if="row.state === 'PENDING'" size="small" @click="openPause(row)">{{ t('followup.today.pause') }}</el-button>
          <el-button v-if="row.state === 'PENDING'" size="small" type="danger" @click="openCancel(row)">{{ t('followup.today.cancel') }}</el-button>
          <el-button v-if="row.state !== 'PENDING' && row.state !== 'PAUSED'" size="small" @click="openDrawer(row)">{{ t('followup.today.view') }}</el-button>
        </template>
      </DataTable>

      <section v-if="next7.length" class="next7" :aria-label="t('followup.today.next7')">
        <h2 class="next7__h">{{ t('followup.today.next7') }}</h2>
        <div v-for="g in next7" :key="g.day" class="next7__group">
          <p class="next7__day">{{ g.day }}</p>
          <p v-for="tk in g.tasks" :key="tk.id" class="next7__task">
            <button type="button" class="link" @click="openDrawer(tk)">{{ tk.companyName }}</button> — {{ tk.type }} · {{ fmtTimeOnly(tk.dueAt) }}
          </p>
        </div>
      </section>
    </template>

    <template v-else>
      <div class="cal" role="grid" :aria-label="t('followup.today.tabCalendar')">
        <header class="cal__head">
          <el-button size="small" :aria-label="t('followup.today.monthPrev')" @click="shiftMonth(-1)">‹</el-button>
          <strong>{{ monthLabel }}</strong>
          <el-button size="small" :aria-label="t('followup.today.monthNext')" @click="shiftMonth(1)">›</el-button>
        </header>
        <div class="cal__grid">
          <div v-for="d in weekHeads" :key="d" class="cal__wd">{{ d }}</div>
          <div v-for="(cell, i) in calendarCells" :key="i" class="cal__cell" :class="{ 'cal__cell--out': cell.out, 'cal__cell--today': cell.today }" role="gridcell">
            <button v-if="!cell.out" type="button" class="cal__day" @click="pickDay(cell)">
              <span class="cal__num">{{ cell.num }}</span>
              <span v-if="cell.data" class="cal__badges">
                <i v-if="cell.data.open" class="badge badge--open" :title="t('followup.today.calOpen', { n: cell.data.open })">{{ cell.data.open }}</i>
                <i v-if="cell.data.overdue" class="badge badge--over" :title="t('followup.today.calOverdue', { n: cell.data.overdue })">{{ cell.data.overdue }}</i>
                <i v-if="cell.data.completed" class="badge badge--done" :title="t('followup.today.calCompleted', { n: cell.data.completed })">{{ cell.data.completed }}</i>
                <i v-if="cell.data.paused" class="badge badge--pause" :title="t('followup.today.calPaused', { n: cell.data.paused })">{{ cell.data.paused }}</i>
              </span>
            </button>
          </div>
        </div>
      </div>
      <section v-if="dayPick" class="daylist">
        <h2 class="next7__h">{{ t('followup.today.dayTasks', { day: dayPick }) }}</h2>
        <DataTable :table="dayTable" :columns="columns.slice(0, 6)" :caption="t('followup.today.dayTasks', { day: dayPick })" />
        <el-button size="small" @click="dayPick = null">{{ t('followup.today.viewAll') }}</el-button>
      </section>
    </template>

    <TaskDrawer v-model="drawerOpen" :task="drawerTask" />
    <NewTaskDialog v-model="newOpen" :email-steps="rules" @created="onCreated" />
    <CompleteTaskDialog v-model="completeOpen" :task="activeTask" :next-rule="nextRuleOf(activeTask)" @done="onActionDone" />
    <RescheduleDialog v-model="rescheduleOpen" :task="activeTask" @done="onActionDone" />

    <el-dialog v-model="pauseOpen" :title="t('followup.pause.title', { id: activeTask?.id ?? '' })" width="min(480px, calc(100vw - 32px))" append-to-body>
      <el-input v-model="pauseReason" type="textarea" :rows="2" :placeholder="t('followup.pause.reason')" :aria-label="t('followup.pause.reason')" />
      <template #footer>
        <el-button @click="pauseOpen = false">{{ t('common.ui.cancel') }}</el-button>
        <el-button type="primary" :loading="busy" @click="submitPause">{{ t('common.ui.confirm') }}</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="cancelOpen" :title="t('followup.cancel.title', { id: activeTask?.id ?? '' })" width="min(480px, calc(100vw - 32px))" append-to-body>
      <p class="hint">{{ t('followup.cancel.detail') }}</p>
      <el-input v-model="cancelReason" type="textarea" :rows="2" :placeholder="t('followup.cancel.reason')" :aria-label="t('followup.cancel.reason')" />
      <template #footer>
        <el-button @click="cancelOpen = false">{{ t('common.ui.cancel') }}</el-button>
        <el-button type="danger" :loading="busy" @click="submitCancel">{{ t('followup.cancel.confirm') }}</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
/**
 * Today's Tasks (T14; prototype pages-followup.js `todayTasks`): stat cards (Due / Overdue /
 * Completed 7d / Paused), list ↔ calendar tabs (`?view=calendar&month=&date=`), status pills,
 * keyword search, table with Send / Done / Reschedule / Pause / Cancel, next-7-days groups and a
 * month calendar (TBD-26: day boundaries follow the browser time zone).
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Plus } from 'lucide-vue-next'
import StatCard from '@/components/common/StatCard.vue'
import StatusBar from '@/components/common/StatusBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import DataTable from '@/components/common/DataTable.vue'
import TaskDrawer from '@/components/followup/TaskDrawer.vue'
import NewTaskDialog from '@/components/followup/NewTaskDialog.vue'
import CompleteTaskDialog from '@/components/followup/CompleteTaskDialog.vue'
import RescheduleDialog from '@/components/followup/RescheduleDialog.vue'
import { useTable, type RowKey } from '@/composables/useTable'
import { useEmailComposer } from '@/composables/useEmailComposer'
import { followupApi } from '@/api/modules/followup'
import { toApiError } from '@/api/errors'
import { DASH, fmtDateTime, fmtTimeOnly } from '@/utils/format'
import { FOLLOWUP_DISPLAY_OPTIONS, FOLLOWUP_KIND_OPTIONS } from '@/utils/constants'
import type { FollowupCalendar, FollowupRule, FollowupStats, FollowupTask } from '@/types'
import type { StatusBarItem, TableColumn } from '@/components/common/types'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const composer = useEmailComposer()

const stats = ref<FollowupStats | null>(null)
const rules = ref<FollowupRule[]>([])
const next7 = ref<{ day: string; tasks: FollowupTask[] }[]>([])
const calendar = ref<FollowupCalendar | null>(null)
const view = ref('today')
const keyword = ref('')
const mode = ref<'list' | 'calendar'>((route.query.view as string) === 'calendar' ? 'calendar' : 'list')
const month = ref((route.query.month as string) || new Date().toISOString().slice(0, 7))
const dayPick = ref<string | null>((route.query.date as string) || null)
const newOpen = ref(false)
const drawerOpen = ref(false)
const completeOpen = ref(false)
const rescheduleOpen = ref(false)
const pauseOpen = ref(false)
const cancelOpen = ref(false)
const drawerTask = ref<FollowupTask | null>(null)
const activeTask = ref<FollowupTask | null>(null)
const pauseReason = ref('')
const cancelReason = ref('')
const busy = ref(false)

const table = useTable<FollowupTask>(async (q) => {
  const page = await followupApi.listTasks({ ...q, view: view.value || 'all', keyword: keyword.value || undefined })
  stats.value = page.stats
  void loadSide();
  return page
})

const dayTable = useTable<FollowupTask>(async (q) => {
  return followupApi.listTasks({ ...q, view: view.value || 'all', date: dayPick.value ?? undefined })
})

watch([month, dayPick, mode], async () => {
  if (mode.value === 'calendar') {
    try {
      calendar.value = await followupApi.getCalendar(month.value)
    } catch {
      calendar.value = null
    }
  }
  if (dayPick.value) void dayTable.query({ date: dayPick.value })
}, { immediate: true })

async function loadSide(): Promise<void> {
  try {
    const [todayPage, rulesRes] = await Promise.all([
      followupApi.listToday({ size: 200, page: 1 }),
      followupApi.listRules()
    ])
    rules.value = rulesRes.records
    const horizon = Date.now() + 7 * 86_400_000
    const groups = new Map<string, FollowupTask[]>()
    for (const tk of todayPage.records) {
      if (tk.state !== 'PENDING') continue
      if (tk.dueAt > horizon || tk.dueAt < new Date().setHours(0, 0, 0, 0)) continue
      const day = new Date(tk.dueAt)
      const key = day.toLocaleDateString(locale.value === 'zh-CN' ? 'zh-CN' : 'en-US', { weekday: 'short', month: 'short', day: 'numeric' })
      const list = groups.get(key) ?? []
      list.push(tk)
      groups.set(key, list)
    }
    next7.value = [...groups.entries()].map(([day, tasks]) => ({ day, tasks }))
  } catch {
    next7.value = []
  }
}

const statusPills = computed<StatusBarItem[]>(() => [
  { value: 'today', label: t('followup.today.statDue'), count: stats.value?.dueToday },
  { value: 'next7', label: t('followup.today.next7'), count: stats.value?.next7 },
  { value: 'paused', label: t('followup.today.statPaused'), count: stats.value?.paused },
  { value: 'completed', label: t('followup.today.statCompleted'), count: stats.value?.completed7 }
])

const columns = computed<TableColumn[]>(() => [
  { key: 'company', label: t('followup.today.colCompany') },
  { key: 'contact', label: t('followup.today.colContact') },
  { key: 'type', label: t('followup.today.colTask'), width: '170px' },
  { key: 'dueAt', label: t('followup.today.colDue'), width: '150px', sortable: true },
  ...(view.value === 'completed' ? [{ key: 'completedAt', label: t('followup.drawer.completedAt'), width: '150px' } as TableColumn] : []),
  { key: 'relatedEmail', label: t('followup.today.colRelated') },
  { key: 'display', label: t('followup.today.colStatus'), width: '110px' },
  { key: 'actions', label: t('followup.today.colActions'), width: '230px' }
])

const weekHeads = computed(() => {
  const fmt = new Intl.DateTimeFormat(locale.value === 'zh-CN' ? 'zh-CN' : 'en-US', { weekday: 'short' })
  // Monday-first (prototype calendar grid).
  return [1, 2, 3, 4, 5, 6, 0].map((d) => {
    const base = new Date(2024, 0, 7 + ((d + 6) % 7))
    return fmt.format(base)
  })
})

interface CalCell {
  out: boolean
  today: boolean
  num: number
  key?: string
  data?: FollowupCalendar['days'][string]
}

const calendarCells = computed<CalCell[]>(() => {
  const [y, m] = month.value.split('-').map(Number)
  const first = new Date(y, m - 1, 1)
  const start = new Date(first)
  start.setDate(1 - ((first.getDay() + 6) % 7))
  const cells: CalCell[] = []
  const todayKey = new Date().toISOString().slice(0, 10)
  for (let i = 0; i < 42; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const out = d.getMonth() !== m - 1
    cells.push({
      out,
      today: key === todayKey,
      num: d.getDate(),
      key,
      data: out ? undefined : calendar.value?.days[key]
    })
  }
  return cells
})

const monthLabel = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  return new Intl.DateTimeFormat(locale.value === 'zh-CN' ? 'zh-CN' : 'en-US', { year: 'numeric', month: 'long' }).format(new Date(y, m - 1, 1))
})

function shiftMonth(delta: number): void {
  const [y, m] = month.value.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  month.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  dayPick.value = null
}

function pickDay(cell: CalCell): void {
  if (cell.key) dayPick.value = cell.key
}

function setMode(m: 'list' | 'calendar'): void {
  mode.value = m
  void router.replace({ query: { ...route.query, view: m === 'calendar' ? 'calendar' : undefined } })
}

function switchTo(v: string): void {
  view.value = v
  void table.query({ view: v })
}

function goOverdue(): void {
  void router.push('/followup/overdue')
}

function onView(v: string): void {
  view.value = v
  void table.query({ view: v || 'all' })
}

function onSearch(): void {
  void table.query({ view: view.value || 'all', keyword: keyword.value || undefined })
}

function relDay(row: FollowupTask): string {
  if (row.display === 'OVERDUE') return t('followup.overdue.days', { n: row.overdueDays })
  if (row.display === 'DUE') return t('common.enums.followupDisplay.DUE')
  return ''
}

function openDrawer(row: FollowupTask): void {
  drawerTask.value = row
  drawerOpen.value = true
}

function sendEmail(row: FollowupTask): void {
  composer.open({
    companyId: row.companyId,
    contactId: row.contactId,
    followupTaskId: row.id,
    onSent: () => void table.reload({ silent: true })
  })
}

function nextRuleOf(task: FollowupTask | null): FollowupRule | null {
  if (!task || !task.ruleId) return null
  const current = rules.value.find((r) => r.id === task.ruleId)
  if (!current) return null
  const later = rules.value
    .filter((r) => r.enabled && r.kind === 'EMAIL' && r.delayDays > current.delayDays)
    .sort((a, b) => a.delayDays - b.delayDays)
  return later[0] ?? null
}

function openComplete(row: FollowupTask): void {
  activeTask.value = row
  completeOpen.value = true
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

function openCancel(row: FollowupTask): void {
  activeTask.value = row
  cancelReason.value = ''
  cancelOpen.value = true
}

async function resume(row: FollowupTask): Promise<void> {
  busy.value = true
  try {
    await followupApi.resumeTask(row.id)
    ElMessage.success(t('followup.resume.doneMsg', { id: row.id }))
    await table.reload()
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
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

async function submitCancel(): Promise<void> {
  if (!activeTask.value) return
  if (cancelReason.value.trim().length < 3) {
    ElMessage.error(t('followup.complete.errNote'))
    return
  }
  busy.value = true
  try {
    await followupApi.cancelTask(activeTask.value.id, { reason: cancelReason.value.trim() })
    ElMessage.success(t('followup.cancel.doneMsg', { id: activeTask.value.id }))
    cancelOpen.value = false
    await table.reload()
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
}

function onActionDone(): void {
  void table.reload()
}

function onCreated(): void {
  void table.reload()
}

function onSelection(_keys: RowKey[]): void {
  // Selection state lives in the table; bulk handlers read it on click.
}

async function bulkReschedule(keys: RowKey[], clear: () => void): Promise<void> {
  if (!keys.length) return
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  tomorrow.setHours(10, 0, 0, 0)
  busy.value = true
  try {
    const r = await followupApi.bulkAction({ ids: keys as number[], action: 'reschedule', dueAt: tomorrow.toISOString() })
    ElMessage.success(t('followup.bulk.doneMsg', { done: r.done, failed: r.failed.length }))
    r.failed.forEach((f) => ElMessage.warning(t('followup.bulk.failedDetail', { id: f.id, message: f.message })))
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
    const r = await followupApi.bulkAction({ ids: keys as number[], action: 'pause', reason: 'Bulk pause from the follow-up page' })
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

<style scoped>
.stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}
.seg {
  display: inline-flex;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  overflow: hidden;
  margin-bottom: 10px;
}
.seg__btn {
  border: 0;
  background: transparent;
  padding: 7px 18px;
  cursor: pointer;
  font: inherit;
}
.seg__btn--on {
  background: var(--el-color-primary);
  color: #fff;
}
.link {
  color: var(--el-color-primary);
  text-decoration: none;
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  cursor: pointer;
}
.link:hover {
  text-decoration: underline;
}
.taskbtn {
  text-align: left;
}
.cellsub {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.cellsub--warn {
  color: var(--el-color-danger);
}
.next7 {
  margin-top: 16px;
}
.next7__h {
  font-size: 15px;
  margin: 0 0 8px;
}
.next7__group {
  margin-bottom: 8px;
}
.next7__day {
  font-weight: 600;
  margin: 0 0 2px;
}
.next7__task {
  margin: 0 0 2px 12px;
  font-size: 13px;
}
.cal__head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}
.cal__grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
  max-width: 720px;
}
.cal__wd {
  text-align: center;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  padding: 4px 0;
}
.cal__cell {
  min-height: 64px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}
.cal__cell--out {
  opacity: 0.35;
}
.cal__cell--today {
  border-color: var(--el-color-primary);
}
.cal__day {
  width: 100%;
  height: 100%;
  border: 0;
  background: transparent;
  text-align: left;
  padding: 4px 6px;
  cursor: pointer;
  font: inherit;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.cal__num {
  font-size: 12px;
}
.cal__badges {
  display: flex;
  gap: 3px;
  flex-wrap: wrap;
}
.badge {
  font-style: normal;
  font-size: 11px;
  border-radius: 8px;
  padding: 0 6px;
}
.badge--open {
  background: var(--el-color-primary-light-8);
  color: var(--el-color-primary);
}
.badge--over {
  background: var(--el-color-danger-light-8);
  color: var(--el-color-danger);
}
.badge--done {
  background: var(--el-color-success-light-8);
  color: var(--el-color-success);
}
.badge--pause {
  background: var(--el-color-warning-light-8);
  color: var(--el-color-warning);
}
.hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin: 4px 0;
}
.daylist {
  margin-top: 12px;
}
</style>
