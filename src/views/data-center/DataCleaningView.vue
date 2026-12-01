<template>
  <div class="dc-page">
    <PageHeader :title="t('datacenter.cleaning.title')" :subtitle="t('datacenter.cleaning.subtitle')">
      <template #actions>
        <el-button :loading="exporting" @click="downloadFailures">
          <Download :size="14" aria-hidden="true" /> {{ t('datacenter.cleaning.downloadFailures') }}
        </el-button>
        <el-button type="primary" :loading="runningAll" :disabled="!pendingCount" @click="runAll">
          <Sparkles :size="14" aria-hidden="true" /> {{ t('datacenter.cleaning.runAll', { count: pendingCount }) }}
        </el-button>
      </template>
    </PageHeader>

    <div class="stats">
      <StatCard :label="t('datacenter.cleaning.statTotal')" :sub="t('datacenter.cleaning.statTotalSub')" :value="stats?.total ?? null" clickable @click="setTab('ALL')" />
      <StatCard :label="t('datacenter.cleaning.statPending')" :sub="t('datacenter.cleaning.statPendingSub')" :value="stats?.pending ?? null" clickable @click="setTab('PENDING')" />
      <StatCard
        :label="t('datacenter.cleaning.statCleaned')"
        :sub="t('datacenter.cleaning.statCleanedSub', { count: stats?.ready ?? 0 })"
        :value="stats?.cleaned ?? null"
        clickable
        @click="setTab('CLEANED')"
      />
      <StatCard :label="t('datacenter.cleaning.statFailed')" :sub="t('datacenter.cleaning.statFailedSub')" :value="stats?.failed ?? null" clickable @click="setTab('FAILED')" />
    </div>

    <section class="card">
      <div class="card-body">
        <CleaningRules v-model="rules" :rule-version="ruleVersion" />
      </div>
    </section>

    <section class="card">
      <div class="card-body">
        <div class="tabs" role="tablist" :aria-label="t('datacenter.cleaning.title')">
          <button
            v-for="tab in TABS"
            :key="tab.value"
            type="button"
            role="tab"
            class="tabs__tab"
            :class="{ 'tabs__tab--on': state.tab === tab.value }"
            :aria-selected="state.tab === tab.value"
            @click="setTab(tab.value)"
          >
            {{ tab.label }}<b>{{ tab.count === null ? DASH : tab.count }}</b>
          </button>
        </div>

        <FilterPanel v-model="filterValues" :fields="fields" :label="t('datacenter.cleaning.title')" @search="applyFilters" />

        <DataTable
          :table="table"
          :columns="columns"
          :caption="t('datacenter.cleaning.title')"
          :empty-text="t('datacenter.cleaning.empty')"
          row-key="rawId"
          selectable
        >
          <template #bulk="{ selected }">
            <el-button size="small" :loading="running" @click="cleanSelected(selected)">{{ t('datacenter.raw.bulkClean') }}</el-button>
            <el-button size="small" type="primary" :loading="importing" @click="importSelected(selected)">{{ t('datacenter.raw.bulkImport') }}</el-button>
          </template>

          <template #cell-rawId="{ row }">
            <button type="button" class="link mono" @click="openRaw(row.rawId)">{{ row.rawId }}</button>
            <div class="muted small">{{ sourceName(row.sourceType) }}</div>
          </template>
          <template #cell-companyName="{ row }">
            <div><RawValue :value="row.original?.companyName" /></div>
            <div v-if="row.fields" class="small">
              → {{ row.fields.companyName ?? DASH }}
              <span v-if="row.fields.legalForm" class="muted">· {{ row.fields.legalForm }}</span>
            </div>
          </template>
          <template #cell-countryCode="{ row }">
            {{ row.original?.country ?? DASH }} <span class="muted">→</span> <b>{{ row.fields?.countryCode ?? DASH }}</b>
          </template>
          <template #cell-domain="{ row }">
            <div class="muted small">{{ row.original?.website ?? DASH }}</div>
            <div>{{ row.fields?.domain ?? DASH }}</div>
          </template>
          <template #cell-email="{ row }">
            <div v-if="row.fields?.email" class="email">{{ row.fields.email }}</div>
            <div v-else class="muted small">{{ t('datacenter.cleaning.noEmail') }}</div>
            <StatusTag v-if="row.fields?.emailStatus" :value="row.fields.emailStatus" :options="EMAIL_CHECK_OPTIONS" />
          </template>
          <template #cell-completeness="{ row }">
            <div class="bar" :class="barTone(row.fields?.completeness ?? 0)" role="img" :aria-label="`${row.fields?.completeness ?? 0}%`">
              <span :style="{ width: `${row.fields?.completeness ?? 0}%` }" />
            </div>
            <div class="small muted">{{ row.fields ? `${row.fields.completeness}%` : DASH }}</div>
          </template>
          <template #cell-issues="{ row }">
            <span v-if="!row.errors && !row.warnings" class="ok">{{ t('datacenter.cleaning.ok') }}</span>
            <template v-else>
              <div v-if="row.errors" class="err">{{ t(row.errors === 1 ? 'datacenter.cleaning.errorsOne' : 'datacenter.cleaning.errorsMany', { count: row.errors }) }}</div>
              <div v-if="row.warnings" class="warn">{{ t(row.warnings === 1 ? 'datacenter.cleaning.warningsOne' : 'datacenter.cleaning.warningsMany', { count: row.warnings }) }}</div>
            </template>
          </template>
          <template #cell-status="{ row }">
            <StatusTag :value="row.normStatus" :options="NORM_STATUS_OPTIONS" />
            <span v-if="row.manual" class="manual" :title="t('datacenter.cleaning.manualMark')">M</span>
            <div><StatusTag :value="row.processingStatus" :options="PROCESSING_STATUS_OPTIONS" /></div>
          </template>
          <template #cell-actions="{ row }">
            <div class="acts">
              <el-button link size="small" :title="t('datacenter.cleaning.actDetailsTitle')" @click="openRaw(row.rawId)">{{ t('datacenter.cleaning.actDetails') }}</el-button>
              <el-button v-if="row.editable && row.normStatus !== 'PENDING'" link size="small" :title="t('datacenter.cleaning.actCorrectTitle')" @click="correctId = row.rawId">
                {{ t('datacenter.cleaning.actCorrect') }}
              </el-button>
              <el-button v-if="row.editable" link size="small" type="primary" :title="t('datacenter.cleaning.actRunTitle')" @click="clean([row.rawId])">
                {{ row.normStatus === 'PENDING' ? t('datacenter.cleaning.actRun') : t('datacenter.cleaning.actRerun') }}
              </el-button>
            </div>
          </template>
        </DataTable>
      </div>
    </section>

    <RawDetailDrawer ref="drawer" v-model="drawerOpen" :raw-id="rawId" @clean="clean([$event])" @correct="correctId = $event" @import-record="importSingleRecord($event)" @reject="rejectId = $event" @reopen="reopen" />
    <CorrectionDrawer v-model="correctOpen" :raw-id="correctId" @saved="afterChange" />
    <RejectDialog v-model="rejectOpen" :raw-id="rejectId" @rejected="afterChange" />
  </div>
</template>

<script setup lang="ts">
/**
 * Data Cleaning (T09; prototype pages-datacenter.js `dataCleaning`): the versioned normalized layer.
 * Rules are toggles, never automatic fixes; unknown countries fail with a suggestion. Failed records
 * are reported (downloadable) and excluded from import; raw data is never overwritten.
 * Tab + filters live in the URL (`?tab=&keyword=&source=&issue=&raw=`).
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { Download, Sparkles } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import StatCard from '@/components/common/StatCard.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import DataTable from '@/components/common/DataTable.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import RawValue from '@/components/common/RawValue.vue'
import CleaningRules from '@/components/datacenter/CleaningRules.vue'
import RawDetailDrawer from '@/components/datacenter/RawDetailDrawer.vue'
import CorrectionDrawer from '@/components/datacenter/CorrectionDrawer.vue'
import RejectDialog from '@/components/datacenter/RejectDialog.vue'
import { DEFAULT_RULES, DC_SOURCE_TYPES, EMAIL_CHECK_OPTIONS, NORM_STATUS_OPTIONS } from '@/components/datacenter/shared'
import { importRecords, importSingle, reopenRecord, runCleaning, runCleaningAll } from '@/components/datacenter/rawActions'
import { useTable, type RowKey, type UseTable } from '@/composables/useTable'
import { useQuerySync } from '@/composables/useQuerySync'
import { confirmDialog } from '@/composables/useConfirm'
import { dataCenterApi } from '@/api/modules/datacenter'
import { PROCESSING_STATUS_OPTIONS } from '@/utils/constants'
import { DASH } from '@/utils/format'
import { downloadCsv } from '@/utils/export'
import type { FilterField, FilterValues, TableColumn } from '@/components/common/types'
import type { NormalizeRules, NormalizedDataStats, NormalizedRecordRow, NormalizedTab } from '@/types'

const { t } = useI18n()
const { state } = useQuerySync({ tab: 'PENDING', keyword: '', source: '', issue: '', raw: '' })

const rules = ref<NormalizeRules>({ ...DEFAULT_RULES })
const stats = ref<NormalizedDataStats | null>(null)
const ruleVersion = ref('')
const runningAll = ref(false)
const running = ref(false)
const importing = ref(false)
const exporting = ref(false)

const table: UseTable<NormalizedRecordRow> = useTable(
  async (query) => {
    try {
      const page = await dataCenterApi.listNormalized(query)
      stats.value = page.stats
      ruleVersion.value = page.ruleVersion
      return page
    } catch (e) {
      stats.value = null
      throw e
    }
  },
  { params: nonEmpty(state), size: 20 }
)

function nonEmpty(values: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(values)) if (v !== '' && k !== 'raw') out[k] = v
  return out
}

const pendingCount = computed(() => stats.value?.pending ?? 0)

const TABS = computed<{ value: NormalizedTab; label: string; count: number | null }[]>(() => {
  const s = stats.value
  return [
    { value: 'PENDING', label: t('datacenter.cleaning.tabPending'), count: s?.pending ?? null },
    { value: 'READY', label: t('datacenter.cleaning.tabReady'), count: s?.ready ?? null },
    { value: 'CLEANED', label: t('datacenter.cleaning.tabCleaned'), count: s?.cleaned ?? null },
    { value: 'FAILED', label: t('datacenter.cleaning.tabFailed'), count: s?.failed ?? null },
    { value: 'ALL', label: t('datacenter.cleaning.tabAll'), count: s?.total ?? null }
  ]
})

const fields = computed<FilterField[]>(() => [
  { key: 'keyword', label: t('datacenter.cleaning.fKeyword'), placeholder: t('datacenter.cleaning.fKeywordHint') },
  { key: 'source', label: t('datacenter.cleaning.fSource'), type: 'select', options: DC_SOURCE_TYPES.map((s) => ({ value: s, label: sourceName(s) })) },
  { key: 'issue', label: t('datacenter.cleaning.fIssue'), placeholder: t('datacenter.cleaning.fIssueHint') }
])

const filterValues = ref<FilterValues>({})

const columns = computed<TableColumn[]>(() => [
  { key: 'rawId', label: t('datacenter.cleaning.colRecord'), sortable: true, nowrap: true },
  { key: 'companyName', label: t('datacenter.cleaning.colName') },
  { key: 'countryCode', label: t('datacenter.cleaning.colCountry'), nowrap: true },
  { key: 'domain', label: t('datacenter.cleaning.colDomain') },
  { key: 'email', label: t('datacenter.cleaning.colEmail') },
  { key: 'completeness', label: t('datacenter.cleaning.colCompleteness'), width: '96px' },
  { key: 'issues', label: t('datacenter.cleaning.colIssues') },
  { key: 'status', label: t('datacenter.cleaning.colStatus') },
  { key: 'actions', label: t('datacenter.cleaning.colActions'), align: 'right' }
])

function sourceName(id: string): string {
  return t(`common.enums.sourceType.${id}`)
}

function barTone(v: number): string {
  return v >= 70 ? 'bar--ok' : v >= 45 ? 'bar--mid' : 'bar--low'
}

function setTab(tab: string): void {
  state.tab = tab
}

function applyFilters(values: FilterValues): void {
  Object.assign(state, { keyword: '', source: '', issue: '' }, values)
}

watch(state, (v) => void table.query(nonEmpty(v)))

const drawer = ref<InstanceType<typeof RawDetailDrawer> | null>(null)
const rawId = ref('')
const correctId = ref('')
const rejectId = ref('')
watch(
  () => state.raw,
  (v) => {
    if (v) rawId.value = v
  },
  { immediate: true }
)
const drawerOpen = computed({
  get: () => state.raw !== '',
  set: (v: boolean) => {
    if (!v) state.raw = ''
  }
})
const correctOpen = computed({ get: () => correctId.value !== '', set: (v: boolean) => { if (!v) correctId.value = '' } })
const rejectOpen = computed({ get: () => rejectId.value !== '', set: (v: boolean) => { if (!v) rejectId.value = '' } })

function openRaw(id: string): void {
  state.raw = id
}

async function afterChange(): Promise<void> {
  await table.reload({ silent: true })
  if (drawerOpen.value) await drawer.value?.reload()
}

async function clean(ids: string[]): Promise<void> {
  running.value = true
  try {
    if (await runCleaning(ids, rules.value)) await afterChange()
  } finally {
    running.value = false
  }
}

async function runAll(): Promise<void> {
  const okToGo = await confirmDialog({
    title: t('datacenter.cleaning.confirmRunAllTitle', { count: pendingCount.value }),
    message: t('datacenter.cleaning.confirmRunAllMessage'),
    detail: t('datacenter.cleaning.confirmRunAllDetail', { rules: enabledRules() }),
    confirmText: t('datacenter.cleaning.confirmRunAll')
  })
  if (!okToGo) return
  runningAll.value = true
  try {
    if (await runCleaningAll(rules.value)) await afterChange()
  } finally {
    runningAll.value = false
  }
}

function enabledRules(): string {
  const keys: (keyof NormalizeRules)[] = ['name', 'country', 'url', 'email', 'completeness']
  const on = keys.filter((k) => rules.value[k]).map((k) => t(`datacenter.rules.${k}.label`))
  return on.length ? on.join(', ') : '—'
}

function selectedRows(keys: RowKey[]): NormalizedRecordRow[] {
  return table.rows.filter((r) => keys.includes(r.rawId))
}

async function cleanSelected(keys: RowKey[]): Promise<void> {
  const ids = selectedRows(keys).filter((r) => r.editable).map((r) => r.rawId)
  if (!ids.length) {
    void ElMessage.info(t('datacenter.importer.nothingTodo'))
    return
  }
  await clean(ids)
  table.clearSelection()
}

async function importSelected(keys: RowKey[]): Promise<void> {
  const rows = selectedRows(keys)
  if (!rows.length) return
  if (rows.some((r) => r.processingStatus === 'FAILED' || r.normStatus === 'FAILED')) {
    void ElMessage.warning(t('datacenter.cleaning.failedBlocked'))
    return
  }
  importing.value = true
  try {
    const res = await importRecords(
      rows.map((r) => ({ id: r.rawId, processingStatus: r.processingStatus, normalizedName: r.fields?.companyName ?? null, originalName: r.original?.companyName ?? null })),
      t('datacenter.raw.bulkImport')
    )
    if (res) {
      table.clearSelection()
      await afterChange()
    }
  } finally {
    importing.value = false
  }
}

async function importSingleRecord(id: string): Promise<void> {
  if (await importSingle(id, t('datacenter.raw.bulkImport'))) await afterChange()
}

async function reopen(id: string): Promise<void> {
  if (await reopenRecord(id)) await afterChange()
}

async function downloadFailures(): Promise<void> {
  exporting.value = true
  try {
    const page = await dataCenterApi.listNormalized({ tab: 'FAILED', page: 1, size: 500 })
    if (!page.records.length) {
      void ElMessage.info(t('datacenter.cleaning.empty'))
      return
    }
    downloadCsv(
      'data-cleaning-failures.csv',
      [
        { key: 'rawId', label: t('datacenter.cleaning.failureRawId') },
        { key: 'sourceType', label: t('datacenter.cleaning.failureSource') },
        { key: 'originalName', label: t('datacenter.cleaning.failureName'), value: (r) => r.original?.companyName ?? '' },
        { key: 'originalWebsite', label: t('datacenter.cleaning.failureWebsite'), value: (r) => r.original?.website ?? '' },
        { key: 'originalCountry', label: t('datacenter.cleaning.failureCountry'), value: (r) => r.original?.country ?? '' },
        { key: 'issueText', label: t('datacenter.cleaning.failureIssues') },
        { key: 'version', label: t('datacenter.cleaning.failureVersion') }
      ],
      page.records
    )
    void ElMessage.success(t('datacenter.cleaning.exportedFailures', { count: page.records.length }))
  } catch (e) {
    void ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    exporting.value = false
  }
}
</script>

<style scoped>
.dc-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: hidden;
}
.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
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
.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--pcb-border);
  padding-bottom: 8px;
}
.tabs__tab {
  border: 1px solid transparent;
  background: none;
  border-radius: var(--radius-sm);
  padding: 4px 10px;
  font-size: 13px;
  color: var(--pcb-text-secondary);
  cursor: pointer;
}
.tabs__tab b {
  margin-left: 6px;
  font-variant-numeric: tabular-nums;
}
.tabs__tab:hover {
  background: #f3f4f6;
}
.tabs__tab--on {
  background: var(--pcb-primary-50);
  border-color: #bfdbfe;
  color: var(--pcb-primary);
}
.bar {
  height: 6px;
  border-radius: 3px;
  background: #e5e7eb;
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
}
.bar--ok span {
  background: #16a34a;
}
.bar--mid span {
  background: var(--pcb-primary);
}
.bar--low span {
  background: #d97706;
}
.acts {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 6px;
  justify-content: flex-end;
}
.acts :deep(.el-button + .el-button) {
  margin-left: 0;
}
.err {
  color: #b91c1c;
  font-size: 12.5px;
}
.warn {
  color: #b45309;
  font-size: 12.5px;
}
.ok {
  color: #15803d;
  font-size: 12.5px;
}
.manual {
  display: inline-block;
  margin-left: 4px;
  font-size: 11px;
  color: var(--pcb-primary);
  border: 1px solid currentColor;
  border-radius: 3px;
  padding: 0 3px;
}
.email {
  font-size: 12.5px;
}
.link {
  border: 0;
  background: none;
  padding: 0;
  cursor: pointer;
  color: var(--pcb-primary);
  font: inherit;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12.5px;
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
@media (max-width: 1100px) {
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
