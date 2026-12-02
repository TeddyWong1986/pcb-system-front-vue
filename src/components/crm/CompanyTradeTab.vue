<template>
  <div class="crm-tab">
    <div class="crm-mini">
      <div>
        <span>{{ t('crm.trade.records') }}</span>
        <b>{{ summary?.total ?? '—' }}</b>
      </div>
      <div>
        <span>{{ t('crm.trade.pcbHs') }}</span>
        <b>{{ summary?.pcbHs ?? '—' }}</b>
      </div>
      <div>
        <span>{{ t('crm.trade.lastPcb') }}</span>
        <b class="tight">{{ summary?.lastPcb ?? '—' }}</b>
      </div>
      <div>
        <span>{{ t('crm.trade.valueByCurrency') }}</span>
        <b v-if="valueLines.length" class="tight">
          <template v-for="(line, i) in valueLines" :key="line">
            <template v-if="i"> · </template>{{ line }}
          </template>
        </b>
        <b v-else class="tight">—</b>
        <span v-if="summary?.unknownValue">{{ t('crm.trade.unknownValue', { n: summary.unknownValue }) }}</span>
      </div>
    </div>

    <div class="crm-tab__bar">
      <span class="small muted">{{ t('crm.trade.note') }}</span>
      <span class="crm-tab__sp" />
      <el-button size="small" @click="openAll">{{ t('crm.trade.openAll') }}</el-button>
    </div>

    <DataTable
      :table="table"
      :columns="columns"
      :caption="t('crm.enum.tab.tradeRecords')"
      :empty-text="t('crm.trade.emptyTitle')"
      :empty-hint="t('crm.trade.emptyDesc')"
      row-key="id"
    >
      <template #cell-description="{ row }">
        <div>{{ row.description ?? '—' }}</div>
        <StatusTag :value="row.pcbRelevance" :options="RELEVANCE_OPTIONS" />
      </template>
      <template #cell-hsCode="{ row }"><span class="mono">{{ row.hsCode }}</span></template>
      <template #cell-destinationCountry="{ row }">{{ row.destinationCountry ?? '—' }}</template>
      <template #cell-originCountry="{ row }">{{ row.originCountry ?? '—' }}</template>
      <template #cell-quantity="{ row }">
        <template v-if="row.quantity !== null">
          {{ row.quantity.toLocaleString('en-US') }} <span class="muted">{{ row.quantityUnit ?? '' }}</span>
        </template>
        <span v-else class="muted">{{ t('crm.common.unknown') }}</span>
      </template>
      <template #cell-value="{ row }">
        <span :class="{ muted: row.value === null }">{{ moneyText(row.value, row.currency, t('crm.common.unknown')) }}</span>
      </template>
      <template #cell-provider="{ row }">
        <span class="small">{{ row.provider }}</span>
      </template>
      <template #cell-actions="{ row }">
        <el-button link size="small" @click="openTrade(row.id)">{{ t('crm.common.view') }}</el-button>
      </template>
    </DataTable>
  </div>
</template>

<script setup lang="ts">
/**
 * Trade Records tab of the company detail (T10; prototype `PANE['trade-records']`).
 * Values stay split by currency — they are never added together. Only HS 8534 counts as PCB
 * evidence; the record actions live on the Trade Records page (T11).
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import DataTable from '@/components/common/DataTable.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { RELEVANCE_OPTIONS, moneyText } from './shared'
import { useTable } from '@/composables/useTable'
import { companiesApi } from '@/api/modules/companies'
import type { TableColumn } from '@/components/common/types'
import type { CompanyDetail, CompanyTradeSummary, TradeRecordRow } from '@/types'

const props = defineProps<{ company: CompanyDetail }>()

const { t } = useI18n()
const router = useRouter()

const summary = ref<CompanyTradeSummary | null>(null)
const table = useTable<TradeRecordRow>(
  async (query) => {
    try {
      const page = await companiesApi.listTradeRecords(props.company.id, query)
      summary.value = page.summary
      return page
    } catch (e: unknown) {
      summary.value = null
      throw e
    }
  },
  { size: 10, sort: 'shipmentDate,desc' }
)

const valueLines = computed(() =>
  summary.value ? Object.entries(summary.value.valueByCurrency).map(([cur, v]) => `${v.toLocaleString('en-US')} ${cur}`) : []
)

const columns = computed<TableColumn[]>(() => [
  { key: 'description', label: t('crm.trade.colProduct') },
  { key: 'hsCode', label: t('crm.trade.colHs'), nowrap: true },
  { key: 'destinationCountry', label: t('crm.trade.colImport'), nowrap: true },
  { key: 'originCountry', label: t('crm.trade.colExport'), nowrap: true },
  { key: 'shipmentDate', label: t('crm.trade.colDate'), sortable: true, nowrap: true },
  { key: 'quantity', label: t('crm.trade.colQuantity'), nowrap: true },
  { key: 'value', label: t('crm.trade.colValue'), nowrap: true },
  { key: 'provider', label: t('crm.trade.colSource'), nowrap: true },
  { key: 'actions', label: '', align: 'right' }
])

function openAll(): void {
  void router.push(`/crm/trade-records?companyId=${props.company.id}`)
}
function openTrade(id: string): void {
  void router.push(`/crm/trade-records?keyword=${encodeURIComponent(id)}`)
}
</script>
