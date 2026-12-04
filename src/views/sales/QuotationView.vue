<template>
  <section class="page">
    <header class="page__head">
      <div>
        <h1 class="page__title">{{ t('sales.quotation.title') }}</h1>
        <p class="page__sub">{{ t('sales.quotation.subtitle') }}</p>
      </div>
      <el-button type="primary" @click="formOpen = true">
        <Plus :size="16" aria-hidden="true" class="btn-icon" />{{ t('sales.quotation.newQuotation') }}
      </el-button>
    </header>

    <p class="qt__stats" role="status">
      {{ t('sales.quotation.statOpen') }}: <b>{{ currencyList(page?.openByCurrency) }}</b>
      <span class="qt__sep">·</span>
      {{ t('sales.quotation.statAccepted') }}: <b>{{ currencyList(page?.acceptedByCurrency) }}</b>
      <span class="qt__sep">·</span>
      <span class="qt__cur-note">{{ t('sales.quotation.currencyNote') }}</span>
    </p>

    <nav class="qt__status" role="tablist" :aria-label="t('sales.quotation.title')">
      <button
        v-for="s in statusTabs"
        :key="s.key"
        type="button"
        class="qt__tab"
        role="tab"
        :aria-selected="status === s.key"
        :class="{ 'qt__tab--on': status === s.key }"
        @click="setStatus(s.key)"
      >
        {{ s.label }} <span class="qt__count">{{ s.count }}</span>
      </button>
    </nav>

    <FilterPanel v-model="filters" :fields="filterFields" :label="t('sales.quotation.title')" @search="onSearch" />

    <DataTable :table="table" :columns="columns" :caption="t('sales.quotation.title')" :empty-text="t('sales.quotation.empty')" row-key="id">
      <template #cell-id="{ row }">
        <button type="button" class="qt__mono" @click="openDetail(row.id)">{{ row.id }}</button>
      </template>
      <template #cell-customer="{ row }">
        <RouterLink :to="`/crm/companies/${row.companyId}`" class="qt__link">{{ row.customer }}</RouterLink>
      </template>
      <template #cell-quantity="{ row }">{{ fmtNumber(row.quantity) }}</template>
      <template #cell-unitPrice="{ row }">{{ fmtUnitPrice(row.unitPrice) }}</template>
      <template #cell-totalAmount="{ row }">
        <b>{{ fmtMoneyValue(row.totalAmount, row.currency) }}</b>
      </template>
      <template #cell-validUntil="{ row }">
        {{ row.validUntil || DASH }}
        <span v-if="row.status === 'EXPIRED'" class="pcb-tag pcb-tag--warn qt__expired">{{ t('sales.quotation.expiredNote') }}</span>
      </template>
      <template #cell-status="{ row }">
        <StatusTag :value="row.status" :options="QUOTATION_STATUS_OPTIONS" />
      </template>
    </DataTable>

    <QuotationFormDialog v-model:open="formOpen" :editing="null" @saved="reload" />
    <QuotationDetailDrawer v-model:open="drawerOpen" :id="detailId" @changed="reload" @open-rfq="openRfq" />
  </section>
</template>

<script setup lang="ts">
/**
 * T16 Quotation list (prototype pages-sales.js `PCB_VIEWS.quotations`): per-currency open /
 * accepted sums (never cross-currency totals), status tabs, 9-column table. Deep link ?id=.
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import FilterPanel from '@/components/common/FilterPanel.vue'
import DataTable from '@/components/common/DataTable.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import QuotationFormDialog from '@/components/sales/QuotationFormDialog.vue'
import QuotationDetailDrawer from '@/components/sales/QuotationDetailDrawer.vue'
import { useTable } from '@/composables/useTable'
import { salesApi } from '@/api/modules/sales'
import { CURRENCIES, QUOTATION_STATUS_OPTIONS } from '@/utils/constants'
import { fmtNumber, DASH } from '@/utils/format'
import { currencyList, fmtMoneyValue } from '@/utils/sales'
import type { FilterField, FilterValues, TableColumn } from '@/components/common/types'
import type { Quotation, QuotationStatus } from '@/types'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const filters = ref<FilterValues>({ keyword: '', currency: '' })
const status = ref<QuotationStatus | ''>('')
const stats = ref<Record<string, number>>({})
const page = ref<QuotationsPageShaped | null>(null)
const formOpen = ref(false)
const drawerOpen = ref(false)
const detailId = ref<string | null>(null)

interface QuotationsPageShaped {
  openByCurrency: Record<string, number>
  acceptedByCurrency: Record<string, number>
}

const filterFields = computed<FilterField[]>(() => [
  { key: 'keyword', type: 'text', label: t('sales.quotation.search'), placeholder: t('sales.quotation.searchPh') },
  { key: 'currency', type: 'select', label: t('sales.opportunities.currency'), options: CURRENCIES.map((c) => ({ value: c, label: c })) }
])

const table = useTable<Quotation>(async (q) => {
  const res = await salesApi.listQuotations({ ...q, status: status.value || undefined })
  stats.value = res.stats
  page.value = res
  return { records: res.records, total: res.total, page: res.page, size: res.size }
})

const statusTabs = computed(() => {
  const all = [{ key: '' as QuotationStatus | '', label: t('common.ui.all'), count: stats.value.total ?? 0 }]
  return all.concat(
    QUOTATION_STATUS_OPTIONS.map((o) => ({ key: o.value as QuotationStatus | '', label: t(o.labelKey), count: stats.value[o.value] ?? 0 }))
  )
})

const columns = computed<TableColumn[]>(() => [
  { key: 'id', label: t('sales.quotation.colNumber'), sortable: true, width: '140px' },
  { key: 'customer', label: t('sales.quotation.colCustomer'), sortable: true },
  { key: 'product', label: t('sales.quotation.colProduct'), sortable: true },
  { key: 'quantity', label: t('sales.quotation.colQuantity'), sortable: true, align: 'right', width: '90px' },
  { key: 'unitPrice', label: t('sales.quotation.colUnitPrice'), sortable: true, align: 'right', width: '110px' },
  { key: 'currency', label: t('sales.quotation.colCurrency'), width: '80px' },
  { key: 'totalAmount', label: t('sales.quotation.colTotal'), sortable: true, align: 'right', width: '140px' },
  { key: 'validUntil', label: t('sales.quotation.colValidUntil'), sortable: true, width: '160px' },
  { key: 'status', label: t('sales.quotation.colStatus'), width: '120px' }
])

const fmtUnitPrice = (v: number): string => v.toLocaleString('en-US', { maximumFractionDigits: 4 })

function onSearch(v: FilterValues): void {
  filters.value = v
  void table.query({ ...v, status: status.value || undefined })
}

function setStatus(s: QuotationStatus | ''): void {
  status.value = s
  void table.query({ ...filters.value, status: s || undefined })
}

function reload(): void {
  void table.reload()
}

function openDetail(id: string): void {
  detailId.value = id
  drawerOpen.value = true
}

function openRfq(id: string): void {
  void router.push({ path: '/sales/rfq', query: { id } })
}

onMounted(() => {
  if (route.query.id) {
    openDetail(String(route.query.id))
    void router.replace({ query: { ...route.query, id: undefined } })
  }
  void table.load()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px 28px;
  min-width: 0;
}
.page__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.page__title {
  margin: 0;
  font-size: 20px;
}
.page__sub {
  margin: 4px 0 0;
  color: var(--pcb-text-secondary);
  font-size: 13px;
}
.qt__stats {
  margin: 0;
  font-size: 13px;
}
.qt__sep {
  margin: 0 6px;
  color: var(--pcb-text-secondary);
}
.qt__cur-note {
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
.qt__status {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.qt__tab {
  border: 1px solid var(--pcb-border);
  background: transparent;
  color: var(--pcb-text-secondary);
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12.5px;
  cursor: pointer;
}
.qt__tab--on {
  background: var(--pcb-primary-50);
  border-color: var(--pcb-primary-600);
  color: var(--pcb-primary-600);
  font-weight: 600;
}
.qt__count {
  margin-left: 4px;
  opacity: 0.85;
}
.qt__mono {
  border: 0;
  background: none;
  padding: 0;
  color: var(--pcb-primary-600);
  cursor: pointer;
  font-family: ui-monospace, monospace;
  font-size: 12.5px;
}
.qt__link {
  color: var(--pcb-primary);
  text-decoration: none;
}
.qt__expired {
  margin-left: 4px;
}
</style>
