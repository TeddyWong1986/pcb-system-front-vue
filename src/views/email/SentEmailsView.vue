<template>
  <section class="page">
    <header class="page__head">
      <div>
        <h1 class="page__title">{{ t('email.sent.title') }}</h1>
        <p class="page__sub">{{ t('email.sent.subtitle') }}</p>
      </div>
      <el-button type="primary" @click="composer.open({})">
        <PenLine :size="16" aria-hidden="true" class="btn-icon" />{{ t('email.sent.compose') }}
      </el-button>
    </header>

    <div class="stats">
      <StatCard :label="t('email.sent.statQueued')" :value="stats?.queued" :sub="t('email.sent.statQueuedSub')" clickable @click="setStatus('QUEUED')" />
      <StatCard :label="t('email.sent.statAccepted')" :value="stats?.accepted" :sub="t('email.sent.statAcceptedSub')" clickable @click="setStatus('ACCEPTED')" />
      <StatCard :label="t('email.sent.statFailed')" :value="stats?.failed" :sub="t('email.sent.statFailedSub')" clickable @click="setStatus('FAILED')" />
      <StatCard :label="t('email.sent.statUnknown')" :value="stats?.unknown" :sub="t('email.sent.statUnknownSub')" clickable @click="setStatus('UNKNOWN')" />
      <StatCard :label="t('email.sent.statBlocked')" :value="stats?.blocked" :sub="t('email.sent.statBlockedSub')" clickable @click="setStatus('BLOCKED')" />
      <StatCard :label="t('email.sent.statDelivered')" na=" " :sub="t('email.sent.statDeliveredNa')" />
    </div>

    <FilterPanel v-model="filters" :fields="filterFields" :label="t('email.sent.title')" @search="onSearch" />

    <DataTable :table="table" :columns="columns" :empty-text="t('email.sent.empty')" :empty-hint="t('email.sent.emptyHint')" :caption="t('email.sent.title')">
      <template #cell-to="{ row }">
        <span class="mono">{{ row.to }}</span>
        <span class="muted">{{ row.contactName ?? '' }}</span>
      </template>
      <template #cell-subject="{ row }">
        <button type="button" class="link" @click="openDetail(row.id)">{{ row.subject }}</button>
      </template>
      <template #cell-status="{ row }"><StatusTag :value="row.status" :label="statusLabel(row.status)" /></template>
      <template #cell-replied="{ row }">{{ row.replied ? t('email.sent.replied') : '—' }}</template>
      <template #cell-bounced="{ row }">{{ row.bounced ? t('email.sent.bounced') : '—' }}</template>
      <template #cell-sentAt="{ row }">
        <span v-if="row.sentAt">{{ fmtDate(row.sentAt) }}</span>
        <span v-else class="muted">{{ t('email.sent.scheduled', { at: fmtDate(row.scheduleAt) }) }}</span>
      </template>
      <template #cell-actions="{ row }">
        <el-button text size="small" @click="openDetail(row.id)">{{ t('email.sent.view') }}</el-button>
      </template>
    </DataTable>

    <SendJobDrawer v-model:open="drawerOpen" :job-id="jobId" @changed="table.reload()" />
  </section>
</template>

<script setup lang="ts">
/**
 * T13 Sent Emails (prototype pages-email.js `sentEmails`): SMTP result per job (accepted ≠ delivered).
 * Polls quietly while anything is queued; UNKNOWN jobs need manual reconciliation.
 */
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { PenLine } from 'lucide-vue-next'
import StatCard from '@/components/common/StatCard.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import DataTable from '@/components/common/DataTable.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import SendJobDrawer from '@/components/email/SendJobDrawer.vue'
import { useTable } from '@/composables/useTable'
import { useEmailComposer } from '@/composables/useEmailComposer'
import { emailApi } from '@/api/modules/email'
import { fmtDate } from '@/utils/format'
import type { EmailAccountView, SendJob, SendJobStats } from '@/types'
import type { FilterField, FilterValues, TableColumn } from '@/components/common/types'

const { t } = useI18n()
const route = useRoute()
const composer = useEmailComposer()
const stats = ref<SendJobStats | null>(null)
const accounts = ref<EmailAccountView[]>([])
const filters = ref<FilterValues>({ keyword: '', status: '', accountId: '', reply: '', bounce: '' })
const drawerOpen = ref(false)
const jobId = ref<string | null>(null)

/** SMTP result enum → user-facing term (accepted ≠ delivered). */
function statusLabel(status: string | null | undefined): string {
  switch (status) {
    case 'QUEUED': return t('email.sent.statQueued')
    case 'ACCEPTED': return t('email.sent.statAccepted')
    case 'FAILED': return t('email.sent.statFailed')
    case 'UNKNOWN': return t('email.sent.statUnknown')
    case 'BLOCKED': return t('email.sent.statBlocked')
    case 'PAUSED': return t('email.sent.statusPaused')
    case 'CANCELLED': return t('email.sent.statusCancelled')
    default: return status ? String(status) : '—'
  }
}

const table = useTable<SendJob>(async (q) => {
  const page = await emailApi.listSendJobs(q)
  stats.value = page.stats
  return page
})

const filterFields = computed<FilterField[]>(() => [
  { key: 'keyword', type: 'text', label: t('email.sent.filterKeyword'), placeholder: t('email.sent.filterKeyword') },
  {
    key: 'status',
    type: 'select',
    label: t('email.sent.filterStatus'),
    options: ['QUEUED', 'ACCEPTED', 'FAILED', 'UNKNOWN', 'BLOCKED', 'PAUSED', 'CANCELLED'].map((s) => ({ value: s, label: statusLabel(s) })),
  },
  {
    key: 'accountId',
    type: 'select',
    label: t('email.sent.filterAccount'),
    options: accounts.value.map((a) => ({ value: String(a.id), label: a.emailAddress })),
  },
  { key: 'reply', type: 'select', label: t('email.sent.filterReply'), options: [{ value: 'YES', label: t('email.sent.yes') }, { value: 'NO', label: t('email.sent.no') }] },
  { key: 'bounce', type: 'select', label: t('email.sent.filterBounce'), options: [{ value: 'YES', label: t('email.sent.yes') }, { value: 'NO', label: t('email.sent.no') }] },
])
const columns: TableColumn[] = [
  { key: 'to', label: t('email.sent.colRecipient') },
  { key: 'companyName', label: t('email.sent.colCompany') },
  { key: 'subject', label: t('email.sent.colSubject') },
  { key: 'accountEmail', label: t('email.sent.colAccount') },
  { key: 'sentAt', label: t('email.sent.colSentTime'), width: '150px', sortable: true },
  { key: 'status', label: t('email.sent.colStatus'), width: '110px' },
  { key: 'replied', label: t('email.sent.colReply'), width: '90px' },
  { key: 'bounced', label: t('email.sent.colBounce'), width: '90px' },
  { key: 'actions', label: t('email.sent.colActions'), width: '80px' },
]

function onSearch(v: FilterValues): void {
  filters.value = v
  void table.query(v)
}
function setStatus(status: string): void {
  filters.value = { ...filters.value, status }
  void table.query({ ...filters.value, status })
}
function openDetail(id: string): void {
  jobId.value = id
  drawerOpen.value = true
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(async () => {
  if (route.query.campaignId) filters.value.campaignId = String(route.query.campaignId)
  if (filters.value.campaignId) await table.query({ ...filters.value })
  try {
    accounts.value = await emailApi.listAccounts()
  } catch {
    accounts.value = []
  }
  timer = setInterval(() => {
    if (stats.value?.queued) void table.reload({ silent: true })
  }, 5000)
})
onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 20px 28px;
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
  color: var(--text-3);
  font-size: 13px;
  max-width: 860px;
}
.btn-icon {
  margin-right: 4px;
}
.stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}
.link {
  border: 0;
  background: none;
  padding: 0;
  color: var(--pcb-primary);
  cursor: pointer;
  font: inherit;
  text-align: left;
}
.mono {
  font-family: ui-monospace, monospace;
  font-size: 12.5px;
}
.muted {
  display: block;
  color: var(--text-3);
  font-size: 11.5px;
}
</style>
