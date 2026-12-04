<template>
  <section class="page">
    <PageHeader :title="t('analytics.source.title')" :subtitle="t('analytics.source.subtitle')">
      <template #actions>
        <button type="button" class="btn" :disabled="loading" @click="retry">
          {{ t('analytics.common.refresh') }}
        </button>
      </template>
    </PageHeader>

    <AnalyticsFilterBar :range="range" :fields="fields" :values="filterValues" @change="onFilterChange" />

    <div class="card">
      <div class="card-head">
        <h2 class="card-title">{{ t('analytics.source.bySource') }}</h2>
        <p class="card-sub">{{ attribution }}</p>
      </div>
      <div class="card-body">
        <LoadingState v-if="loading" :rows="6" />
        <ErrorState v-else-if="error" :error="error" :retrying="loading" @retry="retry" />
        <EmptyState
          v-else-if="!total"
          :title="t('analytics.source.noLeads')"
          :description="t('analytics.source.noLeadsHint')"
        />
        <template v-else>
          <div class="table-wrap">
            <table class="tbl">
              <caption class="sr-only">{{ t('analytics.source.bySource') }}</caption>
              <thead>
                <tr>
                  <th scope="col">{{ t('analytics.source.colSource') }}</th>
                  <th scope="col">{{ t('analytics.source.colCapability') }}</th>
                  <th scope="col" class="num">{{ t('analytics.source.colLeads') }}</th>
                  <th scope="col" class="num">{{ t('analytics.source.colQualified') }}</th>
                  <th scope="col" class="num">{{ t('analytics.source.colContacted') }}</th>
                  <th scope="col" class="num">{{ t('analytics.source.colReplied') }}</th>
                  <th scope="col" class="num">{{ t('analytics.source.colOpportunities') }}</th>
                  <th scope="col" class="num">{{ t('analytics.source.colWon') }}</th>
                  <th scope="col" class="num">{{ t('analytics.source.colConversion') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in rows" :key="r.source">
                  <td>
                    <RouterLink
                      v-if="r.leads"
                      :to="{ path: '/crm/companies', query: { source: r.source } }"
                      class="link"
                    >{{ sourceLabel(r.source) }}</RouterLink>
                    <span v-else>{{ sourceLabel(r.source) }}</span>
                  </td>
                  <td>
                    <StatusTag v-if="r.capability" :value="r.capability" :options="SOURCE_CAPABILITY_OPTIONS" />
                    <span v-else class="muted small">{{ t('analytics.common.userImport') }}</span>
                  </td>
                  <td class="num">{{ r.leads }}</td>
                  <td class="num" :class="{ muted: !r.qualified }">{{ r.qualified }}</td>
                  <td class="num" :class="{ muted: !r.contacted }">{{ r.contacted }}</td>
                  <td class="num" :class="{ muted: !r.replied }">{{ r.replied }}</td>
                  <td class="num" :class="{ muted: !r.opportunities }">{{ r.opportunities }}</td>
                  <td class="num" :class="{ muted: !r.won }">{{ r.won }}</td>
                  <td class="num">{{ fmtPercent(r.conversionRate) }}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">{{ t('analytics.common.total') }}</th>
                  <td />
                  <td class="num">{{ total }}</td>
                  <td class="num">{{ sumOf('qualified') }}</td>
                  <td class="num">{{ sumOf('contacted') }}</td>
                  <td class="num">{{ sumOf('replied') }}</td>
                  <td class="num">{{ sumOf('opportunities') }}</td>
                  <td class="num">{{ sumOf('won') }}</td>
                  <td class="num">{{ fmtPercent(totalRate) }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p class="note small muted">{{ t('analytics.source.footnote') }}</p>
        </template>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2 class="card-title">{{ t('analytics.source.chart') }}</h2>
      </div>
      <div class="card-body">
        <LoadingState v-if="loading" :rows="4" />
        <ErrorState v-else-if="error" :error="error" :retrying="loading" @retry="retry" />
        <ColumnChart
          v-else
          :buckets="buckets"
          :series="series"
          :label="t('analytics.source.chart')"
          :empty-text="t('analytics.source.noLeads')"
        />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * T17 Source Performance (prototype pages-analytics.js `sourcePerf`).
 * Primary-source attribution: each company counts once, so the rows always add up to `total`
 * (multi-source attribution TBD-17). Conversion rate stays "—" when a source has no lead.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import ColumnChart from '@/components/charts/ColumnChart.vue'
import AnalyticsFilterBar from '@/components/analytics/AnalyticsFilterBar.vue'
import { useAsync } from '@/composables/useAsync'
import { useQuerySync } from '@/composables/useQuerySync'
import { analyticsApi } from '@/api/modules/analytics'
import { COUNTRY_OPTIONS, SOURCE_CAPABILITY_OPTIONS } from '@/utils/constants'
import { fmtPercent } from '@/utils/format'
import type { AnalyticsQuery, AnalyticsSourceRow } from '@/types'
import type { ColumnBucket, ColumnSeries } from '@/components/charts/options'
import type { DateRangeValue, FilterField, FilterValues } from '@/components/common/types'

const { t, te } = useI18n()

const { state } = useQuerySync({ days: '90', from: '', to: '', country: '' })

const range = computed<DateRangeValue>(() => {
  if (state.days === 'custom' && state.from && state.to) return { preset: 'custom', from: state.from, to: state.to }
  return { preset: state.days }
})

const filterValues = computed<FilterValues>(() => {
  const v: FilterValues = {}
  if (state.country) v.country = state.country
  return v
})

const fields = computed<FilterField[]>(() => [
  {
    key: 'country',
    label: t('analytics.common.country'),
    type: 'select',
    placeholder: t('analytics.common.allCountries'),
    options: COUNTRY_OPTIONS.map((c) => ({ value: c.code, label: c.name }))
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
  return q
}

const { data, error, loading, retry } = useAsync(() => analyticsApi.sourcePerformance(toQuery()), {
  immediate: true
})

const rows = computed<AnalyticsSourceRow[]>(() => data.value?.rows ?? [])
const total = computed(() => data.value?.total ?? 0)
const attribution = computed(() => data.value?.attribution ?? '')

function sumOf(key: 'qualified' | 'contacted' | 'replied' | 'opportunities' | 'won'): number {
  return rows.value.reduce((acc, r) => acc + r[key], 0)
}

/** Overall conversion = won ÷ leads over the whole cohort (rows always sum to `total`). */
const totalRate = computed(() => (total.value ? sumOf('won') / total.value : null))

function sourceLabel(source: string): string {
  const key = `common.enums.sourceType.${source}`
  return te(key) ? t(key) : source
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
  void retry()
}

const series = computed<ColumnSeries[]>(() => [
  { key: 'leads', label: t('analytics.source.seriesLeads'), color: '#BFDBFE' },
  { key: 'contacted', label: t('analytics.source.seriesContacted'), color: '#60A5FA' },
  { key: 'replied', label: t('analytics.source.seriesReplied'), color: '#2563EB' },
  { key: 'won', label: t('analytics.source.seriesWon'), color: '#16A34A' }
])

const buckets = computed<ColumnBucket[]>(() =>
  rows.value
    .filter((r) => r.leads > 0)
    .map((r) => ({
      label: sourceLabel(r.source),
      values: { leads: r.leads, contacted: r.contacted, replied: r.replied, won: r.won }
    }))
)
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px 28px;
  min-width: 0;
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
.tbl tfoot th,
.tbl tfoot td {
  font-weight: 600;
  background: #f9fafb;
}
.tbl .num {
  text-align: right;
}
.tbl tbody tr:last-child td {
  border-bottom: 0;
}
.link {
  color: var(--pcb-primary);
  text-decoration: none;
}
.link:hover {
  text-decoration: underline;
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
