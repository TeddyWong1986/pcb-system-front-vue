<template>
  <div class="crm-trades">
    <PageHeader :title="t('crm.tradeRecords.title')" :subtitle="t('crm.tradeRecords.subtitle')">
      <template #actions>
        <el-button @click="importOpen = true"><Upload :size="14" aria-hidden="true" /> {{ t('crm.tradeRecords.importBtn') }}</el-button>
        <el-button @click="exportOpen = true"><Download :size="14" aria-hidden="true" /> {{ t('crm.tradeRecords.exportBtn') }}</el-button>
      </template>
    </PageHeader>

    <el-alert type="warning" :closable="false" show-icon :title="t('crm.tradeRecords.banner')" />

    <div class="stats">
      <StatCard
        :label="t('crm.tradeRecords.statTotal')"
        :value="stats?.total ?? null"
        :sub="stats?.currencies.length ? t('crm.tradeRecords.statSubCurrencies', { list: stats.currencies.join(', ') }) : t('crm.tradeRecords.statSubTotalNoValues')"
        :icon="FileText"
      />
      <StatCard
        :label="t('crm.tradeRecords.statLinked')"
        :value="stats?.linked ?? null"
        :sub="t('crm.tradeRecords.statSubLinked')"
        clickable
        @click="pick('link', 'LINKED')"
      />
      <StatCard
        :label="t('crm.tradeRecords.statUnlinked')"
        :value="stats?.unlinked ?? null"
        :sub="t('crm.tradeRecords.statSubUnlinked')"
        clickable
        @click="pick('link', 'UNLINKED')"
      />
      <StatCard
        :label="t('crm.tradeRecords.statPcb')"
        :value="stats?.pcbHs ?? null"
        :sub="t('crm.tradeRecords.statSubPcb')"
        clickable
        @click="pick('relevance', 'PCB_HS')"
      />
      <StatCard :label="t('crm.tradeRecords.statUnknownValue')" :value="stats?.unknownValue ?? null" :sub="t('crm.tradeRecords.statSubUnknownValue')" />
    </div>

    <section class="card">
      <div class="card-body">
        <div v-if="companyName" class="bar">
          <StatusTag :value="String(state.companyId)" :label="t('crm.contacts.companyChip', { name: companyName })" tone="info" />
          <el-button link size="small" :aria-label="t('crm.contacts.clearCompany')" @click="state.companyId = ''">
            <X :size="13" aria-hidden="true" />
          </el-button>
        </div>

        <FilterPanel v-model="filterValues" :fields="fields" :label="t('crm.tradeRecords.title')" @search="applyFilters" />

        <DataTable
          :table="table"
          :columns="columns"
          :caption="t('crm.tradeRecords.title')"
          :empty-text="t('crm.tradeRecords.empty')"
          :empty-hint="t('crm.tradeRecords.emptyHint')"
          row-key="id"
          selectable
        >
          <template #bulk="{ selected }">
            <el-button size="small" @click="exportSelected(selected)">{{ t('crm.tradeRecords.bulkExport') }}</el-button>
          </template>

          <template #cell-importer="{ row }">
            <div class="ellipsis strong" :title="row.importer">{{ row.importer }}</div>
            <div class="small mono muted">{{ row.id }}</div>
          </template>
          <template #cell-exporter="{ row }">
            <div class="ellipsis small" :title="row.exporter ?? ''">{{ row.exporter ?? DASH }}</div>
          </template>
          <template #cell-description="{ row }">
            <div class="ellipsis small" :title="row.description ?? ''">{{ row.description ?? DASH }}</div>
            <StatusTag :value="row.pcbRelevance" :options="RELEVANCE_OPTIONS" />
          </template>
          <template #cell-hsCode="{ row }"><span class="mono">{{ row.hsCode }}</span></template>
          <template #cell-destinationCountry="{ row }">
            {{ row.originCountry ?? DASH }} → {{ row.destinationCountry ?? DASH }}
          </template>
          <template #cell-shipmentDate="{ row }">{{ row.shipmentDate }}</template>
          <template #cell-quantity="{ row }">
            <template v-if="row.quantity !== null">
              {{ row.quantity.toLocaleString('en-US') }}
              <span class="small muted">{{ row.quantityUnit ?? t('crm.tradeRecords.unknown') }}</span>
            </template>
            <span v-else class="muted">{{ t('crm.tradeRecords.unknown') }}</span>
          </template>
          <template #cell-value="{ row }">
            <span v-if="row.value !== null">{{ moneyText(row.value, row.currency, t('crm.tradeRecords.unknown')) }}</span>
            <span v-else class="muted">{{ t('crm.tradeRecords.unknown') }}</span>
          </template>
          <template #cell-provider="{ row }">
            <div class="ellipsis small" :title="row.provider">{{ row.provider }}</div>
          </template>
          <template #cell-companyId="{ row }">
            <template v-if="row.companyId">
              <RouterLink class="link ellipsis" :to="`/crm/companies/${row.companyId}`" :title="row.companyName ?? ''">
                {{ row.companyName }}
              </RouterLink>
              <span class="small muted">{{ row.linkedBy === 'MANUAL' ? t('crm.tradeRecords.linkedByManual') : t('crm.tradeRecords.linkedByDomain') }}</span>
            </template>
            <StatusTag v-else value="UNLINKED" :label="t('crm.tradeRecords.linkUnlinked')" tone="warning" />
          </template>
          <template #cell-actions="{ row }">
            <div class="acts">
              <el-button link size="small" @click="openDetail(row.id)">{{ t('crm.common.view') }}</el-button>
              <el-button link size="small" @click="openLink(row)">{{ row.companyId ? t('crm.tradeRecords.changeBtn') : t('crm.tradeRecords.linkBtn') }}</el-button>
            </div>
          </template>
        </DataTable>
      </div>
    </section>

    <TradeRecordDrawer v-model="drawerOpen" :record-id="detailId" @link="openLink" @unlink="openUnlink" />
    <TradeLinkDialog v-model="linkOpen" :record="linkTarget" :mode="linkMode" @saved="afterLink" />

    <ExportDialog v-model="exportOpen" :columns="exportColumns" filename="trade-records.csv" :get-rows="exportRows" @exported="onExported" />

    <ImportDialog
      v-model="importOpen"
      :title="t('crm.tradeRecords.importTitle')"
      :required-columns="IMPORT_REQUIRED_COLUMNS"
      :header-aliases="IMPORT_ALIASES"
      :template-columns="IMPORT_COLUMNS"
      :template-rows="IMPORT_TEMPLATE_ROWS"
      template-name="customs-import-template.csv"
      :on-preview="onPreview"
      :on-confirm="onConfirm"
    >
      <template #preview><TradeImportPreview v-if="preview" :preview="preview" /></template>
    </ImportDialog>
  </div>
</template>

<script setup lang="ts">
/**
 * Trade Records (T11; prototype pages-crm.js `tradeRecords`).
 *
 * - Customs records are purchasing evidence, not proof of demand: PCB evidence is HS 8534 only,
 *   other codes stay "Needs verification", and unknown quantity / value stays Unknown (never 0).
 * - Currencies are never added together — the stat card lists them instead of a total.
 * - A record is linked to a company only by exact importer domain or by hand with written evidence;
 *   unlinking needs a reason. Both are recorded in the record history.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Download, FileText, Upload, X } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import DataTable from '@/components/common/DataTable.vue'
import ExportDialog from '@/components/common/ExportDialog.vue'
import ImportDialog from '@/components/common/ImportDialog.vue'
import TradeRecordDrawer from '@/components/crm/TradeRecordDrawer.vue'
import TradeLinkDialog from '@/components/crm/TradeLinkDialog.vue'
import TradeImportPreview from '@/components/crm/TradeImportPreview.vue'
import { RELEVANCE_OPTIONS, moneyText } from '@/components/crm/shared'
import { useTable, type RowKey } from '@/composables/useTable'
import { useQuerySync } from '@/composables/useQuerySync'
import { tradeApi } from '@/api/modules/trade'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import { COUNTRY_OPTIONS } from '@/utils/constants'
import { DASH } from '@/utils/format'
import { downloadCsv } from '@/utils/export'
import type { FilterField, FilterValues, ImportContext, ImportPreview, TableColumn } from '@/components/common/types'
import type { TradeImportPreview as Preview, TradeRecordRow, TradeRecordStats } from '@/types'

const { t } = useI18n()

const { state } = useQuerySync({
  keyword: '',
  hsCode: '',
  country: '',
  relevance: '',
  link: '',
  days: '',
  companyId: ''
})

const stats = ref<TradeRecordStats | null>(null)
const table = useTable<TradeRecordRow>(
  async (query) => {
    try {
      const page = await tradeApi.list(query)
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

const DAY_OPTIONS = [
  { value: '90', label: t('crm.tradeRecords.fDays90') },
  { value: '180', label: t('crm.tradeRecords.fDays180') },
  { value: '365', label: t('crm.tradeRecords.fDays365') }
]

const fields = computed<FilterField[]>(() => [
  { key: 'keyword', label: t('crm.tradeRecords.fKeyword'), placeholder: t('crm.tradeRecords.fKeywordHint') },
  { key: 'hsCode', label: t('crm.tradeRecords.fHs'), placeholder: t('crm.tradeRecords.fHsHint') },
  { key: 'country', label: t('crm.tradeRecords.fCountry'), type: 'select', options: COUNTRY_OPTIONS.map((c) => ({ value: c.code, label: c.name })) },
  { key: 'relevance', label: t('crm.tradeRecords.fRelevance'), type: 'select', options: RELEVANCE_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) })) },
  {
    key: 'link',
    label: t('crm.tradeRecords.fLink'),
    type: 'select',
    options: [
      { value: 'LINKED', label: t('crm.tradeRecords.linkLinked') },
      { value: 'UNLINKED', label: t('crm.tradeRecords.linkUnlinked') }
    ]
  },
  { key: 'days', label: t('crm.tradeRecords.fDays'), type: 'select', options: DAY_OPTIONS }
])

const filterValues = ref<FilterValues>({})

const columns = computed<TableColumn[]>(() => [
  { key: 'importer', label: t('crm.tradeRecords.colImporter'), sortable: true },
  { key: 'exporter', label: t('crm.tradeRecords.colExporter') },
  { key: 'description', label: t('crm.trade.colProduct') },
  { key: 'hsCode', label: t('crm.trade.colHs'), sortable: true, nowrap: true },
  { key: 'destinationCountry', label: t('crm.tradeRecords.colCountry'), nowrap: true },
  { key: 'shipmentDate', label: t('crm.tradeRecords.colShipment'), sortable: true, nowrap: true },
  { key: 'quantity', label: t('crm.trade.colQuantity'), sortable: true, nowrap: true },
  { key: 'value', label: t('crm.trade.colValue'), sortable: true, nowrap: true },
  { key: 'provider', label: t('crm.trade.colSource') },
  { key: 'companyId', label: t('crm.tradeRecords.colCompany') },
  { key: 'actions', label: t('crm.contacts.colActions'), align: 'right' }
])

function applyFilters(values: FilterValues): void {
  Object.assign(state, { keyword: '', hsCode: '', country: '', relevance: '', link: '', days: '' }, values)
}

/** A stat card toggles one filter: linked / unlinked / PCB evidence. */
function pick(key: 'link' | 'relevance', value: string): void {
  state[key] = state[key] === value ? '' : value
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

// ---------------------------------------------------------------- drawer / link

const drawerOpen = ref(false)
const detailId = ref<string | null>(null)
const linkOpen = ref(false)
const linkMode = ref<'link' | 'unlink'>('link')
const linkTarget = ref<TradeRecordRow | null>(null)

function openDetail(id: string): void {
  detailId.value = id
  drawerOpen.value = true
}

function openLink(row: TradeRecordRow): void {
  linkTarget.value = row
  linkMode.value = 'link'
  linkOpen.value = true
}

function openUnlink(row: TradeRecordRow): void {
  linkTarget.value = row
  linkMode.value = 'unlink'
  linkOpen.value = true
}

function afterLink(): void {
  void table.reload({ silent: true })
}

// ---------------------------------------------------------------- export / bulk

const exportOpen = ref(false)

const exportColumns = computed(() => [
  { key: 'id', label: 'Record ID' },
  { key: 'importer', label: t('crm.tradeRecords.colImporter') },
  { key: 'exporter', label: t('crm.tradeRecords.colExporter') },
  { key: 'description', label: t('crm.trade.colProduct') },
  { key: 'hsCode', label: t('crm.trade.colHs') },
  { key: 'originCountry', label: t('crm.trade.colExport') },
  { key: 'destinationCountry', label: t('crm.trade.colImport') },
  { key: 'shipmentDate', label: t('crm.tradeRecords.colShipment') },
  { key: 'quantity', label: t('crm.trade.colQuantity') },
  { key: 'quantityUnit', label: 'Unit' },
  { key: 'value', label: t('crm.trade.colValue') },
  { key: 'currency', label: t('crm.enum.currency') },
  { key: 'provider', label: t('crm.trade.colSource') },
  { key: 'sourceRecordId', label: 'Source record ID' },
  { key: 'companyId', label: t('crm.tradeRecords.colCompany') }
])

async function exportRows(): Promise<TradeRecordRow[]> {
  const query = { ...table.params, page: 1, size: 100000, ...(table.sort ? { sort: table.sort } : {}) }
  return (await tradeApi.list(query)).records
}

function onExported(count: number): void {
  ElMessage.success(t('crm.contacts.exported', { count }))
}

function exportSelected(keys: RowKey[]): void {
  const rows = table.rows.filter((r) => keys.includes(r.id))
  if (!rows.length) return
  downloadCsv('trade-records-selected.csv', exportColumns.value, rows)
  ElMessage.success(t('crm.contacts.exported', { count: rows.length }))
}

// ---------------------------------------------------------------- import

const importOpen = ref(false)
const preview = ref<Preview | null>(null)

const IMPORT_REQUIRED_COLUMNS = ['importer', 'hs_code', 'shipment_date']
const IMPORT_COLUMNS = [
  'record_id',
  'importer',
  'importer_domain',
  'exporter',
  'hs_code',
  'product_description',
  'shipment_date',
  'quantity',
  'quantity_unit',
  'trade_value',
  'currency',
  'origin_country',
  'destination_country'
]
const IMPORT_ALIASES: Record<string, string> = {
  buyer: 'importer',
  supplier: 'exporter',
  hs: 'hs_code',
  date: 'shipment_date',
  product: 'product_description',
  description: 'product_description',
  value: 'trade_value',
  importer_website: 'importer_domain'
}
const IMPORT_TEMPLATE_ROWS = [
  {
    record_id: 'V-0001',
    importer: '[DEMO] Example Circuits GmbH',
    importer_domain: 'example-circuits.example',
    exporter: '[DEMO] Example PCB Co., Ltd',
    hs_code: '853400',
    product_description: 'Printed circuit boards, multilayer',
    shipment_date: '2026-10-15',
    quantity: '5000',
    quantity_unit: 'PCS',
    trade_value: '12500',
    currency: 'USD',
    origin_country: 'CN',
    destination_country: 'DE'
  }
]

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

async function onPreview(ctx: ImportContext): Promise<ImportPreview> {
  try {
    preview.value = await tradeApi.importPreview(payloadOf(ctx))
    return { canImport: preview.value.valid > 0, message: t('crm.tradeRecords.importHint'), tone: 'info' }
  } catch (e: unknown) {
    preview.value = null
    throw toApiError(e)
  }
}

async function onConfirm(ctx: ImportContext): Promise<boolean> {
  try {
    const res = await tradeApi.importRecords(payloadOf(ctx))
    ElMessage({
      type: res.failed ? 'warning' : 'success',
      message: t('crm.tradeRecords.imported', { id: res.id, linked: res.linked, unlinked: res.unlinked, failed: res.failed })
    })
    await table.reload({ silent: true })
    return true
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
    return false
  }
}
</script>

<style scoped>
.crm-trades {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: hidden;
}
.crm-trades :deep(.el-button > span) {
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
  align-items: center;
  gap: 4px;
  margin-bottom: 10px;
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
.mono {
  font-family: var(--pcb-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
}
.ellipsis {
  max-width: 220px;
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
