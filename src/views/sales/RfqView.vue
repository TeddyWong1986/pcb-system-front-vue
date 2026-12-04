<template>
  <section class="page">
    <header class="page__head">
      <div>
        <h1 class="page__title">{{ t('sales.rfq.title') }}</h1>
        <p class="page__sub">{{ t('sales.rfq.subtitle') }}</p>
      </div>
      <el-button type="primary" @click="openForm(null)">
        <Plus :size="16" aria-hidden="true" class="btn-icon" />{{ t('sales.rfq.newRfq') }}
      </el-button>
    </header>

    <nav class="rfqv__status" role="tablist" :aria-label="t('sales.rfq.title')">
      <button
        v-for="s in statusTabs"
        :key="s.key"
        type="button"
        class="rfqv__tab"
        role="tab"
        :aria-selected="status === s.key"
        :class="{ 'rfqv__tab--on': status === s.key }"
        @click="setStatus(s.key)"
      >
        {{ s.label }} <span class="rfqv__count">{{ s.count }}</span>
      </button>
    </nav>

    <FilterPanel v-model="filters" :fields="filterFields" :label="t('sales.rfq.title')" @search="onSearch" />

    <DataTable :table="table" :columns="columns" :caption="t('sales.rfq.title')" :empty-text="t('sales.rfq.empty')" row-key="id">
      <template #cell-id="{ row }">
        <button type="button" class="rfqv__mono" @click="openDetail(row.id)">{{ row.id }}</button>
      </template>
      <template #cell-companyName="{ row }">
        <RouterLink :to="`/crm/companies/${row.companyId}`" class="rfqv__link">{{ row.companyName }}</RouterLink>
      </template>
      <template #cell-specText="{ row }">
        <span class="rfqv__spec">{{ row.specText || DASH }}</span>
      </template>
      <template #cell-quantity="{ row }">{{ fmtNumber(row.quantity) }}</template>
      <template #cell-status="{ row }">
        <StatusTag :value="row.status" :options="RFQ_STATUS_OPTIONS" />
      </template>
      <template #cell-quotesCount="{ row }">{{ row.quotes.length ? t('sales.rfq.quotesCount', { n: row.quotes.length }) : DASH }}</template>
      <template #cell-receivedAt="{ row }">{{ fmtDate(row.receivedAt) }}</template>
    </DataTable>

    <RfqFormDialog v-model:open="formOpen" :editing="editing" :from-email="fromEmail" :preset-company-id="presetCompanyId" :preset-opportunity-id="presetOpportunityId" @saved="onSaved" />
    <RfqDetailDrawer v-model:open="drawerOpen" :id="detailId" @changed="reload" @open-quotation="openQuotation" />
  </section>
</template>

<script setup lang="ts">
/**
 * T16 RFQ list (prototype pages-sales.js `PCB_VIEWS.rfq`): status tabs with counts, keyword
 * search, 9-column table; creating from an inbox email (?fromEmail=) opens the prefill form;
 * one RFQ per email — an existing one is opened instead. Deep links: ?id= opens the drawer.
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import FilterPanel from '@/components/common/FilterPanel.vue'
import DataTable from '@/components/common/DataTable.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import RfqFormDialog from '@/components/sales/RfqFormDialog.vue'
import RfqDetailDrawer from '@/components/sales/RfqDetailDrawer.vue'
import { useTable } from '@/composables/useTable'
import { salesApi } from '@/api/modules/sales'
import { RFQ_STATUS_OPTIONS } from '@/utils/constants'
import { fmtDate, fmtNumber, DASH } from '@/utils/format'
import type { FilterField, FilterValues, TableColumn } from '@/components/common/types'
import type { Rfq, RfqStatus } from '@/types'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const filters = ref<FilterValues>({ keyword: '' })
const status = ref<RfqStatus | ''>('')
const stats = ref<Record<string, number>>({})
const formOpen = ref(false)
const editing = ref<Rfq | null>(null)
const fromEmail = ref<number | null>(null)
const presetCompanyId = ref<number | null>(null)
const presetOpportunityId = ref<string | null>(null)
const drawerOpen = ref(false)
const detailId = ref<string | null>(null)

const filterFields = computed<FilterField[]>(() => [
  { key: 'keyword', type: 'text', label: t('sales.rfq.search'), placeholder: t('sales.rfq.searchPh') }
])

const table = useTable<Rfq>(async (q) => {
  const res = await salesApi.listRfqs({ ...q, status: status.value || undefined })
  stats.value = res.stats
  return { records: res.records, total: res.total, page: res.page, size: res.size }
})

const statusTabs = computed(() => {
  const all = [{ key: '' as RfqStatus | '', label: t('common.ui.all'), count: stats.value.total ?? 0 }]
  return all.concat(
    RFQ_STATUS_OPTIONS.map((o) => ({ key: o.value as RfqStatus | '', label: t(o.labelKey), count: stats.value[o.value] ?? 0 }))
  )
})

const columns = computed<TableColumn[]>(() => [
  { key: 'id', label: t('sales.rfq.colNumber'), sortable: true, width: '150px' },
  { key: 'companyName', label: t('sales.rfq.colCompany'), sortable: true },
  { key: 'contactName', label: t('sales.rfq.colContact'), sortable: true },
  { key: 'product', label: t('sales.rfq.colProduct'), sortable: true, width: '110px' },
  { key: 'specText', label: t('sales.rfq.colSpec') },
  { key: 'quantity', label: t('sales.rfq.colQuantity'), sortable: true, align: 'right', width: '90px' },
  { key: 'deliveryDate', label: t('sales.rfq.colDelivery'), sortable: true, width: '110px' },
  { key: 'status', label: t('sales.rfq.colStatus'), width: '120px' },
  { key: 'quotesCount', label: t('sales.rfq.quotations'), width: '110px' },
  { key: 'receivedAt', label: t('sales.rfq.colReceived'), sortable: true, width: '120px' }
])

function onSearch(v: FilterValues): void {
  filters.value = v
  void table.query({ ...v, status: status.value || undefined })
}

function setStatus(s: RfqStatus | ''): void {
  status.value = s
  void table.query({ ...filters.value, status: s || undefined })
}

function reload(): void {
  void table.reload()
}

function openForm(existing: Rfq | null): void {
  editing.value = existing
  formOpen.value = true
}

function openDetail(id: string): void {
  detailId.value = id
  drawerOpen.value = true
}

function openQuotation(id: string): void {
  void router.push({ path: '/sales/quotation', query: { id } })
}

/** saved with {id} only = "email already has RFQ X" — open it instead. */
function onSaved(rfq: Rfq): void {
  if (rfq.companyId == null && rfq.id) {
    openDetail(rfq.id)
    return
  }
  reload()
}

onMounted(() => {
  const q = route.query
  if (q.id) {
    openDetail(String(q.id))
    void router.replace({ query: { ...q, id: undefined } })
  }
  if (q.fromEmail) {
    fromEmail.value = Number(q.fromEmail)
    presetCompanyId.value = null
    editing.value = null
    formOpen.value = true
    void router.replace({ query: { ...q, fromEmail: undefined } })
  }
  if (q.opportunityId) {
    presetOpportunityId.value = String(q.opportunityId)
    presetCompanyId.value = q.companyId ? Number(q.companyId) : null
    editing.value = null
    formOpen.value = true
    void router.replace({ query: { ...q, opportunityId: undefined, companyId: undefined } })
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
.rfqv__status {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.rfqv__tab {
  border: 1px solid var(--pcb-border);
  background: transparent;
  color: var(--pcb-text-secondary);
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12.5px;
  cursor: pointer;
}
.rfqv__tab--on {
  background: var(--pcb-primary-50);
  border-color: var(--pcb-primary-600);
  color: var(--pcb-primary-600);
  font-weight: 600;
}
.rfqv__count {
  margin-left: 4px;
  opacity: 0.85;
}
.rfqv__mono {
  border: 0;
  background: none;
  padding: 0;
  color: var(--pcb-primary-600);
  cursor: pointer;
  font-family: ui-monospace, monospace;
  font-size: 12.5px;
}
.rfqv__link {
  color: var(--pcb-primary);
  text-decoration: none;
}
.rfqv__spec {
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
</style>
