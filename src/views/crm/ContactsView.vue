<template>
  <div class="crm-contacts">
    <PageHeader :title="t('crm.contacts.title')" :subtitle="t('crm.contacts.subtitle')">
      <template #actions>
        <el-button @click="importOpen = true"><Upload :size="14" aria-hidden="true" /> {{ t('crm.contacts.importBtn') }}</el-button>
        <el-button @click="exportOpen = true"><Download :size="14" aria-hidden="true" /> {{ t('crm.contacts.exportBtn') }}</el-button>
        <el-button type="primary" @click="openCreate"><Plus :size="14" aria-hidden="true" /> {{ t('crm.contacts.addBtn') }}</el-button>
      </template>
    </PageHeader>

    <div class="stats">
      <StatCard
        :label="t('crm.contacts.statTotal')"
        :value="stats?.total ?? null"
        :sub="t('crm.contacts.statSubTotal')"
        :icon="Users"
        clickable
        @click="pickContactability('')"
      />
      <StatCard
        v-for="s in STATS"
        :key="s.state"
        :label="t(s.labelKey)"
        :value="stats?.[s.field] ?? null"
        :sub="t(s.subKey)"
        clickable
        @click="pickContactability(s.state)"
      />
    </div>

    <section class="card">
      <div class="card-body">
        <div class="bar">
          <StatusBar :items="statusItems" :model-value="state.archived === '1' ? '1' : ''" :label="t('crm.contacts.statusLabel')" @change="onArchived" />
          <span class="sp" />
          <span v-if="companyName" class="chip">
            <StatusTag :value="String(state.companyId)" :label="t('crm.contacts.companyChip', { name: companyName })" tone="info" />
            <el-button link size="small" :aria-label="t('crm.contacts.clearCompany')" @click="clearCompany">
              <X :size="13" aria-hidden="true" />
            </el-button>
          </span>
        </div>

        <FilterPanel v-model="filterValues" :fields="fields" :label="t('crm.contacts.title')" @search="applyFilters" />

        <DataTable
          :table="table"
          :columns="columns"
          :caption="t('crm.contacts.title')"
          :empty-text="t('crm.contacts.empty')"
          :empty-hint="t('crm.contacts.emptyHint')"
          row-key="id"
          selectable
        >
          <template #bulk="{ selected }">
            <el-button size="small" @click="exportSelected(selected)">{{ t('crm.contacts.bulkExport') }}</el-button>
            <el-button size="small" type="danger" plain @click="archiveSelected(selected)">{{ t('crm.contacts.bulkArchive') }}</el-button>
          </template>

          <template #cell-fullName="{ row }">
            <b>{{ row.fullName }}</b>
            <div class="small muted mono">{{ row.id }}{{ row.department ? ` · ${row.department}` : '' }}</div>
          </template>
          <template #cell-companyName="{ row }">
            <RouterLink class="link ellipsis" :to="`/crm/companies/${row.companyId}`" :title="row.companyName">{{ row.companyName }}</RouterLink>
            <StatusTag v-if="row.companyArchived" value="ARCHIVED" :label="t('crm.contacts.archivedTag')" tone="neutral" />
          </template>
          <template #cell-jobTitle="{ row }">{{ row.jobTitle ?? DASH }}</template>
          <template #cell-email="{ row }">
            <template v-if="row.email">
              {{ row.email }}
              <StatusTag v-if="row.crossCompanyEmail.length" value="SHARED" :label="t('crm.contacts.shared')" tone="warning" :title="t('crm.contacts.sharedTitle', { ids: row.crossCompanyEmail.join(', #') })" />
            </template>
            <span v-else class="muted">{{ t('crm.contacts.noEmailCell') }}</span>
          </template>
          <template #cell-phone="{ row }">{{ row.phone ?? DASH }}</template>
          <template #cell-linkedinUrl="{ row }">
            <a v-if="row.linkedinUrl" class="link" :href="row.linkedinUrl" target="_blank" rel="noopener noreferrer">{{ t('crm.contacts.profile') }}</a>
            <span v-else class="muted">{{ DASH }}</span>
          </template>
          <template #cell-emailStatus="{ row }">
            <StatusTag v-if="row.emailStatus" :value="row.emailStatus" :options="EMAIL_VERIFICATION_OPTIONS" />
            <span v-else class="muted small">{{ t('crm.contacts.noEmailCell') }}</span>
          </template>
          <template #cell-contactability="{ row }">
            <StatusTag
              :value="row.contactability.state"
              :label="t(`crm.enum.contactability.${row.contactability.state}`)"
              :tone="CONTACTABILITY_TONE[row.contactability.state]"
              :title="row.contactability.reason"
            />
          </template>
          <template #cell-source="{ row }"><span class="small">{{ row.sourceLabel }}</span></template>
          <template #cell-actions="{ row }">
            <div class="acts">
              <el-button v-if="row.archived" link size="small" @click="restore(row)">{{ t('crm.common.restore') }}</el-button>
              <template v-else>
                <el-button link size="small" @click="openEdit(row)">{{ t('crm.common.edit') }}</el-button>
                <el-button link size="small" type="danger" @click="askArchive(row)">{{ t('crm.common.archive') }}</el-button>
              </template>
            </div>
          </template>
        </DataTable>
      </div>
    </section>

    <ContactFormDialog v-model="formOpen" :contact="editing" @saved="onSaved" />

    <ExportDialog v-model="exportOpen" :columns="exportColumns" filename="contacts.csv" :get-rows="exportRows" @exported="onExported" />

    <ImportDialog
      v-model="importOpen"
      :title="t('crm.contacts.importTitle')"
      :required-columns="IMPORT_REQUIRED_COLUMNS"
      :header-aliases="IMPORT_ALIASES"
      :template-columns="IMPORT_COLUMNS"
      :template-rows="IMPORT_TEMPLATE_ROWS"
      template-name="contact-import-template.csv"
      :on-preview="onPreview"
      :on-confirm="onConfirm"
    >
      <template #preview><ContactImportPreview v-if="preview" :preview="preview" /></template>
    </ImportDialog>
  </div>
</template>

<script setup lang="ts">
/**
 * Contacts (T11; prototype pages-crm.js `contacts`).
 *
 * - 5 stat cards count the active contacts by contactability (OK / UNVERIFIED / BLOCKED / NO_EMAIL)
 *   and act as filters; Active / Archived switch; the company filter arrives from the Companies page
 *   (`?companyId=`) and is shown as a removable chip.
 * - Contactability is computed by the API (archive → DNC → no email → unsubscribed → bounced →
 *   invalid → unverified → OK). Emails are never guessed: a contact without one says "No email".
 * - Import matches companies by exact website domain only; new addresses start as UNVERIFIED.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Download, Plus, Upload, Users, X } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatusBar from '@/components/common/StatusBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import DataTable from '@/components/common/DataTable.vue'
import ExportDialog from '@/components/common/ExportDialog.vue'
import ImportDialog from '@/components/common/ImportDialog.vue'
import ContactFormDialog from '@/components/crm/ContactFormDialog.vue'
import ContactImportPreview from '@/components/crm/ContactImportPreview.vue'
import { CONTACT_SOURCE_OPTIONS, CONTACTABILITY_TONE, CRM_TITLES } from '@/components/crm/shared'
import { useTable, type RowKey } from '@/composables/useTable'
import { useQuerySync } from '@/composables/useQuerySync'
import { useConfirm } from '@/composables/useConfirm'
import { contactsApi } from '@/api/modules/contacts'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import { EMAIL_VERIFICATION_OPTIONS, MANUAL_EMAIL_STATUSES } from '@/utils/constants'
import { DASH } from '@/utils/format'
import { downloadCsv } from '@/utils/export'
import type { FilterField, FilterValues, ImportContext, ImportPreview, TableColumn } from '@/components/common/types'
import type { ContactImportPreview as Preview, ContactRow, ContactStats } from '@/types'

const { t } = useI18n()
const confirm = useConfirm()

const { state } = useQuerySync({
  keyword: '',
  companyId: '',
  jobTitle: '',
  status: '',
  source: '',
  contactability: '',
  archived: ''
})

const STATS = [
  { state: 'OK', field: 'contactable', labelKey: 'crm.contacts.statContactable', subKey: 'crm.contacts.statSubContactable' },
  { state: 'UNVERIFIED', field: 'unverified', labelKey: 'crm.contacts.statUnverified', subKey: 'crm.contacts.statSubUnverified' },
  { state: 'BLOCKED', field: 'blocked', labelKey: 'crm.contacts.statBlocked', subKey: 'crm.contacts.statSubBlocked' },
  { state: 'NO_EMAIL', field: 'noEmail', labelKey: 'crm.contacts.statNoEmail', subKey: 'crm.contacts.statSubNoEmail' }
] as const

const stats = ref<ContactStats | null>(null)
const table = useTable<ContactRow>(
  async (query) => {
    try {
      const page = await contactsApi.list(query)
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
  { value: '', label: t('crm.contacts.tabActive'), count: stats.value?.total ?? null },
  { value: '1', label: t('crm.contacts.tabArchived'), count: stats.value?.archived ?? null }
])

const fields = computed<FilterField[]>(() => [
  { key: 'keyword', label: t('crm.contacts.fKeyword'), placeholder: t('crm.contacts.fKeywordHint') },
  {
    key: 'jobTitle',
    label: t('crm.contacts.fJobTitle'),
    type: 'select',
    options: [...CRM_TITLES.map((j) => ({ value: j, label: j })), { value: 'OTHER', label: t('crm.contacts.fJobTitleOther') }]
  },
  {
    key: 'status',
    label: t('crm.contacts.fStatus'),
    type: 'select',
    options: [
      ...MANUAL_EMAIL_STATUSES.map((s) => ({ value: s, label: t(`common.enums.emailStatus.${s}`) })),
      { value: 'BOUNCED', label: t('common.enums.emailStatus.BOUNCED') },
      { value: 'UNSUBSCRIBED', label: t('common.enums.emailStatus.UNSUBSCRIBED') },
      { value: 'NONE', label: t('crm.contacts.fStatusNone') }
    ]
  },
  { key: 'source', label: t('crm.contacts.fSource'), type: 'select', options: CONTACT_SOURCE_OPTIONS.map((s) => ({ value: s.value, label: t(s.labelKey) })) }
])

const filterValues = ref<FilterValues>({})

const columns = computed<TableColumn[]>(() => [
  { key: 'fullName', label: t('crm.contacts.colName'), sortable: true, nowrap: true, width: '180px' },
  { key: 'companyName', label: t('crm.contacts.colCompany'), sortable: true },
  { key: 'jobTitle', label: t('crm.contacts.colJobTitle'), sortable: true, nowrap: true },
  { key: 'email', label: t('crm.contacts.colEmail'), sortable: true, nowrap: true },
  { key: 'phone', label: t('crm.contacts.colPhone'), nowrap: true },
  { key: 'linkedinUrl', label: t('crm.contacts.colLinkedin') },
  { key: 'emailStatus', label: t('crm.contacts.colEmailStatus'), sortable: true, nowrap: true },
  { key: 'contactability', label: t('crm.contacts.colContactability'), nowrap: true },
  { key: 'source', label: t('crm.contacts.colSource'), sortable: true },
  { key: 'actions', label: t('crm.contacts.colActions'), align: 'right' }
])

function applyFilters(values: FilterValues): void {
  Object.assign(state, { keyword: '', jobTitle: '', status: '', source: '' }, values)
}
function onArchived(value: string): void {
  state.archived = value
}
function pickContactability(value: string): void {
  state.contactability = state.contactability === value ? '' : value
}
watch(state, (v) => void table.query(nonEmpty(v)))

// ---------------------------------------------------------------- company chip

const companyName = ref('')

watch(
  () => state.companyId,
  async (id) => {
    if (!id) {
      companyName.value = ''
      return
    }
    try {
      companyName.value = (await companiesApi.get(Number(id))).companyName
    } catch {
      companyName.value = `#${id}`
    }
  },
  { immediate: true }
)

function clearCompany(): void {
  state.companyId = ''
}

// ---------------------------------------------------------------- dialogs

const formOpen = ref(false)
const editing = ref<ContactRow | null>(null)
const exportOpen = ref(false)

function openCreate(): void {
  editing.value = null
  formOpen.value = true
}
function openEdit(row: ContactRow): void {
  editing.value = row
  formOpen.value = true
}
function onSaved(): void {
  void table.reload({ silent: true })
}

async function restore(row: ContactRow): Promise<void> {
  try {
    await contactsApi.restore(row.id)
    ElMessage.success(t('crm.contacts.restored', { name: row.fullName }))
    await table.reload({ silent: true })
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

async function askArchive(row: ContactRow): Promise<void> {
  const ok = await confirm({
    title: t('crm.contacts.archiveTitle'),
    message: t('crm.contacts.archiveMessage', { name: row.fullName }),
    detail: t('crm.contacts.archiveDetail'),
    danger: true,
    confirmText: t('crm.contacts.archiveConfirm')
  })
  if (!ok) return
  try {
    await contactsApi.archive(row.id)
    ElMessage.warning(t('crm.contacts.archived', { name: row.fullName }))
    await table.reload({ silent: true })
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

// ---------------------------------------------------------------- export / bulk

const exportColumns = computed(() => [
  { key: 'id', label: 'Contact ID' },
  { key: 'fullName', label: t('crm.contacts.colName') },
  { key: 'firstName', label: t('crm.contacts.firstName') },
  { key: 'lastName', label: t('crm.contacts.lastName') },
  { key: 'companyName', label: t('crm.contacts.colCompany') },
  { key: 'jobTitle', label: t('crm.contacts.colJobTitle') },
  { key: 'department', label: t('crm.contacts.department') },
  { key: 'email', label: t('crm.contacts.colEmail') },
  { key: 'emailStatus', label: t('crm.contacts.colEmailStatus') },
  { key: 'phone', label: t('crm.contacts.colPhone') },
  { key: 'linkedinUrl', label: t('crm.contacts.colLinkedin') },
  { key: 'country', label: t('crm.companies.fCountry') },
  { key: 'source', label: t('crm.contacts.colSource') }
])

async function exportRows(): Promise<ContactRow[]> {
  const query = { ...table.params, page: 1, size: 100000, ...(table.sort ? { sort: table.sort } : {}) }
  const page = await contactsApi.list(query)
  return page.records
}

function onExported(count: number): void {
  ElMessage.success(t('crm.contacts.exported', { count }))
}

function selectedRows(keys: RowKey[]): ContactRow[] {
  return table.rows.filter((r) => keys.includes(r.id))
}

function exportSelected(keys: RowKey[]): void {
  const rows = selectedRows(keys)
  if (!rows.length) return
  downloadCsv('contacts-selected.csv', exportColumns.value, rows)
  ElMessage.success(t('crm.contacts.exported', { count: rows.length }))
}

async function archiveSelected(keys: RowKey[]): Promise<void> {
  const rows = selectedRows(keys).filter((r) => !r.archived)
  if (!rows.length) return
  const ok = await confirm({
    title: t('crm.contacts.bulkArchiveTitle', { n: rows.length }),
    message: t('crm.contacts.bulkArchiveMessage'),
    detail: t('crm.contacts.bulkArchiveDetail'),
    danger: true,
    confirmText: t('crm.contacts.archiveConfirm')
  })
  if (!ok) return
  let done = 0
  for (const row of rows) {
    try {
      await contactsApi.archive(row.id)
      done++
    } catch (e: unknown) {
      ElMessage.error(`${row.fullName}: ${toApiError(e).message}`)
    }
  }
  table.clearSelection()
  ElMessage.warning(t('crm.contacts.bulkArchived', { n: done }))
  await table.reload({ silent: true })
}

// ---------------------------------------------------------------- import

const importOpen = ref(false)
const preview = ref<Preview | null>(null)

const IMPORT_REQUIRED_COLUMNS = ['company_domain', 'full_name']
const IMPORT_COLUMNS = ['company_domain', 'full_name', 'first_name', 'last_name', 'job_title', 'department', 'email', 'phone']
const IMPORT_ALIASES: Record<string, string> = {
  name: 'full_name',
  fullname: 'full_name',
  domain: 'company_domain',
  website: 'company_domain',
  company_website: 'company_domain',
  title: 'job_title',
  position: 'job_title',
  mail: 'email',
  e_mail: 'email'
}
const IMPORT_TEMPLATE_ROWS = [
  {
    company_domain: 'demo01.example',
    full_name: '[DEMO] Example Buyer',
    first_name: '',
    last_name: '',
    job_title: 'Purchasing Manager',
    department: 'Purchasing',
    email: 'purchasing@demo01.example',
    phone: ''
  }
]

async function onPreview(ctx: ImportContext): Promise<ImportPreview> {
  try {
    preview.value = await contactsApi.importPreview(payloadOf(ctx))
    return { canImport: preview.value.create > 0, message: t('crm.contacts.importHint'), tone: 'info' }
  } catch (e: unknown) {
    preview.value = null
    throw toApiError(e)
  }
}

async function onConfirm(ctx: ImportContext): Promise<boolean> {
  try {
    const res = await contactsApi.batchImport(payloadOf(ctx))
    ElMessage({
      type: res.failed ? 'warning' : 'success',
      message: t('crm.contacts.importDone', { id: res.id, created: res.created, failed: res.failed })
    })
    await table.reload({ silent: true })
    return true
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
    return false
  }
}

function payloadOf(ctx: ImportContext) {
  return {
    fileName: ctx.fileName,
    headers: ctx.headers,
    rows: ctx.rows,
    delimiter: ctx.delimiter,
    source: ctx.source,
    license: ctx.license,
    idempotencyKey: ctx.key
  }
}
</script>

<style scoped>
.crm-contacts {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: hidden;
}
.crm-contacts :deep(.el-button > span) {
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
  min-width: 0;
}
.card-body {
  padding: 16px 20px 20px;
}
.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
.bar :deep(.statusbar) {
  margin: 0;
}
.sp {
  flex: 1;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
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
.mono {
  font-family: var(--pcb-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
}
.ellipsis {
  display: block;
  max-width: 200px;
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
