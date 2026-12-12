<template>
  <div class="crm-pipeline">
    <PageHeader :title="t('crm.pipeline.title')" :subtitle="t('crm.pipeline.subtitle')" />

    <FilterPanel v-model="filterValues" :fields="fields" :label="t('crm.pipeline.title')" @search="applyFilters" />

    <div class="bar">
      <span class="small muted">{{ t('crm.pipeline.count', { n: rows.length, total: all.length }) }}</span>
      <span class="sp" />
      <el-button v-if="error" size="small" @click="load">{{ t('common.ui.retry') }}</el-button>
    </div>

    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" @retry="load" />
    <EmptyState v-else-if="!rows.length" :title="t('crm.pipeline.empty')" :description="t('crm.pipeline.emptyHint')" />
    <template v-else>
      <div class="board" :aria-label="t('crm.pipeline.title')">
        <section
          v-for="col in COLUMNS"
          :key="col.key"
          class="kcol"
          :class="{ 'kcol--locked': !col.target, 'kcol--over': overCol === col.key, 'kcol--deny': denyCol === col.key }"
          :data-col="col.key"
          :aria-label="t(col.labelKey)"
          @dragover="onOver($event, col)"
          @dragleave="onLeave($event, col)"
          @drop="onDrop($event, col)"
        >
          <header class="kcol__head">
            <b>{{ t(col.labelKey) }}</b>
            <span class="kcol__count">{{ byColumn(col).length }}</span>
            <span v-if="HINTS[col.key]" class="kcol__hint small muted">{{ t(HINTS[col.key]) }}</span>
          </header>
          <div class="kcol__body" role="list">
            <p v-if="!byColumn(col).length" class="kcol__empty small muted">
              {{ col.target ? t('crm.pipeline.dropHere') : t('crm.pipeline.repliedLocked') }}
            </p>
            <PipelineCard
              v-for="card in byColumn(col)"
              :key="card.id"
              :card="card"
              :columns="COLUMNS"
              :saving="savingIds.includes(card.id)"
              @dragstart="onCardDragStart"
              @dragend="clearDrag"
              @move="(key: string) => move(card.id, key)"
            />
          </div>
        </section>
      </div>

      <section class="card sales">
        <div class="sales__head">
          <div>
            <h3 class="sales__title">{{ t('crm.pipeline.salesTitle') }}</h3>
            <p class="small muted sales__note">{{ t('crm.pipeline.salesNote') }}</p>
          </div>
          <RouterLink class="link small" to="/sales/opportunities">
            {{ t('crm.pipeline.opportunities') }} <ChevronRight :size="12" aria-hidden="true" />
          </RouterLink>
        </div>
        <div class="sales__row">
          <StatusTag
            v-for="s in SALES"
            :key="s"
            :value="s"
            :label="`${t(`common.enums.leadStatus.${s}`)} ${countOf(s)}`"
            :tone="s === 'WON' ? 'success' : 'info'"
          />
        </div>
      </section>
    </template>

    <StatusChangeDialog
      v-model="dialogOpen"
      :company-id="dialogCard?.id ?? 0"
      :company-name="dialogCard?.companyName ?? ''"
      :from="dialogCard?.leadStatus ?? 'NEW'"
      :to="dialogTo"
      :open-followups="dialogCard?.openFollowups ?? 0"
      :version="dialogCard?.version ?? 0"
      :choices="dialogChoices"
      @changed="onDialogChanged"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * Lead Pipeline (T11; prototype pages-crm.js `leadPipeline`).
 *
 * - Five columns of lead status. Cards are dragged between columns, or moved with the card's "Move
 *   to" menu (the keyboard alternative). Both run the same `move()`.
 * - A drop is optimistic: the card changes column immediately and moves back when the API fails.
 *   A version conflict (409) reloads the whole board instead of retrying with stale data.
 * - REPLIED is never a drop target — only a matched customer reply sets it. Disqualifying asks which
 *   of LOST / NURTURE / DO_NOT_CONTACT and needs a reason; the API applies the follow-up stop rules.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ChevronRight } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import PipelineCard from '@/components/crm/PipelineCard.vue'
import StatusChangeDialog from '@/components/crm/StatusChangeDialog.vue'
import { useQuerySync } from '@/composables/useQuerySync'
import { companiesApi } from '@/api/modules/companies'
import { toApiError, type ApiError } from '@/api/errors'
import { COUNTRY_OPTIONS, PIPELINE_COLUMNS, type PipelineColumn } from '@/utils/constants'
import type { FilterField, FilterValues } from '@/components/common/types'
import type { CompanyRow, CompanyUpdateResult, LeadStatus } from '@/types'

const { t } = useI18n()

const COLUMNS: PipelineColumn[] = PIPELINE_COLUMNS
const SALES: LeadStatus[] = ['INTERESTED', 'QUOTATION', 'SAMPLE', 'NEGOTIATION', 'WON']
const HINTS: Record<string, string> = {
  newLead: 'crm.pipeline.hintNewLead',
  replied: 'crm.pipeline.hintReplied',
  disqualified: 'crm.pipeline.hintDisqualified'
}
const DISQUALIFY: LeadStatus[] = ['LOST', 'NURTURE', 'DO_NOT_CONTACT']

const { state } = useQuerySync({ keyword: '', country: '', grade: '' })

const fields = computed<FilterField[]>(() => [
  { key: 'keyword', label: t('crm.pipeline.fKeyword') },
  { key: 'country', label: t('crm.pipeline.fCountry'), type: 'select', options: COUNTRY_OPTIONS.map((c) => ({ value: c.code, label: c.name })) },
  {
    key: 'grade',
    label: t('crm.pipeline.fGrade'),
    type: 'select',
    options: [
      ...['A', 'B', 'C', 'D'].map((g) => ({ value: g, label: g })),
      { value: 'UNKNOWN', label: t('crm.pipeline.notGraded') }
    ]
  }
])
const filterValues = ref<FilterValues>({})

function applyFilters(values: FilterValues): void {
  Object.assign(state, { keyword: '', country: '', grade: '' }, values)
}

// ---------------------------------------------------------------- data

const all = ref<CompanyRow[]>([])
const loading = ref(false)
const error = ref<ApiError | null>(null)
const savingIds = ref<number[]>([])

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    // 看板需要全部行，但 API 的 size 上限是 100（J06 契约 PAGE_SIZE_EXCEEDED）：
    // 按页走完整结果集，不再依赖超大页。
    const collected: CompanyRow[] = []
    let total = Number.POSITIVE_INFINITY
    let page = 1
    for (;;) {
      const res = await companiesApi.list({ page, size: 100 })
      collected.push(...res.records)
      total = res.total
      if (collected.length >= total || res.records.length === 0) break
      page += 1
    }
    all.value = collected
  } catch (e: unknown) {
    error.value = toApiError(e)
    all.value = []
  } finally {
    loading.value = false
  }
}

const rows = computed<CompanyRow[]>(() =>
  all.value.filter((c) => {
    if (state.keyword && !`${c.companyName} ${c.domain ?? ''}`.toLowerCase().includes(state.keyword.toLowerCase())) return false
    if (state.country && c.countryCode !== state.country) return false
    if (state.grade && (state.grade === 'UNKNOWN' ? c.leadGrade !== null : c.leadGrade !== state.grade)) return false
    return true
  })
)

/** Highest grade first, then by name — the same order as the prototype. */
const GRADE_ORDER: Record<string, number> = { A: 4, B: 3, C: 2, D: 1 }

function byColumn(col: PipelineColumn): CompanyRow[] {
  return rows.value
    .filter((c) => col.statuses.includes(c.leadStatus))
    .sort(
      (a, b) =>
        (GRADE_ORDER[b.leadGrade ?? ''] ?? 0) - (GRADE_ORDER[a.leadGrade ?? ''] ?? 0) ||
        a.companyName.localeCompare(b.companyName)
    )
}

function countOf(status: LeadStatus): number {
  return rows.value.filter((c) => c.leadStatus === status).length
}

// ---------------------------------------------------------------- drag & drop

const dragId = ref<number | null>(null)
const overCol = ref('')
const denyCol = ref('')

function onCardDragStart(id: number): void {
  dragId.value = id
}

function clearDrag(): void {
  dragId.value = null
  overCol.value = ''
  denyCol.value = ''
}

function onOver(ev: DragEvent, col: PipelineColumn): void {
  if (dragId.value === null) return
  ev.preventDefault()
  if (col.target) overCol.value = col.key
  else denyCol.value = col.key
}

function onLeave(ev: DragEvent, col: PipelineColumn): void {
  const to = ev.relatedTarget as Node | null
  if (to && (ev.currentTarget as HTMLElement).contains(to)) return
  if (overCol.value === col.key) overCol.value = ''
  if (denyCol.value === col.key) denyCol.value = ''
}

function onDrop(ev: DragEvent, col: PipelineColumn): void {
  ev.preventDefault()
  const fromTransfer = Number(ev.dataTransfer?.getData('text/plain') ?? '')
  const id = dragId.value ?? (Number.isFinite(fromTransfer) && fromTransfer > 0 ? fromTransfer : null)
  clearDrag()
  if (id) void move(id, col.key)
}

// ---------------------------------------------------------------- status change

const dialogOpen = ref(false)
const dialogCard = ref<CompanyRow | null>(null)
const dialogTo = ref<LeadStatus>('NEW')
const dialogChoices = ref<LeadStatus[]>([])

function label(status: LeadStatus): string {
  return t(`common.enums.leadStatus.${status}`)
}

async function move(id: number, columnKey: string): Promise<void> {
  const card = all.value.find((c) => c.id === id)
  const col = COLUMNS.find((c) => c.key === columnKey)
  if (!card || !col) return
  if (col.statuses.includes(card.leadStatus) && col.key !== 'disqualified') return
  if (!col.target) {
    ElMessage.warning(t('crm.pipeline.repliedLocked'))
    return
  }
  if (col.target === 'CHOOSE') {
    dialogCard.value = card
    dialogTo.value = DISQUALIFY.includes(card.leadStatus) ? card.leadStatus : 'LOST'
    dialogChoices.value = DISQUALIFY
    dialogOpen.value = true
    return
  }
  if (card.leadStatus === 'DO_NOT_CONTACT') {
    dialogCard.value = card
    dialogTo.value = col.target
    dialogChoices.value = []
    dialogOpen.value = true
    return
  }
  await save(card, col.target, null)
}

/** Optimistic save: the card moves first and goes back to its column when the API refuses. */
async function save(card: CompanyRow, to: LeadStatus, reason: string | null): Promise<void> {
  const prev = { ...card }
  const from = card.leadStatus
  patch(card.id, { leadStatus: to })
  savingIds.value = [...savingIds.value, card.id]
  try {
    const res = await companiesApi.update(card.id, { leadStatus: to, reason: reason ?? undefined, version: prev.version })
    patch(card.id, res)
    ElMessage({
      type: res.stopped ? 'warning' : 'success',
      message: res.stopped
        ? t('crm.pipeline.savedStopped', { name: card.companyName, from: label(from), to: label(to), n: res.stopped })
        : t('crm.pipeline.saved', { name: card.companyName, from: label(from), to: label(to) })
    })
  } catch (e: unknown) {
    const err = toApiError(e)
    patch(card.id, prev)
    ElMessage.error(t('crm.pipeline.rolledBack', { message: err.message }))
    if (err.code === 409) await load()
  } finally {
    savingIds.value = savingIds.value.filter((x) => x !== card.id)
  }
}

function patch(id: number, fields: Partial<CompanyRow>): void {
  all.value = all.value.map((c) => (c.id === id ? { ...c, ...fields } : c))
}

function onDialogChanged(res: CompanyUpdateResult): void {
  const card = dialogCard.value
  patch(res.id, res)
  dialogOpen.value = false
  dialogCard.value = null
  dialogChoices.value = []
  if (card) ElMessage.success(t('crm.pipeline.saved', { name: res.companyName, from: label(card.leadStatus), to: label(res.leadStatus) }))
}

void load()
</script>

<style scoped>
.crm-pipeline {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: hidden;
}
.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: -4px;
}
.sp {
  flex: 1;
}
.board {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
  min-width: 0;
}
.kcol {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--pcb-bg, #f8fafc);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
}
.kcol--locked {
  background: repeating-linear-gradient(135deg, #f9fafb, #f9fafb 8px, #f3f4f6 8px, #f3f4f6 16px);
}
.kcol--over {
  border-color: var(--pcb-primary);
  box-shadow: inset 0 0 0 1px var(--pcb-primary);
}
.kcol--deny {
  border-color: var(--pcb-danger);
  box-shadow: inset 0 0 0 1px var(--pcb-danger);
}
.kcol__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--pcb-border);
  background: var(--pcb-card-bg);
  border-radius: var(--pcb-radius) var(--pcb-radius) 0 0;
}
.kcol__hint {
  flex-basis: 100%;
}
.kcol__count {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  background: #e5e7eb;
  color: #374151;
  font-size: 11.5px;
  font-weight: 600;
}
.kcol__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  min-height: 120px;
  max-height: 62vh;
  overflow-y: auto;
}
.kcol__empty {
  margin: 0;
  padding: 8px 2px;
}
.card.sales,
.sales {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  padding: 14px 16px;
}
.sales__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 10px;
}
.sales__head > div {
  flex: 1;
  min-width: 220px;
}
.sales__title {
  margin: 0 0 2px;
  font-size: 14px;
  font-weight: 600;
}
.sales__note {
  margin: 0 0 8px;
}
.sales__row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
.link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: var(--pcb-primary);
  text-decoration: none;
}
.link:hover {
  text-decoration: underline;
}
@media (max-width: 1200px) {
  /* Narrow screens: the board wraps into rows instead of scrolling sideways. */
  .board {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .kcol__body {
    max-height: none;
  }
}
@media (max-width: 640px) {
  .board {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
