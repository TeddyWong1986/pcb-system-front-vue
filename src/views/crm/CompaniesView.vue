<template>
  <div class="crm-companies">
    <PageHeader :title="t('crm.companies.title')" :subtitle="t('crm.companies.subtitle')">
      <template #actions>
        <el-button @click="importOpen = true"><Upload :size="14" aria-hidden="true" /> {{ t('crm.companies.importBtn') }}</el-button>
        <el-button @click="exportOpen = true"><Download :size="14" aria-hidden="true" /> {{ t('crm.companies.exportBtn') }}</el-button>
        <el-button type="primary" @click="openCreate"><Plus :size="14" aria-hidden="true" /> {{ t('crm.companies.addBtn') }}</el-button>
      </template>
    </PageHeader>

    <div class="stats">
      <StatCard
        :label="t('crm.companies.statTotal')"
        :value="stats?.total ?? null"
        :sub="stats ? t('crm.companies.statNotGraded', { n: stats.unknown }) : undefined"
        :icon="Building2"
        clickable
        @click="pickGrade('')"
      />
      <StatCard
        v-for="g in GRADES"
        :key="g.grade"
        :label="t(g.labelKey)"
        :value="stats?.[g.grade] ?? null"
        :sub="t(g.subKey)"
        clickable
        @click="pickGrade(g.grade)"
      />
    </div>

    <section class="card">
      <div class="card-body">
        <StatusBar :items="statusItems" :model-value="state.archived === '1' ? '1' : ''" :label="t('crm.companies.statusLabel')" @change="onArchived" />

        <FilterPanel v-model="filterValues" :fields="fields" :label="t('crm.companies.title')" @search="applyFilters" />

        <DataTable
          :table="table"
          :columns="columns"
          :caption="t('crm.companies.title')"
          :empty-text="t('crm.companies.empty')"
          :empty-hint="t('crm.companies.emptyHint')"
          row-key="id"
          selectable
        >
          <template #bulk="{ selected }">
            <el-button size="small" @click="exportSelected(selected)">{{ t('crm.companies.bulkExport') }}</el-button>
            <el-button size="small" type="danger" plain @click="archiveSelected(selected)">{{ t('crm.companies.bulkArchive') }}</el-button>
          </template>

          <template #cell-companyName="{ row }">
            <RouterLink class="link strong" :to="`/crm/companies/${row.id}`">{{ row.companyName }}</RouterLink>
            <div class="small muted">{{ t('crm.companies.rowMeta', { id: row.id, industry: row.industry ?? t('crm.common.unknown') }) }}</div>
          </template>
          <template #cell-countryCode="{ row }">
            {{ row.countryName }} <span class="muted small">{{ row.countryCode }}</span>
          </template>
          <template #cell-website="{ row }">
            <a v-if="row.website" class="link ellipsis" :href="row.website" target="_blank" rel="noopener noreferrer" :title="row.domain">{{ row.domain }}</a>
            <span v-else class="muted">{{ t('crm.common.unknown') }}</span>
          </template>
          <template #cell-contacts="{ row }">
            <RouterLink v-if="row.contacts" class="link" :to="`/crm/contacts?companyId=${row.id}`">{{ row.contacts }}</RouterLink>
            <span v-else class="muted">0</span>
          </template>
          <template #cell-leadGrade="{ row }"><GradeTag :grade="row.leadGrade" /></template>
          <template #cell-leadStatus="{ row }"><StatusTag :value="row.leadStatus" :options="LEAD_STATUS_OPTIONS" /></template>
          <template #cell-source="{ row }"><StatusTag :value="row.source" :label="row.sourceLabel" tone="outline" /></template>
          <template #cell-lastContactAt="{ row }">
            <template v-if="row.lastContactAt">
              {{ fmtDate(row.lastContactAt) }}
              <div class="small muted">{{ relDay(t, row.lastContactAt) }}</div>
            </template>
            <span v-else class="muted">{{ t('crm.common.never') }}</span>
          </template>
          <template #cell-nextFollowupAt="{ row }">
            <StatusTag v-if="row.archived" value="ARCHIVED" :label="t('crm.common.archivedOn', { date: fmtDate(row.archivedAt) })" tone="neutral" />
            <template v-else-if="row.nextFollowupAt">
              <span :class="{ 'fu-over': isOverdue(row.nextFollowupAt) }">{{ fmtDate(row.nextFollowupAt) }}</span>
              <div class="small muted">{{ relDay(t, row.nextFollowupAt) }}</div>
            </template>
            <span v-else class="muted">—</span>
          </template>
          <template #cell-actions="{ row }">
            <div class="acts">
              <el-button link size="small" @click="go(row.id)">{{ t('crm.companies.viewDetails') }}</el-button>
              <template v-if="row.archived">
                <RouterLink v-if="row.mergedInto" class="small link" :to="`/crm/companies/${row.mergedInto}`">
                  {{ t('crm.companies.mergedInto', { id: row.mergedInto }) }}
                </RouterLink>
                <el-button v-else link size="small" @click="restore(row)">{{ t('crm.common.restore') }}</el-button>
              </template>
              <template v-else>
                <el-button link size="small" @click="openEdit(row)">{{ t('crm.common.edit') }}</el-button>
                <el-button link size="small" type="danger" @click="askArchive(row)">{{ t('crm.common.archive') }}</el-button>
              </template>
            </div>
          </template>
        </DataTable>
      </div>
    </section>

    <CompanyFormDialog v-model="formOpen" :company="editing" @saved="onSaved" @stale="reloadAll" />
    <ArchiveCompanyDialog v-model="archiveOpen" :company="archiveTarget" @archived="afterArchive" />

    <ExportDialog v-model="exportOpen" :columns="exportColumns" filename="companies.csv" :get-rows="exportRows" @exported="onExported" />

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
 * Companies (T10; prototype pages-crm.js `companies`).
 *
 * - 5 stat cards (total + A/B/C/D) filter by grade; Active / Archived switch; 7 filters, all in the
 *   URL so Dashboard links and refreshes keep the selection.
 * - Table: 10 columns, multi-select export / bulk archive. Archived companies are read-only and can
 *   be restored (merged ones link to the survivor, TBD-08).
 * - Add / edit uses the shared form; archive is a soft delete.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter, RouterLink } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Building2, Download, Plus, Upload } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatusBar from '@/components/common/StatusBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import DataTable from '@/components/common/DataTable.vue'
import ExportDialog from '@/components/common/ExportDialog.vue'
import ImportDialog from '@/components/common/ImportDialog.vue'
import ImportPreviewPanel from '@/components/datacenter/ImportPreviewPanel.vue'
import CompanyFormDialog from '@/components/crm/CompanyFormDialog.vue'
import ArchiveCompanyDialog from '@/components/crm/ArchiveCompanyDialog.vue'
import { relDay } from '@/components/crm/shared'
import { useTable, type RowKey } from '@/composables/useTable'
import { useQuerySync } from '@/composables/useQuerySync'
import { useConfirm } from '@/composables/useConfirm'
import {
  useCompanyImport,
  IMPORT_ALIASES,
  IMPORT_COLUMNS,
  IMPORT_REQUIRED_COLUMNS,
  IMPORT_TEMPLATE_NAME,
  IMPORT_TEMPLATE_ROWS
} from '@/composables/useCompanyImport'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import { COMPANY_TYPE_OPTIONS, COUNTRY_OPTIONS, LEAD_STATUS_OPTIONS, LEAD_STATUSES, SOURCE_TYPE_OPTIONS } from '@/utils/constants'
import { fmtDate } from '@/utils/format'
import { downloadCsv } from '@/utils/export'
import { CRM_INDUSTRIES } from '@/components/crm/shared'
import type { FilterField, FilterValues, TableColumn } from '@/components/common/types'
import type { CompanyRow, CompanyStats } from '@/types'

const { t } = useI18n()
const router = useRouter()
const confirm = useConfirm()
const { state } = useQuerySync({
  keyword: '',
  country: '',
  industry: '',
  companyType: '',
  grade: '',
  status: '',
  source: '',
  archived: ''
})

const GRADES = [
  { grade: 'A' as const, labelKey: 'crm.companies.statA', subKey: 'crm.companies.statSubA' },
  { grade: 'B' as const, labelKey: 'crm.companies.statB', subKey: 'crm.companies.statSubB' },
  { grade: 'C' as const, labelKey: 'crm.companies.statC', subKey: 'crm.companies.statSubC' },
  { grade: 'D' as const, labelKey: 'crm.companies.statD', subKey: 'crm.companies.statSubD' }
]

const stats = ref<CompanyStats | null>(null)
const table = useTable<CompanyRow>(
  async (query) => {
    try {
      const page = await companiesApi.list(query)
      stats.value = page.stats
      return page
    } catch (e) {
      stats.value = null
      throw e
    }
  },
  { params: nonEmpty(state), size: 10 }
)

function nonEmpty(values: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(values)) if (v !== '') out[k] = v
  return out
}

const statusItems = computed(() => [
  { value: '', label: t('crm.companies.tabActive'), count: stats.value?.total ?? null },
  { value: '1', label: t('crm.companies.tabArchived'), count: stats.value?.archived ?? null }
])

const fields = computed<FilterField[]>(() => [
  { key: 'keyword', label: t('crm.companies.fKeyword'), placeholder: t('crm.companies.fKeywordHint') },
  { key: 'country', label: t('crm.companies.fCountry'), type: 'select', options: COUNTRY_OPTIONS.map((c) => ({ value: c.code, label: c.name })) },
  { key: 'industry', label: t('crm.companies.fIndustry'), type: 'select', options: CRM_INDUSTRIES.map((i) => ({ value: i, label: i })) },
  { key: 'companyType', label: t('crm.companies.fType'), type: 'select', options: COMPANY_TYPE_OPTIONS.map((i) => ({ value: i, label: i })) },
  {
    key: 'grade',
    label: t('crm.companies.fGrade'),
    type: 'select',
    options: [...['A', 'B', 'C', 'D'].map((g) => ({ value: g, label: g })), { value: 'UNKNOWN', label: t('crm.companies.notGradedOption') }]
  },
  { key: 'status', label: t('crm.companies.fStatus'), type: 'select', options: LEAD_STATUSES.map((s) => ({ value: s, label: t(`common.enums.leadStatus.${s}`) })) },
  { key: 'source', label: t('crm.companies.fSource'), type: 'select', options: SOURCE_TYPE_OPTIONS.map((s) => ({ value: s.value, label: t(s.labelKey) })) }
])

const filterValues = ref<FilterValues>({})

const columns = computed<TableColumn[]>(() => [
  { key: 'companyName', label: t('crm.companies.colName'), sortable: true },
  { key: 'countryCode', label: t('crm.companies.colCountry'), sortable: true, nowrap: true },
  { key: 'website', label: t('crm.companies.colWebsite') },
  { key: 'contacts', label: t('crm.companies.colContacts'), sortable: true },
  { key: 'leadGrade', label: t('crm.companies.colGrade'), sortable: true },
  { key: 'leadStatus', label: t('crm.companies.colStatus'), sortable: true, nowrap: true },
  { key: 'source', label: t('crm.companies.colSource'), sortable: true, nowrap: true },
  { key: 'lastContactAt', label: t('crm.companies.colLastContact'), sortable: true, nowrap: true },
  { key: 'nextFollowupAt', label: t('crm.companies.colNextFollowup'), sortable: true, nowrap: true },
  { key: 'actions', label: t('crm.companies.colActions'), align: 'right' }
])

function applyFilters(values: FilterValues): void {
  Object.assign(state, { keyword: '', country: '', industry: '', companyType: '', grade: '', status: '', source: '' }, values)
}
function onArchived(value: string): void {
  state.archived = value
}
function pickGrade(grade: string): void {
  state.archived = ''
  state.grade = grade
}
watch(state, (v) => void table.query(nonEmpty(v)))

function isOverdue(at: string): boolean {
  const d = new Date(at)
  d.setHours(0, 0, 0, 0)
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  return d.getTime() < now.getTime()
}

// ---------------------------------------------------------------- dialogs

const formOpen = ref(false)
const editing = ref<CompanyRow | null>(null)
const archiveOpen = ref(false)
const archiveTarget = ref<CompanyRow | null>(null)
const exportOpen = ref(false)

function openCreate(): void {
  editing.value = null
  formOpen.value = true
}
function openEdit(row: CompanyRow): void {
  editing.value = row
  formOpen.value = true
}
function go(id: number): void {
  void router.push(`/crm/companies/${id}`)
}
function onSaved(): void {
  void table.reload({ silent: true })
}
function reloadAll(): void {
  formOpen.value = false
  void table.load()
}
function askArchive(row: CompanyRow): void {
  archiveTarget.value = row
  archiveOpen.value = true
}
function afterArchive(): void {
  void table.reload({ silent: true })
}

async function restore(row: CompanyRow): Promise<void> {
  const okToRestore = await confirm({
    title: t('crm.companies.restoreTitle'),
    message: t('crm.companies.restoreMessage', { name: row.companyName }),
    detail: t('crm.companies.restoreDetail'),
    confirmText: t('crm.companies.restoreConfirm')
  })
  if (!okToRestore) return
  try {
    await companiesApi.restore(row.id)
    ElMessage.success(t('crm.companies.restored', { name: row.companyName }))
    await table.reload({ silent: true })
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

// ---------------------------------------------------------------- export / bulk

const exportColumns = computed(() => [
  { key: 'id', label: 'Company ID' },
  { key: 'companyName', label: t('crm.companies.colName') },
  { key: 'legalName', label: t('crm.info.legalName') },
  { key: 'website', label: t('crm.companies.colWebsite') },
  { key: 'countryCode', label: t('crm.companies.colCountry') },
  { key: 'city', label: t('crm.info.city') },
  { key: 'industry', label: t('crm.companies.fIndustry') },
  { key: 'companyType', label: t('crm.companies.fType') },
  { key: 'contacts', label: t('crm.companies.colContacts') },
  { key: 'leadGrade', label: t('crm.companies.colGrade') },
  { key: 'leadStatus', label: t('crm.companies.colStatus') },
  { key: 'source', label: t('crm.companies.colSource') },
  { key: 'lastContactAt', label: t('crm.companies.colLastContact') },
  { key: 'nextFollowupAt', label: t('crm.companies.colNextFollowup') },
  { key: 'createdAt', label: t('crm.info.created') }
])

async function exportRows(): Promise<CompanyRow[]> {
  // 导出要全量行，但 API 的 size 上限是 100（J06 契约 PAGE_SIZE_EXCEEDED）：
  // 按页走完整结果集，不再依赖超大页。
  const collected: CompanyRow[] = []
  let total = Number.POSITIVE_INFINITY
  let page = 1
  const base = { ...table.params, ...(table.sort ? { sort: table.sort } : {}) }
  for (;;) {
    const current = await companiesApi.list({ ...base, page, size: 100 })
    collected.push(...current.records)
    total = current.total
    if (collected.length >= total || current.records.length === 0) break
    page += 1
  }
  return collected
}

function onExported(count: number): void {
  ElMessage.success(t('crm.companies.exported', { count }))
}

function selectedRows(keys: RowKey[]): CompanyRow[] {
  return table.rows.filter((r) => keys.includes(r.id))
}

function exportSelected(keys: RowKey[]): void {
  const rows = selectedRows(keys)
  if (!rows.length) return
  downloadCsv('companies-selected.csv', exportColumns.value, rows)
  ElMessage.success(t('crm.companies.exported', { count: rows.length }))
}

async function archiveSelected(keys: RowKey[]): Promise<void> {
  const rows = selectedRows(keys).filter((r) => !r.archived)
  if (!rows.length) return
  const tasks = rows.reduce((s, r) => s + r.openFollowups, 0)
  const okToArchive = await confirm({
    title: t('crm.companies.bulkArchiveTitle', { n: rows.length }),
    message: t('crm.companies.bulkArchiveMessage'),
    detail: `${t('crm.companies.bulkArchiveDetail')}${tasks ? ` ${t('crm.companies.archiveTasks', { n: tasks })}` : ''}`,
    danger: true,
    confirmText: t('crm.companies.archiveConfirm')
  })
  if (!okToArchive) return
  let done = 0
  for (const row of rows) {
    try {
      await companiesApi.archive(row.id)
      done++
    } catch (e: unknown) {
      ElMessage.error(`${row.companyName}: ${toApiError(e).message}`)
    }
  }
  table.clearSelection()
  ElMessage.warning(t('crm.companies.bulkArchived', { n: done }))
  await table.reload({ silent: true })
}

// ---------------------------------------------------------------- import (T09 pipeline)

const { open: importOpen, preview, onPreview, onConfirm } = useCompanyImport()
</script>

<style scoped>
.crm-companies {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: hidden;
}
/* Element Plus wraps icon + label in one <span>; space them inside it. */
.crm-companies :deep(.el-button > span) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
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
  /* Flex item: allow the table wrapper to shrink and scroll inside on narrow screens. */
  min-width: 0;
}
.card-body {
  padding: 16px 20px 20px;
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
.link {
  color: var(--pcb-primary);
  text-decoration: none;
}
.link:hover {
  text-decoration: underline;
}
.strong {
  font-weight: 500;
}
.ellipsis {
  display: block;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
.fu-over {
  color: var(--pcb-danger);
  font-weight: 500;
}
@media (max-width: 1024px) {
  .stats {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
