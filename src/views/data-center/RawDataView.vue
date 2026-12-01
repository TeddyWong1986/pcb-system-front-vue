<template>
  <div class="rd-page">
    <PageHeader :title="t('datacenter.raw.title')" :subtitle="t('datacenter.raw.subtitle')">
      <template #actions>
        <el-button @click="go('/data-center/cleaning')"><Sparkles :size="14" aria-hidden="true" /> {{ t('datacenter.raw.cleaningBtn') }}</el-button>
        <el-button type="primary" @click="importOpen = true"><Upload :size="14" aria-hidden="true" /> {{ t('datacenter.raw.importBtn') }}</el-button>
      </template>
    </PageHeader>

    <section class="card">
      <div class="card-body">
        <StatusBar :items="statusItems" :model-value="state.status" :label="t('datacenter.raw.statusLabel')" @change="onStatus" />

        <FilterPanel v-model="filterValues" :fields="fields" :label="t('datacenter.raw.title')" @search="applyFilters" />

        <DataTable
          :table="table"
          :columns="columns"
          :caption="t('datacenter.raw.title')"
          :empty-text="t('datacenter.raw.empty')"
          row-key="id"
          selectable
        >
          <template #bulk="{ selected }">
            <el-button size="small" @click="cleanSelected(selected)">{{ t('datacenter.raw.bulkClean') }}</el-button>
            <el-button size="small" type="primary" @click="importSelected(selected)">{{ t('datacenter.raw.bulkImport') }}</el-button>
            <el-button size="small" @click="exportSelected(selected)">{{ t('datacenter.raw.bulkExport') }}</el-button>
          </template>

          <template #cell-id="{ row }">
            <button type="button" class="link mono" @click="openRaw(row.id)">{{ row.id }}</button>
          </template>
          <template #cell-source="{ row }">
            <span class="src"><component :is="sourceIcon(row.sourceType)" :size="12" aria-hidden="true" /> {{ sourceName(row.sourceType) }}</span>
            <div v-if="row.importId || row.taskId" class="muted small mono">{{ row.importId ?? row.taskId }}</div>
          </template>
          <template #cell-originalName="{ row }">
            <div><RawValue :value="row.originalName" /></div>
            <div v-if="row.normalizedName" class="muted small">→ {{ row.normalizedName }}</div>
          </template>
          <template #cell-originalWebsite="{ row }"><RawValue :value="row.originalWebsite" /></template>
          <template #cell-originalEmail="{ row }"><RawValue :value="row.originalEmail" /></template>
          <template #cell-originalCountry="{ row }">{{ countryName(row.originalCountry) }}</template>
          <template #cell-collectedAt="{ row }">{{ fmtDateTime(row.collectedAt) }}</template>
          <template #cell-processingStatus="{ row }">
            <StatusTag :value="row.processingStatus" :options="PROCESSING_STATUS_OPTIONS" />
            <div class="links">
              <RouterLink v-if="row.caseId" class="link small mono" :to="`/data-center/duplicates?case=${row.caseId}`">{{ row.caseId }}</RouterLink>
              <RouterLink v-if="row.companyId" class="link small mono" :to="`/crm/companies/${row.companyId}`">#{{ row.companyId }}</RouterLink>
            </div>
          </template>
          <template #cell-actions="{ row }">
            <div class="acts">
              <el-button link size="small" :title="t('datacenter.raw.actViewTitle')" @click="openRaw(row.id)">{{ t('datacenter.raw.actView') }}</el-button>
              <el-button v-if="isEditableStatus(row.processingStatus)" link size="small" :title="t('datacenter.raw.actCleanTitle')" @click="clean([row.id])">
                {{ t('datacenter.raw.actClean') }}
              </el-button>
              <el-button v-if="isEditableStatus(row.processingStatus)" link size="small" type="primary" :title="t('datacenter.raw.actImportTitle')" @click="importOne(row.id)">
                {{ t('datacenter.raw.actImport') }}
              </el-button>
              <el-button v-if="isEditableStatus(row.processingStatus)" link size="small" type="danger" @click="rejectId = row.id">{{ t('datacenter.raw.actReject') }}</el-button>
              <el-button v-else-if="row.processingStatus === 'REJECTED'" link size="small" @click="reopen(row.id)">{{ t('datacenter.raw.actReopen') }}</el-button>
            </div>
          </template>
        </DataTable>
      </div>
    </section>

    <RawDetailDrawer
      ref="drawer"
      v-model="drawerOpen"
      :raw-id="rawId"
      @clean="clean([$event])"
      @correct="correctId = $event"
      @import-record="importOne($event)"
      @reject="rejectId = $event"
      @reopen="reopen($event)"
    />
    <CorrectionDrawer v-model="correctOpen" :raw-id="correctId" @saved="afterChange" />
    <RejectDialog v-model="rejectOpen" :raw-id="rejectId" @rejected="afterChange" />

    <ImportDialog
      v-model="importOpen"
      :required-columns="IMPORT_REQUIRED_COLUMNS"
      :header-aliases="IMPORT_ALIASES"
      :template-columns="IMPORT_COLUMNS"
      :template-rows="IMPORT_TEMPLATE_ROWS"
      :template-name="IMPORT_TEMPLATE_NAME"
      :on-preview="onPreview"
      :on-confirm="onConfirm"
    >
      <template #preview><ImportPreviewPanel v-if="preview" :result="preview" /></template>
    </ImportDialog>
  </div>
</template>

<script setup lang="ts">
/**
 * Raw Data (T09; prototype pages-datacenter.js `rawData`): every collected record as received with
 * source, licence and processing status. Raw data is immutable — cleaning / correction / import only
 * add versions, so the page never edits a row in place. Filters and the open record live in the URL
 * (`?status=&keyword=&source=&ref=&days=&raw=`).
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { RouterLink } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Sparkles, Upload } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import StatusBar from '@/components/common/StatusBar.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import DataTable from '@/components/common/DataTable.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import RawValue from '@/components/common/RawValue.vue'
import ImportDialog from '@/components/common/ImportDialog.vue'
import RawDetailDrawer from '@/components/datacenter/RawDetailDrawer.vue'
import CorrectionDrawer from '@/components/datacenter/CorrectionDrawer.vue'
import RejectDialog from '@/components/datacenter/RejectDialog.vue'
import ImportPreviewPanel from '@/components/datacenter/ImportPreviewPanel.vue'
import { DEFAULT_RULES, DC_SOURCE_TYPES, isEditableStatus, sourceIcon } from '@/components/datacenter/shared'
import { importRecords, importSingle, reopenRecord, runCleaning } from '@/components/datacenter/rawActions'
import { useTable, type RowKey, type UseTable } from '@/composables/useTable'
import { useQuerySync } from '@/composables/useQuerySync'
import { useCompanyImport, IMPORT_ALIASES, IMPORT_COLUMNS, IMPORT_REQUIRED_COLUMNS, IMPORT_TEMPLATE_NAME, IMPORT_TEMPLATE_ROWS } from '@/composables/useCompanyImport'
import { dataCenterApi } from '@/api/modules/datacenter'
import { COUNTRY_OPTIONS, PROCESSING_STATUS_OPTIONS } from '@/utils/constants'
import { fmtDateTime } from '@/utils/format'
import { downloadCsv } from '@/utils/export'
import type { FilterField, FilterValues, TableColumn } from '@/components/common/types'
import type { RawDataRow, RawDataStats } from '@/types'

const { t } = useI18n()
const router = useRouter()
const { state } = useQuerySync({ keyword: '', source: '', status: '', ref: '', days: '', raw: '' })

const STATUSES = ['RAW', 'NORMALIZED', 'FAILED', 'IN_REVIEW', 'IMPORTED', 'LINKED', 'REJECTED'] as const

const stats = ref<RawDataStats | null>(null)
const table: UseTable<RawDataRow> = useTable(
  async (query) => {
    try {
      const page = await dataCenterApi.listRawRecords(query)
      stats.value = page.stats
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

const statusItems = computed(() => [
  { value: '', label: t('common.ui.all'), count: stats.value?.total ?? null },
  ...STATUSES.map((s) => ({ value: s, label: t(`common.enums.processingStatus.${s}`), count: stats.value?.[s] ?? null }))
])

const fields = computed<FilterField[]>(() => [
  { key: 'keyword', label: t('datacenter.raw.fKeyword'), placeholder: t('datacenter.raw.fKeywordHint') },
  { key: 'source', label: t('datacenter.raw.fSource'), type: 'select', options: DC_SOURCE_TYPES.map((s) => ({ value: s, label: sourceName(s) })) },
  { key: 'status', label: t('datacenter.raw.fStatus'), type: 'select', options: PROCESSING_STATUS_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) })) },
  { key: 'ref', label: t('datacenter.raw.fRef'), placeholder: t('datacenter.raw.fRefHint') },
  {
    key: 'days',
    label: t('datacenter.raw.fDays'),
    type: 'select',
    options: [
      { value: '7', label: t('datacenter.raw.day7') },
      { value: '30', label: t('datacenter.raw.day30') },
      { value: '90', label: t('datacenter.raw.day90') }
    ]
  }
])

const filterValues = ref<FilterValues>({})

const columns = computed<TableColumn[]>(() => [
  { key: 'id', label: t('datacenter.raw.colId'), sortable: true, nowrap: true },
  { key: 'source', label: t('datacenter.raw.colSource'), sortable: true, nowrap: true },
  { key: 'originalName', label: t('datacenter.raw.colName') },
  { key: 'originalWebsite', label: t('datacenter.raw.colWebsite') },
  { key: 'originalEmail', label: t('datacenter.raw.colEmail') },
  { key: 'originalCountry', label: t('datacenter.raw.colCountry'), sortable: true, nowrap: true },
  { key: 'collectedAt', label: t('datacenter.raw.colTime'), sortable: true, nowrap: true },
  { key: 'processingStatus', label: t('datacenter.raw.colStatus') },
  { key: 'actions', label: t('datacenter.raw.colActions'), align: 'right' }
])

function sourceName(id: string): string {
  return t(`common.enums.sourceType.${id}`)
}

function countryName(code: string | null): string {
  if (!code) return '—'
  return COUNTRY_OPTIONS.find((c) => c.code === code)?.name ?? code
}

function applyFilters(values: FilterValues): void {
  Object.assign(state, { keyword: '', source: '', status: '', ref: '', days: '' }, values)
}

function onStatus(value: string): void {
  state.status = value
}

watch(state, (v) => void table.query(nonEmpty(v)))

// Drawer / dialogs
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

const { open: importOpen, preview, onPreview, onConfirm } = useCompanyImport()
function go(path: string): void {
  void router.push(path)
}
function openRaw(id: string): void {
  state.raw = id
}

async function afterChange(): Promise<void> {
  await table.reload({ silent: true })
  if (drawerOpen.value) await drawer.value?.reload()
}

async function clean(ids: string[]): Promise<void> {
  const res = await runCleaning(ids, DEFAULT_RULES)
  if (res) await afterChange()
}

async function importOne(id: string): Promise<void> {
  const res = await importSingle(id, t('datacenter.raw.bulkImport'))
  if (res) await afterChange()
}

async function reopen(id: string): Promise<void> {
  if (await reopenRecord(id)) await afterChange()
}

function selectedRows(keys: RowKey[]): RawDataRow[] {
  return table.rows.filter((r) => keys.includes(r.id))
}

async function cleanSelected(keys: RowKey[]): Promise<void> {
  const ids = selectedRows(keys).filter((r) => isEditableStatus(r.processingStatus)).map((r) => r.id)
  if (!ids.length) {
    void ElMessage.info(t('datacenter.importer.nothingTodo'))
    return
  }
  await clean(ids)
  table.clearSelection()
}

async function importSelected(keys: RowKey[]): Promise<void> {
  const rows = selectedRows(keys).map((r) => ({ id: r.id, processingStatus: r.processingStatus, normalizedName: r.normalizedName, originalName: r.originalName }))
  const res = await importRecords(rows, t('datacenter.raw.bulkImport'))
  if (res) {
    table.clearSelection()
    await afterChange()
  }
}

function exportSelected(keys: RowKey[]): void {
  const rows = selectedRows(keys)
  if (!rows.length) return
  downloadCsv(
    'raw-data-selection.csv',
    [
      { key: 'id', label: t('datacenter.raw.colId') },
      { key: 'sourceType', label: t('datacenter.raw.csvSource') },
      { key: 'originalName', label: t('datacenter.raw.colName') },
      { key: 'originalWebsite', label: t('datacenter.raw.colWebsite') },
      { key: 'originalEmail', label: t('datacenter.raw.colEmail') },
      { key: 'originalCountry', label: t('datacenter.raw.colCountry') },
      { key: 'importId', label: t('datacenter.raw.csvImportBatch') },
      { key: 'taskId', label: t('datacenter.raw.csvTask') },
      { key: 'processingStatus', label: t('datacenter.raw.colStatus') }
    ],
    rows
  )
  void ElMessage.success(t('datacenter.raw.exported', { count: rows.length }))
}
</script>

<style scoped>
.rd-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: hidden;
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
.src {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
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
.links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 6px;
  margin-top: 2px;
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
</style>
