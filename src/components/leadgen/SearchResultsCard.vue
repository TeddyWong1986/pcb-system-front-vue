<template>
  <section class="card">
    <div class="card-head">
      <div class="card-head__text">
        <h3 class="card-title">{{ t('leadgen.results.title') }}</h3>
        <p class="card-sub muted">
          {{ totalLabel }}
          <StatusTag :value="null" :label="t('leadgen.results.demoTag')" tone="warning" />
        </p>
      </div>
      <div class="card-head__actions">
        <el-button size="small" @click="exportOpen = true">
          <Download :size="13" aria-hidden="true" /> {{ t('leadgen.results.exportExcel') }}
        </el-button>
      </div>
    </div>
    <div class="card-body">
      <form class="res-filters" novalidate @submit.prevent="applyFilters">
        <el-input v-model="filters.q" :placeholder="t('leadgen.results.filterNameDomain')" style="width: 220px" :aria-label="t('leadgen.results.filterNameDomain')" clearable />
        <el-select v-model="filters.source" style="width: 170px" :aria-label="t('leadgen.searchStatus.source')" clearable>
          <el-option :label="t('common.ui.all')" value="" />
          <el-option v-for="s in search.sources" :key="s" :label="sourceName(s)" :value="s" />
        </el-select>
        <el-select v-model="filters.status" style="width: 190px" :aria-label="t('leadgen.results.importStatus')" clearable>
          <el-option :label="t('common.ui.all')" value="" />
          <el-option v-for="o in SEARCH_RESULT_STATUS_OPTIONS" :key="o.value" :label="t(o.labelKey)" :value="o.value" />
        </el-select>
        <el-button native-type="submit">
          <Filter :size="14" aria-hidden="true" /> {{ t('common.ui.search') }}
        </el-button>
        <el-button text @click="clearFilters">{{ t('common.ui.reset') }}</el-button>
      </form>

      <DataTable
        ref="tableRef"
        :table="table"
        :columns="columns"
        selectable
        :caption="t('leadgen.results.title')"
        :empty-text="t('leadgen.results.noMatch')"
        :empty-hint="emptyHint"
        row-key="id"
      >
        <template #cell-companyName="{ row }">
          <div class="res-name" :title="row.companyName">{{ row.companyName }}</div>
          <div class="res-status"><StatusTag :value="row.status" :options="SEARCH_RESULT_STATUS_OPTIONS" /></div>
        </template>
        <template #cell-countryCode="{ row }">
          {{ row.countryName }} <span class="muted small">{{ row.countryCode }}</span>
        </template>
        <template #cell-website="{ row }">
          <a v-if="row.website" class="res-site" :href="row.website" target="_blank" rel="noopener noreferrer" :title="row.domain">{{ row.domain }}</a>
          <span v-else class="muted">{{ t('leadgen.results.unknown') }}</span>
        </template>
        <template #cell-email="{ row }">
          <span v-if="row.email">{{ row.email }}</span>
          <span v-else class="muted" :title="t('leadgen.results.emailNotProvidedTitle')">{{ t('leadgen.results.emailNotProvided') }}</span>
        </template>
        <template #cell-source="{ row }">
          <span class="src-tag"><component :is="iconOf(row.source)" :size="12" aria-hidden="true" /> {{ sourceName(row.source) }}</span>
        </template>
        <template #cell-completeness="{ row }">
          <div class="res-complete" :title="t('leadgen.results.completenessTitle')">
            <span class="res-complete__bar"><i :style="{ width: `${row.completeness}%`, background: completenessColor(row.completeness) }" /></span>
            <span class="muted small">{{ row.completeness }}%</span>
          </div>
        </template>
        <template #cell-collectedAt="{ row }">{{ fmtDateTime(row.collectedAt) }}</template>
        <template #cell-actions="{ row }">
          <el-button v-if="row.status === 'NEW' || row.status === 'SUSPECTED'" link size="small" type="primary" :title="row.status === 'NEW' ? t('leadgen.results.saveLeadTitle') : t('leadgen.results.saveLeadSuspectTitle')" @click="saveOne(row)">
            {{ t('leadgen.results.saveLead') }}
          </el-button>
          <el-button v-if="row.status === 'IN_CRM'" link size="small" type="primary" :title="t('leadgen.results.linkSourceTitle')" @click="saveOne(row)">
            {{ t('leadgen.results.linkSource') }}
          </el-button>
          <el-button v-if="row.companyId && ['IN_CRM', 'IMPORTED', 'LINKED'].includes(row.status)" link size="small" @click="goCompany(row.companyId)">
            {{ t('leadgen.results.company') }}
          </el-button>
          <el-button link size="small" :title="t('leadgen.results.rawTitle')" @click="openRaw(row.rawId)">
            {{ t('leadgen.results.raw') }}
          </el-button>
        </template>
        <template #bulk="{ selected, clear }">
          <el-button size="small" type="primary" @click="importSelected(selected, clear)">
            <Upload :size="13" aria-hidden="true" /> {{ t('leadgen.results.importCrm') }}
          </el-button>
          <el-button size="small" @click="exportSelected(selected)">
            <Download :size="13" aria-hidden="true" /> {{ t('leadgen.results.exportSelected') }}
          </el-button>
        </template>
      </DataTable>

      <RawRecordDrawer v-model="rawOpen" :raw-id="rawId" />
      <ImportProgressDialog v-model="importOpen" :rows="importRows" :label="importLabel" @done="table.reload({ silent: true })" />
      <ExportDialog v-model="exportOpen" :columns="exportColumns" :get-rows="exportRows" :filename="`search-${search.id}.csv`" />
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * Search results card (prototype `loadResults`): filters, results table with the DEMO tag,
 * per-row Save as Lead / Link source / Company / Raw actions, bulk Import to CRM (idempotent,
 * nothing merges automatically) and exports. Zero results is a normal empty state — no rows are
 * fabricated.
 */
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Download, Filter, Upload } from 'lucide-vue-next'
import { Building2, CalendarDays, FileText, Link, Search, Users } from 'lucide-vue-next'
import type { Component } from 'vue'
import DataTable from '@/components/common/DataTable.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import ExportDialog from '@/components/common/ExportDialog.vue'
import RawRecordDrawer from './RawRecordDrawer.vue'
import ImportProgressDialog from './ImportProgressDialog.vue'
import { useTable, type UseTable } from '@/composables/useTable'
import { leadgenApi } from '@/api/modules/leadgen'
import { SEARCH_RESULT_STATUS_OPTIONS, type TagTone } from '@/utils/constants'
import { fmtDateTime, fmtNumber } from '@/utils/format'
import { downloadCsv, type CsvColumn } from '@/utils/export'
import { errMsg } from './helpers'
import { confirmDialog } from '@/composables/useConfirm'
import type { TableColumn, ExportColumn } from '@/components/common/types'
import type { SearchResultRecord, SearchSummary } from '@/types'

const props = defineProps<{
  search: SearchSummary
  /** True when some tasks failed / partial — hint on the empty state differs. */
  anyFailed: boolean
  /** True when the table was opened while other tasks were still running (partial view). */
  partial: boolean
}>()
const { t } = useI18n()
const router = useRouter()

const table: UseTable<SearchResultRecord> = useTable(
  (query) => leadgenApi.listSearchResults(props.search.id, query),
  { size: 10, sort: 'collectedAt,desc' }
)

const filters = reactive({ q: '', source: '', status: '' })
function applyFilters(): void {
  const q: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(filters)) if (v !== '') q[k] = v
  void table.query(q)
}
function clearFilters(): void {
  filters.q = ''
  filters.source = ''
  filters.status = ''
  void table.query({})
}

const totalLabel = computed(() =>
  t('leadgen.results.countLabel', {
    total: fmtNumber(table.total),
    tasks: props.search.taskIds.length,
    partial: props.partial ? t('leadgen.results.partialNote') : ''
  })
)

const emptyHint = computed(() =>
  props.partial
    ? t('leadgen.results.emptyPartial')
    : props.anyFailed
      ? t('leadgen.results.emptyFailed')
      : t('leadgen.results.emptyNormal')
)

const columns: TableColumn[] = [
  { key: 'companyName', label: t('leadgen.results.colName'), sortable: true, width: '260px' },
  { key: 'countryCode', label: t('leadgen.results.colCountry'), sortable: true, nowrap: true },
  { key: 'website', label: t('leadgen.results.colWebsite'), width: '200px' },
  { key: 'email', label: t('leadgen.results.colEmail'), nowrap: true },
  { key: 'industry', label: t('leadgen.results.colIndustry'), width: '180px' },
  { key: 'companyType', label: t('leadgen.results.colCompanyType'), sortable: true, nowrap: true },
  { key: 'source', label: t('leadgen.searchStatus.source'), sortable: true, nowrap: true },
  { key: 'completeness', label: t('leadgen.results.colCompleteness'), sortable: true },
  { key: 'collectedAt', label: t('leadgen.results.colCollected'), sortable: true, nowrap: true },
  { key: 'actions', label: t('leadgen.common.actions'), align: 'right' }
]

const exportColumns: ExportColumn[] = [
  { key: 'companyName', label: t('leadgen.results.colName') },
  { key: 'countryCode', label: t('leadgen.results.colCountry') },
  { key: 'website', label: t('leadgen.results.colWebsite') },
  { key: 'email', label: t('leadgen.results.colEmail') },
  { key: 'industry', label: t('leadgen.results.colIndustry') },
  { key: 'companyType', label: t('leadgen.results.colCompanyType') },
  { key: 'source', label: t('leadgen.searchStatus.source') },
  { key: 'completeness', label: t('leadgen.results.colCompleteness') },
  { key: 'collectedAt', label: t('leadgen.results.colCollected') },
  { key: 'status', label: t('leadgen.results.importStatus') }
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

function sourceName(id: string): string {
  // Source ids are SourceType values except during a search (same 6 ids).
  const key = `common.enums.sourceType.${id}`
  return t(key)
}

function completenessColor(v: number): string {
  if (v >= 80) return 'var(--pcb-success)'
  if (v >= 50) return 'var(--pcb-primary)'
  return 'var(--pcb-warning)'
}

// --- row / bulk actions ---
const importOpen = ref(false)
const importRows = ref<SearchResultRecord[]>([])
const importLabel = ref('')

const IMPORTABLE = ['NEW', 'SUSPECTED', 'IN_CRM']

async function saveOne(row: SearchResultRecord): Promise<void> {
  try {
    const batch = await leadgenApi.createImportBatch({
      type: 'SEARCH_RESULTS',
      label: t('leadgen.results.singleImportLabel', { id: props.search.id, name: row.companyName }),
      total: 1
    })
    const res = await leadgenApi.importRawRecord(row.rawId, batch.id)
    void ElMessage({
      type: res.outcome === 'SENT_TO_REVIEW' ? 'warning' : 'success',
      message: `${t(`leadgen.outcome.${res.outcome}`)} · ${row.companyName}`
    })
  } catch (e) {
    void ElMessage.error(errMsg(e))
  }
  void table.reload({ silent: true })
}

async function importSelected(selected: Array<string | number>, clear: () => void): Promise<void> {
  const rows = selected.map((id) => table.rows.find((r) => r.id === id)).filter((r): r is SearchResultRecord => !!r)
  const todo = rows.filter((r) => IMPORTABLE.includes(r.status))
  if (!todo.length) {
    void ElMessage.info(t('leadgen.results.alreadyProcessed'))
    return
  }
  const okToGo = await confirmImport(todo.length, rows.length)
  if (!okToGo) return
  importRows.value = todo
  importLabel.value = t('leadgen.results.bulkImportLabel', { id: props.search.id, count: todo.length })
  importOpen.value = true
  clear()
}

async function confirmImport(count: number, totalSel: number): Promise<boolean> {
  return confirmDialog({
    title: t('leadgen.results.importConfirmTitle', { count }),
    message: t('leadgen.results.importConfirmMessage'),
    detail:
      t('leadgen.results.importConfirmDetail') +
      (totalSel - count > 0 ? ' ' + t('leadgen.results.importConfirmSkipped', { n: totalSel - count }) : ''),
    confirmText: t('leadgen.results.importCrm')
  })
}

function exportSelected(selected: Array<string | number>): void {
  const rows = selected.map((id) => table.rows.find((r) => r.id === id)).filter((r): r is SearchResultRecord => !!r)
  downloadCsv(
    `search-${props.search.id}-selected.csv`,
    exportColumns.map((c) => ({ key: c.key, label: c.label }) as CsvColumn<SearchResultRecord>),
    rows
  )
  void ElMessage.success(t('common.ui.exportDone', { count: rows.length }))
}

const exportOpen = ref(false)
async function exportRows(): Promise<SearchResultRecord[]> {
  const res = await leadgenApi.listSearchResults(props.search.id, {
    ...table.params,
    page: 1,
    size: 100000,
    sort: table.sort ?? undefined
  })
  return res.records
}

const rawOpen = ref(false)
const rawId = ref('')
function openRaw(id: string): void {
  rawId.value = id
  rawOpen.value = true
}

function goCompany(companyId: number): void {
  void router.push(`/crm/companies/${companyId}`)
}

defineExpose({ reload: (opts?: { silent?: boolean }) => table.reload(opts) })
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
.card-title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 600;
}
.card-sub {
  margin: 0;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.card-body {
  padding: 12px 20px 20px;
}
.res-filters {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.res-name {
  max-width: 250px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.res-status {
  margin-top: 3px;
}
.res-site {
  display: block;
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.src-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
}
.res-complete {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: nowrap;
}
.res-complete__bar {
  width: 60px;
  min-width: 60px;
  height: 6px;
  border-radius: 4px;
  background: #e5e7eb;
  overflow: hidden;
}
.res-complete__bar i {
  display: block;
  height: 100%;
}
.muted {
  color: var(--pcb-text-secondary);
}
.small {
  font-size: 12px;
}
</style>
