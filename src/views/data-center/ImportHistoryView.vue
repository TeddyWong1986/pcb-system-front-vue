<template>
  <div class="ih-page">
    <PageHeader :title="t('datacenter.imports.title')" :subtitle="t('datacenter.imports.subtitle')">
      <template #actions>
        <el-button @click="downloadTemplate"><Download :size="14" aria-hidden="true" /> {{ t('datacenter.imports.downloadTemplate') }}</el-button>
        <el-button type="primary" @click="importOpen = true"><Upload :size="14" aria-hidden="true" /> {{ t('datacenter.imports.newImport') }}</el-button>
      </template>
    </PageHeader>

    <div class="stats">
      <StatCard :label="t('datacenter.imports.statBatches')" :value="stats?.batches ?? null" />
      <StatCard :label="t('datacenter.imports.statRows')" :value="stats?.rows ?? null" />
      <StatCard :label="t('datacenter.imports.statCreated')" :value="stats?.created ?? null" />
      <StatCard :label="t('datacenter.imports.statDuplicates')" :sub="t('datacenter.imports.statDuplicatesSub')" :value="stats?.duplicates ?? null" />
      <StatCard :label="t('datacenter.imports.statFailed')" :sub="t('datacenter.imports.statFailedSub')" :value="stats?.failed ?? null" />
    </div>

    <section class="card">
      <div class="card-body">
        <FilterPanel v-model="filterValues" :fields="fields" :label="t('datacenter.imports.title')" @search="applyFilters" />
        <DataTable :table="table" :columns="columns" :caption="t('datacenter.imports.title')" :empty-text="t('datacenter.imports.empty')" row-key="id">
          <template #cell-fileName="{ row }">
            <button type="button" class="link" @click="openBatch(row.id)">{{ fileName(row) }}</button>
            <div class="muted small mono">{{ row.id }}</div>
          </template>
          <template #cell-type="{ row }">{{ t(`datacenter.enum.importType.${row.type}`) }}</template>
          <template #cell-total="{ row }">{{ fmtNumber(row.total) }}</template>
          <template #cell-success="{ row }"><span class="ok">{{ fmtNumber(row.success) }}</span></template>
          <template #cell-duplicates="{ row }">
            <span>{{ fmtNumber(row.duplicates) }}</span>
            <div v-if="row.review" class="small muted">{{ t('datacenter.imports.reviewCount', { count: row.review }) }}</div>
          </template>
          <template #cell-failed="{ row }"><span :class="row.failed ? 'bad' : ''">{{ fmtNumber(row.failed) }}</span></template>
          <template #cell-createdAt="{ row }">{{ fmtDateTime(row.createdAt) }}</template>
          <template #cell-status="{ row }">
            <StatusTag :value="row.status" :options="BATCH_STATUS_OPTIONS" />
            <div v-if="row.fileError" class="bad small">{{ row.fileError }}</div>
          </template>
          <template #cell-actions="{ row }">
            <div class="acts">
              <el-button link size="small" @click="openBatch(row.id)">{{ t('datacenter.imports.actView') }}</el-button>
              <el-button link size="small" type="primary" :disabled="!row.failed" @click="downloadErrors(row.id)">
                {{ t('datacenter.imports.actDownload') }}
              </el-button>
            </div>
          </template>
        </DataTable>
      </div>
    </section>

    <ImportBatchDrawer ref="drawer" v-model="drawerOpen" :batch-id="batchId" />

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
 * Import History (T09; prototype pages-datacenter.js `importHistory`): every import — files, search
 * results and Data Center records — with per-row outcomes. Failed rows are downloadable per batch;
 * nothing is dropped silently. Filters and the open batch live in the URL (`?keyword=&type=&status=&batch=`).
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { Download, Upload } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import StatCard from '@/components/common/StatCard.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import DataTable from '@/components/common/DataTable.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import ImportDialog from '@/components/common/ImportDialog.vue'
import ImportBatchDrawer from '@/components/datacenter/ImportBatchDrawer.vue'
import ImportPreviewPanel from '@/components/datacenter/ImportPreviewPanel.vue'
import { BATCH_STATUS_OPTIONS, IMPORT_TYPE_OPTIONS, downloadBatchErrors } from '@/components/datacenter/shared'
import { useTable, type UseTable } from '@/composables/useTable'
import { useQuerySync } from '@/composables/useQuerySync'
import { useCompanyImport, IMPORT_ALIASES, IMPORT_COLUMNS, IMPORT_REQUIRED_COLUMNS, IMPORT_TEMPLATE_NAME, IMPORT_TEMPLATE_ROWS } from '@/composables/useCompanyImport'
import { dataCenterApi } from '@/api/modules/datacenter'
import { toApiError } from '@/api/errors'
import { downloadCsv } from '@/utils/export'
import { fmtDateTime, fmtNumber } from '@/utils/format'
import type { FilterField, FilterValues, TableColumn } from '@/components/common/types'
import type { ImportBatchView, ImportHistoryStats } from '@/types'

const { t } = useI18n()
const { state } = useQuerySync({ keyword: '', type: '', status: '', batch: '' })

const stats = ref<ImportHistoryStats | null>(null)
const table: UseTable<ImportBatchView> = useTable(
  async (query) => {
    try {
      const page = await dataCenterApi.listImportBatches(query)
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
  for (const [k, v] of Object.entries(values)) if (v !== '' && k !== 'batch') out[k] = v
  return out
}

const fields = computed<FilterField[]>(() => [
  { key: 'keyword', label: t('datacenter.imports.fKeyword'), placeholder: t('datacenter.imports.fKeywordHint') },
  { key: 'type', label: t('datacenter.imports.fType'), type: 'select', options: IMPORT_TYPE_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) })) },
  { key: 'status', label: t('datacenter.imports.fStatus'), type: 'select', options: BATCH_STATUS_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) })) }
])

const filterValues = ref<FilterValues>({})

const columns = computed<TableColumn[]>(() => [
  { key: 'fileName', label: t('datacenter.imports.colFile'), sortable: true },
  { key: 'type', label: t('datacenter.imports.colType'), sortable: true, nowrap: true },
  { key: 'total', label: t('datacenter.imports.colTotal'), sortable: true, align: 'right' },
  { key: 'success', label: t('datacenter.imports.colSuccess'), sortable: true, align: 'right' },
  { key: 'duplicates', label: t('datacenter.imports.colDuplicates'), sortable: true, align: 'right' },
  { key: 'failed', label: t('datacenter.imports.colFailed'), sortable: true, align: 'right' },
  { key: 'createdAt', label: t('datacenter.imports.colTime'), sortable: true, nowrap: true },
  { key: 'status', label: t('datacenter.imports.colStatus') },
  { key: 'actions', label: t('datacenter.imports.colActions'), align: 'right' }
])

function applyFilters(values: FilterValues): void {
  Object.assign(state, { keyword: '', type: '', status: '' }, values)
}

watch(state, (v) => void table.query(nonEmpty(v)))

function fileName(row: ImportBatchView): string {
  return row.fileName ?? row.label
}

const drawer = ref<InstanceType<typeof ImportBatchDrawer> | null>(null)
const batchId = ref('')
watch(
  () => state.batch,
  (v) => {
    if (v) batchId.value = v
  },
  { immediate: true }
)
const drawerOpen = computed({
  get: () => state.batch !== '',
  set: (v: boolean) => {
    if (!v) state.batch = ''
  }
})

function openBatch(id: string): void {
  state.batch = id
}

async function downloadErrors(id: string): Promise<void> {
  try {
    const batch = await dataCenterApi.getImportBatch(id)
    const count = downloadBatchErrors(batch)
    if (!count) {
      void ElMessage.info(t('datacenter.imports.noFailedToast'))
      return
    }
    void ElMessage.success(t('datacenter.imports.downloaded', { count }))
  } catch (e) {
    void ElMessage.error(toApiError(e).message)
  }
}

function downloadTemplate(): void {
  downloadCsv(
    IMPORT_TEMPLATE_NAME,
    IMPORT_COLUMNS.map((key) => ({ key, label: key })),
    IMPORT_TEMPLATE_ROWS
  )
  void ElMessage.success(t('datacenter.imports.templateDone'))
}

const { open: importOpen, preview, onPreview, onConfirm } = useCompanyImport()
</script>

<style scoped>
.ih-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: hidden;
}
.stats {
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
.acts {
  display: flex;
  gap: 6px;
  justify-content: flex-end;
}
.acts :deep(.el-button + .el-button) {
  margin-left: 0;
}
.link {
  border: 0;
  background: none;
  padding: 0;
  cursor: pointer;
  color: var(--pcb-primary);
  font: inherit;
  text-align: left;
}
.ok {
  color: #15803d;
}
.bad {
  color: #b91c1c;
  font-weight: 600;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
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
