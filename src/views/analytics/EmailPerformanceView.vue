<template>
  <section class="page">
    <PageHeader :title="t('analytics.email.title')" :subtitle="t('analytics.email.subtitle')">
      <template #actions>
        <button type="button" class="btn" :disabled="loading" @click="retry">
          {{ t('analytics.common.refresh') }}
        </button>
      </template>
    </PageHeader>

    <AnalyticsFilterBar :range="range" :fields="fields" :values="filterValues" @change="onFilterChange" />

    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" :retrying="loading" @retry="retry" />

    <template v-else>
      <div class="stats">
        <StatCard :label="t('analytics.email.sent')" :value="data?.sent ?? 0" :sub="sentSub" />
        <StatCard :label="t('analytics.email.failed')" :value="data?.failed ?? 0" :sub="t('analytics.email.failedSub')" />
        <StatCard :label="t('analytics.email.bounced')" :value="data?.bounced ?? 0" :sub="t('analytics.email.bouncedSub')" />
        <StatCard :label="t('analytics.email.replies')" :value="data?.replies ?? 0" :sub="repliesSub" />
        <StatCard
          :label="t('analytics.email.replyRate')"
          :value="rateText"
          :sub="t('analytics.email.replyRateSub')"
          :hint="data?.definition"
        />
        <StatCard
          :label="t('analytics.email.unsubscribes')"
          :value="data?.unsubscribes ?? 0"
          :sub="t('analytics.email.unsubscribesSub')"
        />
      </div>

      <div class="card">
        <div class="card-body tracking">
          <span class="tag">{{ t('analytics.email.delivered') }}</span>
          <span class="tag">{{ t('analytics.email.opened') }}</span>
          <span class="tag">{{ t('analytics.email.clicked') }}</span>
          <span class="small muted">{{ data?.tracking.note }}</span>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <h2 class="card-title">{{ t('analytics.email.trend', { step: stepLabel }) }}</h2>
        </div>
        <div class="card-body">
          <ColumnChart
            :buckets="buckets"
            :series="series"
            :label="t('analytics.email.trend', { step: stepLabel })"
            :empty-text="t('analytics.email.noActivity')"
          />
        </div>
      </div>

      <div class="g2">
        <div class="card">
          <div class="card-head">
            <h2 class="card-title">{{ t('analytics.email.byTemplate') }}</h2>
          </div>
          <div class="card-body">
            <p v-if="!byTemplate.length" class="small muted">{{ t('analytics.email.noTemplateSends') }}</p>
            <div v-else class="table-wrap">
              <table class="tbl">
                <caption class="sr-only">{{ t('analytics.email.byTemplate') }}</caption>
                <thead>
                  <tr>
                    <th scope="col">{{ t('analytics.email.colTemplate') }}</th>
                    <th scope="col" class="num">{{ t('analytics.email.colSent') }}</th>
                    <th scope="col" class="num">{{ t('analytics.email.colAccepted') }}</th>
                    <th scope="col" class="num">{{ t('analytics.email.colReplies') }}</th>
                    <th scope="col" class="num">{{ t('analytics.email.colReplyRate') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="r in byTemplate" :key="r.id">
                    <td>
                      <RouterLink :to="{ path: '/email/templates', query: { id: String(r.id) } }" class="link">
                        {{ r.name }}
                      </RouterLink>
                    </td>
                    <td class="num">{{ r.sent }}</td>
                    <td class="num">{{ r.accepted }}</td>
                    <td class="num" :class="{ muted: !r.replies }">{{ r.replies }}</td>
                    <td class="num">{{ fmtPercent(r.replyRate) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <h2 class="card-title">{{ t('analytics.email.byAccount') }}</h2>
          </div>
          <div class="card-body">
            <div class="table-wrap">
              <table class="tbl">
                <caption class="sr-only">{{ t('analytics.email.byAccount') }}</caption>
                <thead>
                  <tr>
                    <th scope="col">{{ t('analytics.email.colAccount') }}</th>
                    <th scope="col" class="num">{{ t('analytics.email.colSent') }}</th>
                    <th scope="col" class="num">{{ t('analytics.email.colFailed') }}</th>
                    <th scope="col" class="num">{{ t('analytics.email.colReplies') }}</th>
                    <th scope="col" class="num">{{ t('analytics.email.colReplyRate') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="r in byAccount" :key="r.id">
                    <td class="mono">{{ r.email }}</td>
                    <td class="num">{{ r.sent }}</td>
                    <td class="num" :class="{ muted: !r.failed }">{{ r.failed }}</td>
                    <td class="num" :class="{ muted: !r.replies }">{{ r.replies }}</td>
                    <td class="num">{{ fmtPercent(r.replyRate) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="note small muted">{{ data?.definition }}</p>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * T17 Email Performance (prototype pages-analytics.js `emailPerf`).
 * SMTP "accepted" is not delivery: delivered / open / click stay N/A (EMAIL-FLOW §7, TBD-13/14),
 * and the reply rate is "—" (not 0%) when nothing was accepted in the period.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import StatCard from '@/components/common/StatCard.vue'
import ColumnChart from '@/components/charts/ColumnChart.vue'
import AnalyticsFilterBar from '@/components/analytics/AnalyticsFilterBar.vue'
import { useAsync } from '@/composables/useAsync'
import { useQuerySync } from '@/composables/useQuerySync'
import { analyticsApi } from '@/api/modules/analytics'
import { emailApi } from '@/api/modules/email'
import { fmtPercent } from '@/utils/format'
import type { AnalyticsQuery, EmailAccountView } from '@/types'
import type { ColumnBucket, ColumnSeries } from '@/components/charts/options'
import type { DateRangeValue, FilterField, FilterValues } from '@/components/common/types'

const { t } = useI18n()

const { state } = useQuerySync({ days: '90', from: '', to: '', accountId: '' })

const accounts = ref<EmailAccountView[]>([])
emailApi
  .listAccounts()
  .then((list) => {
    accounts.value = list
  })
  .catch(() => {
    accounts.value = []
  })

const range = computed<DateRangeValue>(() => {
  if (state.days === 'custom' && state.from && state.to) return { preset: 'custom', from: state.from, to: state.to }
  return { preset: state.days }
})

const filterValues = computed<FilterValues>(() => {
  const v: FilterValues = {}
  if (state.accountId) v.accountId = state.accountId
  return v
})

const fields = computed<FilterField[]>(() => [
  {
    key: 'accountId',
    label: t('analytics.common.account'),
    type: 'select',
    placeholder: t('analytics.common.allAccounts'),
    options: accounts.value.map((a) => ({ value: String(a.id), label: a.emailAddress }))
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
  if (state.accountId) q.accountId = state.accountId
  return q
}

const { data, error, loading, retry } = useAsync(() => analyticsApi.emailPerformance(toQuery()), {
  immediate: true
})

const sentSub = computed(() =>
  t('analytics.email.sentSub', { accepted: data.value?.accepted ?? 0, unknown: data.value?.unknown ?? 0 })
)
const repliesSub = computed(() => t('analytics.email.repliesSub', { auto: data.value?.autoReplies ?? 0 }))

/** "—" when nothing was accepted: an unknown rate is never shown as 0%. */
const rateText = computed(() => {
  const r = data.value?.replyRate
  return r === null || r === undefined ? '—' : fmtPercent(r)
})

const stepLabel = computed(() => {
  const step = data.value?.step ?? 'day'
  return step === 'month'
    ? t('analytics.email.stepMonth')
    : step === 'week'
      ? t('analytics.email.stepWeek')
      : t('analytics.email.stepDay')
})

const byTemplate = computed(() => data.value?.byTemplate ?? [])
const byAccount = computed(() => data.value?.byAccount ?? [])

const series = computed<ColumnSeries[]>(() => [
  { key: 'sent', label: t('analytics.email.seriesSent'), color: '#BFDBFE' },
  { key: 'accepted', label: t('analytics.email.seriesAccepted'), color: '#2563EB' },
  { key: 'replies', label: t('analytics.email.seriesReplies'), color: '#F59E0B' }
])

/** The last 36 buckets keep the chart readable on a long custom range (prototype slice(-36)). */
const buckets = computed<ColumnBucket[]>(() =>
  (data.value?.trend ?? []).slice(-36).map((b) => ({
    label: b.label,
    values: { sent: b.sent, accepted: b.accepted, replies: b.replies }
  }))
)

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
  state.accountId = payload.values.accountId ?? ''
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
.stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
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
.card-body {
  padding: 12px 20px 20px;
}
.tracking {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 12px 20px;
}
.tag {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  border: 1px solid var(--pcb-border);
  border-radius: 4px;
  font-size: 12px;
  color: var(--pcb-text-secondary);
  background: #f9fafb;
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
@media (max-width: 1100px) {
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 1024px) {
  .g2 {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 640px) {
  .stats {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 390px) {
  .page {
    padding: 16px 12px 24px;
  }
  .card-head,
  .card-body,
  .tracking {
    padding-left: 12px;
    padding-right: 12px;
  }
}
</style>
