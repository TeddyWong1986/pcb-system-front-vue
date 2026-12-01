<template>
  <div class="dr-page">
    <PageHeader :title="t('datacenter.dup.title')" :subtitle="t('datacenter.dup.subtitle')">
      <template #actions>
        <el-button type="primary" :loading="scanning" @click="scan"><ScanSearch :size="14" aria-hidden="true" /> {{ t('datacenter.dup.scan') }}</el-button>
      </template>
    </PageHeader>

    <div class="stats">
      <StatCard :label="t('datacenter.dup.statOpen')" :sub="t('datacenter.dup.statOpenSub')" :value="stats?.open ?? null" clickable @click="setStatus('OPEN')" />
      <StatCard
        :label="t('datacenter.dup.statResolved')"
        :sub="`${t('datacenter.dup.statResolvedSub')} · ${t('datacenter.dup.statResolvedAutoClosed', { count: stats?.closed ?? 0 })}`"
        :value="stats?.resolved ?? null"
        clickable
        @click="setStatus('RESOLVED')"
      />
      <StatCard :label="t('datacenter.dup.statMerged')" :sub="t('datacenter.dup.statMergedSub')" :value="stats?.merged ?? null" clickable @click="setStatus('RESOLVED')" />
      <StatCard :label="t('datacenter.dup.statKept')" :sub="t('datacenter.dup.statKeptSub')" :value="stats?.kept ?? null" clickable @click="setStatus('RESOLVED')" />
      <StatCard :label="t('datacenter.dup.statDifferent')" :sub="t('datacenter.dup.statDifferentSub')" :value="stats?.different ?? null" clickable @click="setStatus('RESOLVED')" />
    </div>

    <section class="card">
      <div class="card-body">
        <div class="tools">
          <StatusBar :items="statusItems" :model-value="state.status" @change="setStatus" />
          <el-select v-model="state.type" class="tools__type" :aria-label="t('datacenter.dup.typeLabel')" @change="onFilter">
            <el-option :label="t('datacenter.dup.typeAll')" value="" />
            <el-option v-for="o in CASE_TYPE_OPTIONS" :key="o.value" :label="t(o.labelKey)" :value="o.value" />
          </el-select>
          <el-input v-model="keyword" class="tools__kw" :placeholder="t('datacenter.dup.keywordPlaceholder')" clearable :aria-label="t('datacenter.dup.keywordPlaceholder')" @input="onKeyword" />
        </div>

        <div class="dr-grid">
          <div class="dr-grid__list">
            <LoadingState v-if="table.loading" :rows="6" />
            <ErrorState v-else-if="table.error" :error="table.error" @retry="table.load()" />
            <EmptyState
              v-else-if="!table.rows.length"
              :title="state.status === 'OPEN' ? t('datacenter.dup.emptyOpen') : t('datacenter.dup.emptyFiltered')"
              :description="state.status === 'OPEN' ? t('datacenter.dup.emptyOpenDesc') : t('datacenter.dup.emptyFilteredDesc')"
            />
            <template v-else>
              <CaseList :items="table.rows" :selected-id="state.case" @select="selectCase" />
              <AppPagination :total="table.total" :page="table.page" :size="table.size" @change="onPage" />
            </template>
          </div>

          <div class="dr-grid__detail">
            <LoadingState v-if="detailLoading" :rows="8" />
            <ErrorState v-else-if="detailError" :error="detailError" @retry="loadDetail" />
            <EmptyState v-else-if="!detail" :title="t('datacenter.dup.nothingSelected')" :description="t('datacenter.dup.listLabel')" />
            <template v-else>
              <div class="detail__head">
                <div>
                  <h3 class="detail__title">{{ detail.id }}</h3>
                  <p class="muted small">
                    {{
                      t('datacenter.dup.subtitleMeta', {
                        type: t(`datacenter.enum.caseType.${detail.type}`),
                        date: fmtDate(detail.createdAt),
                        by: detail.detectedBy,
                        score: detail.score,
                        confidence: detail.confidence
                      })
                    }}
                  </p>
                </div>
                <StatusTag :value="detail.status" :options="CASE_STATUS_OPTIONS" />
              </div>

              <el-alert v-if="detail.missing" type="error" :closable="false" show-icon :title="t('datacenter.dup.missing')" />

              <el-alert v-if="detail.decision" type="info" :closable="false" show-icon :title="decisionTitle" :description="`${decisionMeta}. ${t('datacenter.dup.snapshotNote')}`" />

              <CompareTable :detail="detail" :merge="merge" @pick="pick" />

              <div class="detail__actions">
                <template v-if="merge">
                  <el-button @click="merge = null">{{ t('datacenter.dup.cancelMerge') }}</el-button>
                  <el-button type="primary" @click="confirmOpen = true">{{ t('datacenter.dup.reviewMerge') }}</el-button>
                </template>
                <template v-else-if="detail.status === 'OPEN' && !detail.missing">
                  <el-button :loading="busy" @click="decide('KEEP_A')">{{ t('datacenter.dup.keepA') }}</el-button>
                  <el-button :loading="busy" @click="decide('KEEP_B')">{{ t('datacenter.dup.keepB') }}</el-button>
                  <el-button :loading="busy" @click="startMerge">{{ t('datacenter.dup.merge') }}</el-button>
                  <el-button type="primary" plain :loading="busy" @click="decide('DIFFERENT')">{{ t('datacenter.dup.markDifferent') }}</el-button>
                </template>
                <RouterLink v-else-if="companyA" class="detail__link" :to="`/crm/companies/${companyA}`">{{ t('datacenter.dup.openCompanyA') }}</RouterLink>
              </div>
            </template>
          </div>
        </div>
      </div>
    </section>

    <MergeConfirm v-if="detail" v-model="confirmOpen" :detail="detail" :merge="mergeFields" :busy="busy" @confirm="resolveMerge" />
  </div>
</template>

<script setup lang="ts">
/**
 * Duplicate Review (T09; prototype pages-datacenter.js `duplicateReview`): suspected duplicates with
 * their evidence. Nothing merges automatically — every decision is confirmed, recorded with a
 * snapshot, and keeps every source. A resolved case cannot be undone (TBD-08).
 * Case and status live in the URL (`?case=&status=&type=&keyword=`).
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ScanSearch } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatusBar from '@/components/common/StatusBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import CaseList from '@/components/datacenter/CaseList.vue'
import CompareTable from '@/components/datacenter/CompareTable.vue'
import MergeConfirm from '@/components/datacenter/MergeConfirm.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import AppPagination from '@/components/common/AppPagination.vue'
import { CASE_STATUS_OPTIONS, CASE_TYPE_OPTIONS } from '@/components/datacenter/shared'
import { useTable, type UseTable } from '@/composables/useTable'
import { useQuerySync } from '@/composables/useQuerySync'
import { confirmDialog } from '@/composables/useConfirm'
import { dataCenterApi } from '@/api/modules/datacenter'
import { toApiError, type ApiError } from '@/api/errors'
import { fmtDate } from '@/utils/format'
import { idem } from '@/components/leadgen/helpers'
import type { DuplicateAction, DuplicateCase, DuplicateCaseDetail, DuplicateStats } from '@/types'

const { t } = useI18n()
const { state } = useQuerySync({ case: '', status: 'OPEN', type: '', keyword: '' })

const stats = ref<DuplicateStats | null>(null)
const scanning = ref(false)
const busy = ref(false)

const table: UseTable<DuplicateCase> = useTable(
  async (query) => {
    try {
      const page = await dataCenterApi.listDuplicateCases(query)
      stats.value = page.stats
      return page
    } catch (e) {
      stats.value = null
      throw e
    }
  },
  { params: { status: state.status, type: state.type, keyword: state.keyword }, size: 10 }
)

const statusItems = computed(() => [
  { value: 'OPEN', label: t('datacenter.dup.tabOpen'), count: stats.value?.open ?? null },
  { value: 'RESOLVED', label: t('datacenter.dup.tabResolved'), count: stats.value?.resolved ?? null },
  { value: 'ALL', label: t('datacenter.dup.tabAll'), count: (stats.value?.open ?? 0) + (stats.value?.resolved ?? 0) || null }
])

function onFilter(): void {
  void table.query({ status: state.status, type: state.type, keyword: state.keyword })
}

function setStatus(value: string): void {
  state.status = value
  onFilter()
}

const keyword = ref(state.keyword)
let timer: ReturnType<typeof setTimeout> | undefined
function onKeyword(value: string): void {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    state.keyword = value
    onFilter()
  }, 250)
}

function onPage(page: number, size: number): void {
  void (size !== table.size ? table.setSize(size) : table.setPage(page))
}

// ---------- detail

const detail = ref<DuplicateCaseDetail | null>(null)
const detailLoading = ref(false)
const detailError = ref<ApiError | null>(null)

async function loadDetail(): Promise<void> {
  if (!state.case) {
    detail.value = null
    return
  }
  detailLoading.value = true
  detailError.value = null
  try {
    detail.value = await dataCenterApi.getDuplicateCase(state.case)
    merge.value = null
  } catch (e) {
    detail.value = null
    detailError.value = toApiError(e)
  } finally {
    detailLoading.value = false
  }
}

watch(() => state.case, () => void loadDetail(), { immediate: true })

function selectCase(id: string): void {
  state.case = id
}

// Select the first case of the list when nothing is chosen yet (prototype behaviour).
watch(
  () => table.rows,
  (rows) => {
    if (!state.case && rows.length) state.case = rows[0].id
  }
)

const companyA = computed(() => (detail.value?.a?.kind === 'COMPANY' ? String(detail.value.a.id) : null))

const decisionTitle = computed(() => {
  const d = detail.value?.decision
  if (!d) return ''
  return t(`datacenter.enum.decision.${d.action}`)
})

const decisionMeta = computed(() => {
  const d = detail.value?.decision
  if (!d) return ''
  return t('datacenter.dup.decidedBy', { by: d.by, at: fmtDate(d.at) })
})

// ---------- merge

const merge = ref<Record<string, string> | null>(null)
const confirmOpen = ref(false)
const mergeFields = computed(() => merge.value ?? {})

function startMerge(): void {
  const d = detail.value
  if (!d) return
  const picks: Record<string, string> = {}
  for (const f of d.fields) {
    if (!f.mergeable) continue
    picks[f.key] = f.a !== null && f.a !== '' ? 'a' : 'b'
  }
  merge.value = picks
}

function pick(key: string, side: string): void {
  if (!merge.value) return
  merge.value = { ...merge.value, [key]: side }
}

// ---------- decisions

async function decide(action: DuplicateAction): Promise<void> {
  const d = detail.value
  if (!d) return
  const okToGo = await confirmDialog({
    title: `${d.id} · ${t(`datacenter.enum.decision.${action}`)}`,
    message: t(`datacenter.dup.text.${d.type}.${action}`),
    detail: t('datacenter.dup.confirmDetail'),
    confirmText: t(`datacenter.enum.decision.${action}`)
  })
  if (!okToGo) return
  await resolve(action, null)
}

async function resolveMerge(): Promise<void> {
  if (!detail.value || !merge.value) return
  confirmOpen.value = false
  await resolve('MERGE', merge.value)
}

async function resolve(action: DuplicateAction, fields: Record<string, string> | null): Promise<void> {
  const d = detail.value
  if (!d) return
  busy.value = true
  try {
    detail.value = await dataCenterApi.resolveDuplicateCase(d.id, { action, fields: fields ?? undefined, idempotencyKey: idem() })
    merge.value = null
    void ElMessage.success(t('datacenter.dup.decidedToast', { id: d.id, decision: t(`datacenter.enum.decision.${action}`) }))
    await table.reload({ silent: true })
  } catch (e) {
    void ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
}

async function scan(): Promise<void> {
  scanning.value = true
  try {
    const res = await dataCenterApi.scanDuplicates()
    void ElMessage({
      type: res.newCases.length ? 'success' : 'info',
      message: res.newCases.length ? t('datacenter.dup.scanFound', { count: res.newCases.length, scanned: res.scanned }) : t('datacenter.dup.scanNone', { scanned: res.scanned })
    })
    await table.reload({ silent: true })
  } catch (e) {
    void ElMessage.error(toApiError(e).message)
  } finally {
    scanning.value = false
  }
}
</script>

<style scoped>
.dr-page {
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
.tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.tools__type {
  width: 190px;
}
.tools__kw {
  width: 240px;
  margin-left: auto;
}
.dr-grid {
  display: grid;
  grid-template-columns: minmax(260px, 360px) minmax(0, 1fr);
  gap: 16px;
  margin-top: 12px;
  align-items: start;
}
.dr-grid__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.dr-grid__detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  border-left: 1px solid var(--pcb-border);
  padding-left: 16px;
}
.detail__head {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  justify-content: space-between;
}
.detail__title {
  margin: 0 0 2px;
  font-size: 15px;
}
.detail__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
  border-top: 1px solid var(--pcb-border);
  padding-top: 12px;
}
.detail__link {
  color: var(--pcb-primary);
  font-size: 13px;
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
  .dr-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .dr-grid__detail {
    border-left: 0;
    padding-left: 0;
    border-top: 1px solid var(--pcb-border);
    padding-top: 12px;
  }
}
</style>
