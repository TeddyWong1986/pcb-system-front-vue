<template>
  <section class="page">
    <PageHeader :title="t('analytics.conversion.title')" :subtitle="t('analytics.conversion.subtitle')">
      <template #actions>
        <button type="button" class="btn" :disabled="loading" @click="retry">
          {{ t('analytics.common.refresh') }}
        </button>
      </template>
    </PageHeader>

    <AnalyticsFilterBar :range="range" :fields="fields" :values="filterValues" @change="onFilterChange" />

    <div class="card">
      <div class="card-head">
        <h2 class="card-title">{{ t('analytics.conversion.funnel') }}</h2>
        <p class="card-sub">{{ data?.cohort ?? '' }}</p>
      </div>
      <div class="card-body">
        <LoadingState v-if="loading" :rows="6" />
        <ErrorState v-else-if="error" :error="error" :retrying="loading" @retry="retry" />
        <EmptyState v-else-if="!hasLeads" :title="t('analytics.conversion.noLeads')" />
        <template v-else>
          <FunnelChart :stages="funnelStages" :label="t('analytics.conversion.funnel')" @select="onFunnelSelect" />
          <p class="note small muted">
            {{ data?.mapping }}. {{ t('analytics.conversion.rateEmptyNote') }}
          </p>
        </template>
      </div>
    </div>

    <div class="g2">
      <div class="card">
        <div class="card-head">
          <h2 class="card-title">{{ t('analytics.conversion.offFunnel') }}</h2>
        </div>
        <div class="card-body">
          <LoadingState v-if="loading" :rows="3" />
          <ErrorState v-else-if="error" :error="error" :retrying="loading" @retry="retry" />
          <template v-else>
            <div class="mini">
              <div v-for="o in off" :key="o.status" class="mini__item">
                <div class="mini__label">{{ statusLabel(o.status) }}</div>
                <div class="mini__value">{{ o.count }}</div>
              </div>
            </div>
            <p class="note small muted">{{ t('analytics.conversion.offFunnelNote') }}</p>
          </template>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <h2 class="card-title">{{ t('analytics.conversion.byGrade') }}</h2>
        </div>
        <div class="card-body">
          <LoadingState v-if="loading" :rows="4" />
          <ErrorState v-else-if="error" :error="error" :retrying="loading" @retry="retry" />
          <div v-else class="table-wrap">
            <table class="tbl">
              <caption class="sr-only">{{ t('analytics.conversion.byGrade') }}</caption>
              <thead>
                <tr>
                  <th scope="col">{{ t('analytics.conversion.colGrade') }}</th>
                  <th scope="col" class="num">{{ t('analytics.conversion.colLeads') }}</th>
                  <th scope="col" class="num">{{ t('analytics.conversion.colWon') }}</th>
                  <th scope="col" class="num">{{ t('analytics.conversion.colWinRate') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="g in byGrade" :key="g.grade">
                  <td>
                    <GradeTag v-if="g.grade !== 'Unknown'" :grade="g.grade" />
                    <span v-else class="muted small">{{ t('common.ui.gradeUnknown') }}</span>
                  </td>
                  <td class="num">{{ g.leads }}</td>
                  <td class="num" :class="{ muted: !g.won }">{{ g.won }}</td>
                  <td class="num">{{ fmtRate(g.won, g.leads) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * T17 Conversion (prototype pages-analytics.js `conversion`).
 * Stage reached = highest of lead status, real email events and opportunity stage (TBD-18);
 * rates show "—" when the previous stage is empty. Funnel rows link to the pipeline / opportunities.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import PageHeader from '@/components/common/PageHeader.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import FunnelChart from '@/components/charts/FunnelChart.vue'
import AnalyticsFilterBar from '@/components/analytics/AnalyticsFilterBar.vue'
import { useAsync } from '@/composables/useAsync'
import { useQuerySync } from '@/composables/useQuerySync'
import { analyticsApi } from '@/api/modules/analytics'
import { COUNTRY_OPTIONS, SOURCE_TYPE_OPTIONS } from '@/utils/constants'
import { fmtRate } from '@/utils/format'
import type { AnalyticsQuery, LeadStatus } from '@/types'
import type { FunnelRow, FunnelStageInput } from '@/components/charts/options'
import type { DateRangeValue, FilterField, FilterValues } from '@/components/common/types'

const { t, te } = useI18n()
const router = useRouter()

const { state } = useQuerySync({ days: '90', from: '', to: '', country: '', source: '', grade: '' })

const range = computed<DateRangeValue>(() => {
  if (state.days === 'custom' && state.from && state.to) return { preset: 'custom', from: state.from, to: state.to }
  return { preset: state.days }
})

const filterValues = computed<FilterValues>(() => {
  const v: FilterValues = {}
  if (state.country) v.country = state.country
  if (state.source) v.source = state.source
  if (state.grade) v.grade = state.grade
  return v
})

const fields = computed<FilterField[]>(() => [
  {
    key: 'country',
    label: t('analytics.common.country'),
    type: 'select',
    placeholder: t('analytics.common.allCountries'),
    options: COUNTRY_OPTIONS.map((c) => ({ value: c.code, label: c.name }))
  },
  {
    key: 'source',
    label: t('analytics.common.source'),
    type: 'select',
    placeholder: t('analytics.common.allSources'),
    options: SOURCE_TYPE_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) }))
  },
  {
    key: 'grade',
    label: t('analytics.common.grade'),
    type: 'select',
    placeholder: t('analytics.common.allGrades'),
    options: [
      { value: 'A', label: 'A' },
      { value: 'B', label: 'B' },
      { value: 'C', label: 'C' },
      { value: 'D', label: 'D' },
      { value: 'UNKNOWN', label: t('analytics.common.gradeUnknown') }
    ]
  }
])

function toQuery(): AnalyticsQuery {
  const q: AnalyticsQuery = {}
  if (state.days === 'custom' && state.from && state.to) {
    q.from = state.from
    q.to = state.to
  } else if (state.days !== 'custom') {
    q.days = state.days
  }
  if (state.country) q.country = state.country
  if (state.source) q.source = state.source
  if (state.grade) q.grade = state.grade
  return q
}

const { data, error, loading, retry } = useAsync(() => analyticsApi.conversion(toQuery()), { immediate: true })

const hasLeads = computed(() => Boolean(data.value?.stages[0]?.count))
const off = computed(() => data.value?.off ?? [])
const byGrade = computed(() => data.value?.byGrade ?? [])

const funnelStages = computed<FunnelStageInput[]>(() =>
  (data.value?.stages ?? []).map((s) => ({ key: s.label.replace(/\s+/g, '_'), label: s.label, count: s.count }))
)

function statusLabel(status: LeadStatus): string {
  const key = `common.enums.leadStatus.${status}`
  return te(key) ? t(key) : status.replace(/_/g, ' ')
}

/** First four stages open the pipeline, the rest open opportunities (prototype behaviour). */
function onFunnelSelect(row: FunnelRow): void {
  void router.push(row.index <= 3 ? '/crm/pipeline' : '/sales/opportunities')
}

function onFilterChange(payload: { range: DateRangeValue; values: FilterValues }): void {
  if (payload.range.preset === 'custom') {
    state.days = 'custom'
    state.from = payload.range.from ?? ''
    state.to = payload.range.to ?? ''
  } else {
    state.days = payload.range.preset
    state.from = ''
    state.to = ''
  }
  state.country = payload.values.country ?? ''
  state.source = payload.values.source ?? ''
  state.grade = payload.values.grade ?? ''
  void retry()
}
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px 28px;
  min-width: 0;
}
.g2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.card {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  overflow: hidden;
}
.card-head {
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
  color: var(--pcb-text-secondary);
}
.card-body {
  padding: 12px 20px 20px;
}
.mini {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.mini__item {
  padding: 12px;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm);
  background: #f9fafb;
}
.mini__label {
  font-size: 12px;
  color: var(--pcb-text-secondary);
  overflow-wrap: anywhere;
}
.mini__value {
  margin-top: 4px;
  font-size: 20px;
  font-weight: 600;
}
.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm);
}
.tbl {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  background: #fff;
}
.tbl th,
.tbl td {
  padding: 10px 12px;
  border-bottom: 1px solid #f3f4f6;
  text-align: left;
  white-space: nowrap;
}
.tbl thead th {
  background: #f9fafb;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--pcb-text-secondary);
}
.tbl .num {
  text-align: right;
}
.tbl tbody tr:last-child td {
  border-bottom: 0;
}
.muted {
  color: var(--pcb-text-muted);
}
.small {
  font-size: 12px;
}
.note {
  margin: 10px 0 0;
}
.btn {
  height: 30px;
  padding: 0 12px;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm);
  background: #fff;
  font-size: 13px;
  cursor: pointer;
  color: var(--pcb-text-secondary);
}
.btn:hover {
  border-color: var(--pcb-primary);
  color: var(--pcb-primary);
}
.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
@media (max-width: 1024px) {
  .g2 {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 640px) {
  .mini {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 390px) {
  .page {
    padding: 16px 12px 24px;
  }
  .card-head,
  .card-body {
    padding-left: 12px;
    padding-right: 12px;
  }
}
</style>
