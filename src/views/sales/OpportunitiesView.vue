<template>
  <section class="page">
    <header class="page__head">
      <div>
        <h1 class="page__title">{{ t('sales.opportunities.title') }}</h1>
        <p class="page__sub">{{ t('sales.opportunities.subtitle') }}</p>
      </div>
      <el-button type="primary" @click="formOpen = true">
        <Plus :size="16" aria-hidden="true" class="btn-icon" />{{ t('sales.opportunities.newOpp') }}
      </el-button>
    </header>

    <el-alert type="info" :closable="false" class="opp__note" :title="t('sales.opportunities.candidateNote')" />

    <FilterPanel v-model="filters" :fields="filterFields" :label="t('sales.opportunities.title')" @search="onSearch" />

    <p class="opp__sum" role="status">
      {{ t('sales.opportunities.openPipeline') }}: <b>{{ currencyList(page?.pipelineByCurrency) }}</b>
      <span class="opp__sum-sep">·</span>
      {{ t('sales.opportunities.won') }}: <b>{{ currencyList(page?.wonByCurrency) }}</b>
    </p>

    <LoadingState v-if="table.loading && !boardRows.length" :rows="8" />
    <ErrorState v-else-if="table.error" :error="table.error" @retry="table.load()" />
    <EmptyState v-else-if="!table.rows.length" :title="t('sales.opportunities.noOpps')" />
    <div v-else class="opp__board" role="list">
      <div
        v-for="col in columns"
        :key="col.stage"
        class="opp__col"
        role="listitem"
        :data-stage="col.stage"
        @dragover.prevent="dragOver = col.stage"
        @dragleave="dragOver = null"
        @drop.prevent="onDrop(col.stage, $event)"
      >
        <div class="opp__col-h">
          <div class="opp__col-title">
            <b>{{ stageLabel(col.stage) }}</b>
            <span class="opp__count">{{ col.count }}</span>
          </div>
          <div class="opp__col-sum">{{ currencyList(col.valueByCurrency) }}<template v-if="col.unvalued"> · {{ t('sales.opportunities.notEstimated', { n: col.unvalued }) }}</template></div>
        </div>
        <div class="opp__col-b" :class="{ 'opp__col-b--over': dragOver === col.stage }">
          <article
            v-for="o in col.cards"
            :key="o.id"
            class="opp__card"
            draggable="true"
            :aria-label="`${o.name}, ${stageLabel(o.stage)}`"
            @dragstart="onDragStart(o, $event)"
            @dragend="dragId = null"
          >
            <div class="opp__co ellipsis">{{ o.companyName }}</div>
            <button type="button" class="opp__name" @click="openDetail(o.id)">{{ o.name }}</button>
            <div class="opp__val">
              <b>{{ fmtMoneyValue(o.value, o.currency) }}</b>
              <GradeTag v-if="o.grade" :grade="o.grade" />
            </div>
            <div class="opp__meta">
              {{ o.expectedCloseDate ? t('sales.opportunities.close', { date: o.expectedCloseDate }) : o.closedAt ? t('sales.opportunities.closed', { date: fmtDate(o.closedAt) }) : t('sales.opportunities.noCloseDate') }}
              <template v-if="o.lastActivityAt"> · {{ t('sales.opportunities.active', { date: fmtDate(o.lastActivityAt) }) }}</template>
            </div>
            <div class="opp__tags">
              <span v-if="o.rfqs" class="pcb-tag pcb-tag--outline">{{ t('sales.opportunities.rfqTag', { n: o.rfqs }) }}</span>
              <span v-if="o.quotes" class="pcb-tag pcb-tag--outline">{{ t('sales.opportunities.quoteTag', { n: o.quotes }) }}</span>
              <span class="opp__sp" />
              <el-select
                :model-value="o.stage"
                size="small"
                class="opp__move"
                :aria-label="t('sales.opportunities.moveCard', { name: o.name })"
                @change="(s: unknown) => askMove(o, String(s))"
              >
                <el-option v-for="s in OPPORTUNITY_STAGES" :key="s" :value="s" :label="s === o.stage ? t('sales.opportunities.move') : stageLabel(s)" />
              </el-select>
            </div>
          </article>
          <p v-if="!col.cards.length" class="opp__empty">{{ t('sales.opportunities.noOpps') }}</p>
          <p v-else-if="col.total > col.cards.length" class="opp__empty">{{ t('sales.opportunities.more', { n: col.total - col.cards.length }) }}</p>
        </div>
      </div>
    </div>

    <OpportunityFormDialog v-model:open="formOpen" :editing="null" :preset-company-id="null" @saved="reload" />
    <OpportunityMoveDialog v-if="moveTarget" v-model:open="moveOpen" :opportunity="moveTarget" :to="moveStageTo" @moved="reload" />
    <OpportunityDetailDrawer
      v-model:open="drawerOpen"
      :id="detailId"
      @changed="reload"
      @open-rfq="openRfq"
      @open-quotation="openQuotation"
      @new-rfq="newRfqFromOpp"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * T16 Opportunities kanban (prototype pages-sales.js `PCB_VIEWS.opportunities`): 11 stage columns,
 * drag & drop + per-card "Move" select, per-currency sums, never summed across currencies.
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import FilterPanel from '@/components/common/FilterPanel.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import OpportunityFormDialog from '@/components/sales/OpportunityFormDialog.vue'
import OpportunityMoveDialog from '@/components/sales/OpportunityMoveDialog.vue'
import OpportunityDetailDrawer from '@/components/sales/OpportunityDetailDrawer.vue'
import { useTable } from '@/composables/useTable'
import { salesApi } from '@/api/modules/sales'
import { CURRENCIES, OPPORTUNITY_STAGES } from '@/utils/constants'
import { fmtDate, DASH } from '@/utils/format'
import { currencyList, fmtMoneyValue } from '@/utils/sales'
import type { FilterField, FilterValues } from '@/components/common/types'
import type { Opportunity, OpportunitiesPage, OpportunityStage, SalesStageStat } from '@/types'

const CARDS_PER_COLUMN = 60

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()

const filters = ref<FilterValues>({ keyword: '', currency: '' })
const formOpen = ref(false)
const moveOpen = ref(false)
const moveTarget = ref<Opportunity | null>(null)
const moveStageTo = ref<OpportunityStage>('NEW_LEAD')
const drawerOpen = ref(false)
const detailId = ref<string | null>(null)
const dragId = ref<string | null>(null)
const dragOver = ref<OpportunityStage | null>(null)
const page = ref<OpportunitiesPage | null>(null)

const filterFields = computed<FilterField[]>(() => [
  { key: 'keyword', type: 'text', label: t('sales.opportunities.filterKeyword'), placeholder: t('sales.opportunities.filterKeyword') },
  { key: 'currency', type: 'select', label: t('sales.opportunities.currency'), options: CURRENCIES.map((c) => ({ value: c, label: c })) }
])

const table = useTable<Opportunity>(async (q) => {
  // 看板要一次拿到全部行，而契约分页上限是 100（size=100000 会被 422 拒绝）：
  // 先取第一页拿到 total，再并行补齐其余页；最多 50 页（5000 张卡片）作为兜底。
  const query = { ...q, size: 100, sort: 'lastActivityAt,desc' }
  const first = await salesApi.listOpportunities({ ...query, page: 1 })
  page.value = first
  const records = [...first.records]
  const totalPages = Math.min(Math.ceil(first.total / 100), 50)
  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, index) =>
        salesApi.listOpportunities({ ...query, page: index + 2 })
      )
    )
    for (const res of rest) records.push(...res.records)
  }
  return { records, total: first.total, page: 1, size: records.length || 100 }
})

interface Column {
  stage: OpportunityStage
  count: number
  total: number
  valueByCurrency: Record<string, number>
  unvalued: number
  cards: Opportunity[]
}

const columns = computed<Column[]>(() => {
  const stats = page.value?.stats ?? []
  return OPPORTUNITY_STAGES.map((stage) => {
    const stat: SalesStageStat | undefined = stats.find((s) => s.stage === stage)
    const cards = table.rows.filter((o) => o.stage === stage)
    return {
      stage,
      count: stat?.count ?? 0,
      total: cards.length,
      valueByCurrency: stat?.valueByCurrency ?? {},
      unvalued: stat?.unvalued ?? 0,
      cards: cards.slice(0, CARDS_PER_COLUMN)
    }
  })
})

const stageLabel = (s: OpportunityStage): string => t(`common.enums.opportunityStage.${s}`)
const boardRows = computed(() => table.rows)

function onSearch(v: FilterValues): void {
  filters.value = v
  void table.query(v)
}

function reload(): void {
  void table.reload()
}

function onDragStart(o: Opportunity, ev: DragEvent): void {
  dragId.value = o.id
  ev.dataTransfer?.setData('text/plain', o.id)
}

function onDrop(stage: OpportunityStage, ev: DragEvent): void {
  ev.preventDefault()
  dragOver.value = null
  const id = dragId.value || ev.dataTransfer?.getData('text/plain') || null
  dragId.value = null
  const o = table.rows.find((x) => x.id === id)
  if (o && o.stage !== stage) askMove(o, stage)
}

function askMove(o: Opportunity, stage: string): void {
  if (stage === o.stage) return
  moveTarget.value = o
  moveStageTo.value = stage as OpportunityStage
  moveOpen.value = true
}

function openDetail(id: string): void {
  detailId.value = id
  drawerOpen.value = true
}

function openRfq(id: string): void {
  void router.push({ path: '/sales/rfq', query: { id } })
}

function openQuotation(id: string): void {
  void router.push({ path: '/sales/quotation', query: { id } })
}

function newRfqFromOpp(o: { id: string; companyId: number | string }): void {
  void router.push({ path: '/sales/rfq', query: { opportunityId: o.id, companyId: String(o.companyId) } })
}

onMounted(() => {
  if (route.query.open) {
    openDetail(String(route.query.open))
    void router.replace({ query: { ...route.query, open: undefined } })
  }
})

const localeRef = computed(() => locale.value)
void localeRef
void DASH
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
  max-width: 860px;
}
.btn-icon {
  margin-right: 4px;
}
.opp__note {
  --el-alert-bg-color: var(--pcb-primary-50, #eff6ff);
}
.opp__sum {
  margin: 0;
  font-size: 13px;
  color: var(--pcb-text-secondary);
}
.opp__sum-sep {
  margin: 0 6px;
  color: var(--pcb-text-secondary);
}
.opp__board {
  display: grid;
  grid-template-columns: repeat(11, minmax(230px, 1fr));
  gap: 10px;
  /* Paint containment keeps the board's internal horizontal scroll from
     widening the document on narrow screens (390px check). */
  contain: paint;
  overflow-x: auto;
  padding-bottom: 8px;
}
.opp__col {
  min-width: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--pcb-border);
  border-radius: 8px;
  background: var(--pcb-primary-50, #f8fafc);
}
.opp__col-h {
  padding: 8px 10px;
  border-bottom: 1px solid var(--pcb-border);
}
.opp__col-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12.5px;
}
.opp__count {
  font-variant-numeric: tabular-nums;
  color: var(--pcb-text-secondary);
}
.opp__col-sum {
  font-size: 11.5px;
  color: var(--pcb-text-secondary);
  margin-top: 4px;
  overflow-wrap: anywhere;
}
.opp__col-b {
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 60px;
}
.opp__col-b--over {
  outline: 2px dashed var(--pcb-primary);
  outline-offset: -4px;
}
.opp__card {
  border: 1px solid var(--pcb-border);
  border-radius: 6px;
  background: #fff;
  padding: 8px;
  cursor: grab;
  font-size: 12.5px;
}
.opp__card:active {
  cursor: grabbing;
}
.opp__co {
  color: var(--pcb-text-secondary);
  font-size: 11.5px;
}
.opp__name {
  border: 0;
  background: none;
  padding: 0;
  color: var(--pcb-text);
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  margin-top: 2px;
}
.opp__val {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 6px;
  font-variant-numeric: tabular-nums;
}
.opp__meta {
  color: var(--pcb-text-secondary);
  font-size: 11.5px;
  margin-top: 4px;
}
.opp__tags {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 6px;
  flex-wrap: nowrap;
}
.opp__sp {
  flex: 1;
}
.opp__move {
  width: 110px;
}
.opp__empty {
  margin: 0;
  padding: 6px 4px;
  font-size: 11.5px;
  color: var(--pcb-text-secondary);
}
.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
