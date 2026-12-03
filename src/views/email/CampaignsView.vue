<template>
  <section class="page">
    <header class="page__head">
      <div>
        <h1 class="page__title">{{ t('email.campaigns.title') }}</h1>
        <p class="page__sub">{{ t('email.campaigns.subtitle') }}</p>
      </div>
      <el-button type="primary" @click="openWizard(null)">
        <Plus :size="16" aria-hidden="true" class="btn-icon" />{{ t('email.campaigns.create') }}
      </el-button>
    </header>

    <div class="stats">
      <StatCard
        v-for="s in cards"
        :key="s.key"
        :label="s.label"
        :value="s.value"
        clickable
        :aria-label="s.label"
        @click="setStatus(s.key)"
      />
    </div>

    <FilterPanel v-model="filters" :fields="filterFields" :label="t('email.campaigns.title')" @search="onSearch" />

    <DataTable :table="table" :columns="columns" :empty-text="t('email.campaigns.empty')" :empty-hint="t('email.campaigns.emptyHint')" :caption="t('email.campaigns.title')">
      <template #cell-name="{ row }">
        <button type="button" class="link" @click="openDetail(row.id)">{{ row.name }}</button>
      </template>
      <template #cell-targetLeads="{ row }">
        {{ row.sentCount }} / {{ row.targetLeads }}
        <span v-if="row.blocked" class="muted">· {{ t('email.campaigns.blockedCount', { n: row.blocked }) }}</span>
      </template>
      <template #cell-templateName="{ row }">{{ row.templateName ?? '—' }}</template>
      <template #cell-account="{ row }">{{ row.accountEmail ?? '—' }}</template>
      <template #cell-replies="{ row }">{{ row.replyCount }} · {{ row.replyRate }}%</template>
      <template #cell-status="{ row }"><StatusTag :value="row.status" /></template>
      <template #cell-createdAt="{ row }">{{ fmtDate(row.createdAt) }}</template>
      <template #cell-actions="{ row }">
        <div class="row-actions">
          <el-button text size="small" @click="openDetail(row.id)">{{ t('email.campaigns.preview') }}</el-button>
          <el-button v-if="row.status === 'DRAFT'" text size="small" @click="openWizard(row.id)">{{ t('email.campaigns.edit') }}</el-button>
          <el-button v-if="row.status === 'RUNNING' || row.status === 'SCHEDULED'" text size="small" @click="confirmAction(row, 'pause')">
            {{ t('email.campaigns.pause') }}
          </el-button>
          <el-button v-if="row.status === 'PAUSED'" text size="small" @click="confirmAction(row, 'resume')">
            {{ t('email.campaigns.resume') }}
          </el-button>
          <el-button
            v-if="!['COMPLETED', 'CANCELLED'].includes(row.status)"
            text
            size="small"
            type="danger"
            @click="confirmAction(row, 'cancel')"
          >
            {{ t('email.campaigns.cancel') }}
          </el-button>
        </div>
      </template>
    </DataTable>

    <CampaignWizard v-model:open="wizardOpen" :draft-id="wizardDraft" @done="table.reload()" />
    <CampaignDetailDrawer v-model:open="detailOpen" :campaign-id="detailId" @edit="openWizard" @sent="goSent" />
  </section>
</template>

<script setup lang="ts">
/**
 * T13 Campaigns (prototype pages-email.js `campaigns`): stats → filters → table → 4-step wizard.
 * Sending always needs human approval; pause/resume/cancel only act on queued jobs.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from 'lucide-vue-next'
import StatCard from '@/components/common/StatCard.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import DataTable from '@/components/common/DataTable.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import CampaignWizard from '@/components/email/CampaignWizard.vue'
import CampaignDetailDrawer from '@/components/email/CampaignDetailDrawer.vue'
import { useTable } from '@/composables/useTable'
import { emailApi } from '@/api/modules/email'
import { toApiError } from '@/api/errors'
import { fmtDate } from '@/utils/format'
import type { Campaign, CampaignStats } from '@/types'
import type { FilterField, FilterValues, TableColumn } from '@/components/common/types'

const { t } = useI18n()
const router = useRouter()
const stats = ref<CampaignStats | null>(null)
const filters = ref<FilterValues>({ keyword: '', status: '' })
const wizardOpen = ref(false)
const wizardDraft = ref<number | null>(null)
const detailOpen = ref(false)
const detailId = ref<number | null>(null)

const table = useTable<Campaign>(async (q) => {
  const page = await emailApi.listCampaigns(q)
  stats.value = page.stats
  return page
})

const cards = computed(() => {
  const s = stats.value
  return [
    { key: '', label: t('email.campaigns.statTotal'), value: s?.total },
    { key: 'DRAFT', label: t('email.campaigns.statDraft'), value: s?.DRAFT },
    { key: 'SCHEDULED', label: t('email.campaigns.statScheduled'), value: s?.SCHEDULED },
    { key: 'RUNNING', label: t('email.campaigns.statRunning'), value: s?.RUNNING },
    { key: 'COMPLETED', label: t('email.campaigns.statCompleted'), value: s?.COMPLETED },
    { key: 'PAUSED', label: t('email.campaigns.statPaused'), value: s?.PAUSED },
  ]
})
const filterFields = computed<FilterField[]>(() => [
  { key: 'keyword', type: 'text', label: t('email.campaigns.filterName'), placeholder: t('email.campaigns.filterNamePh') },
  {
    key: 'status',
    type: 'select',
    label: t('email.campaigns.filterStatus'),
    options: ['DRAFT', 'SCHEDULED', 'RUNNING', 'COMPLETED', 'PAUSED', 'CANCELLED'].map((s) => ({ value: s, label: s })),
  },
])
const columns: TableColumn[] = [
  { key: 'name', label: t('email.campaigns.colName'), sortable: true },
  { key: 'targetLeads', label: t('email.campaigns.colTargets'), width: '140px' },
  { key: 'templateName', label: t('email.campaigns.colTemplate') },
  { key: 'account', label: t('email.campaigns.colAccount') },
  { key: 'replies', label: t('email.campaigns.colReplyRate'), width: '110px' },
  { key: 'status', label: t('email.campaigns.colStatus'), width: '110px' },
  { key: 'createdAt', label: t('email.campaigns.colCreated'), width: '120px', sortable: true },
  { key: 'actions', label: t('email.campaigns.colActions'), width: '200px' },
]

function onSearch(v: FilterValues): void {
  filters.value = v
  void table.query(v)
}
function setStatus(status: string): void {
  filters.value = { ...filters.value, status }
  void table.query({ ...filters.value, status })
}
function openWizard(id: number | null): void {
  wizardDraft.value = id
  wizardOpen.value = true
  detailOpen.value = false
}
function openDetail(id: number): void {
  detailId.value = id
  detailOpen.value = true
}
function goSent(campaignId: number): void {
  void router.push({ path: '/email/sent', query: { campaignId: String(campaignId) } })
}

async function confirmAction(row: Campaign, action: 'pause' | 'resume' | 'cancel'): Promise<void> {
  const name = row.name
  const text =
    action === 'pause'
      ? t('email.campaigns.pauseDetail')
      : action === 'resume'
        ? t('email.campaigns.resumeDetail')
        : t('email.campaigns.cancelDetail')
  const title = t(`email.campaigns.${action}Title`, { name })
  try {
    await ElMessageBox.confirm(text, title, {
      confirmButtonText: t(`email.campaigns.${action}`),
      cancelButtonText: t('common.ui.cancel'),
      type: action === 'cancel' ? 'error' : 'warning',
    })
  } catch {
    return
  }
  try {
    const r =
      action === 'pause'
        ? await emailApi.pauseCampaign(row.id)
        : action === 'resume'
          ? await emailApi.resumeCampaign(row.id)
          : await emailApi.cancelCampaign(row.id)
    if (action === 'pause') ElMessage.success(t('email.campaigns.pausedToast', { n: r.pausedJobs ?? 0 }))
    else if (action === 'resume' && r.blocked) ElMessage.warning(t('email.campaigns.resumedBlocked', { n: r.blocked }))
    else if (action === 'resume') ElMessage.success(t('email.campaigns.resumedToast', { n: r.requeued ?? 0 }))
    else ElMessage.success(t('email.campaigns.cancelledToast', { n: r.cancelledJobs ?? 0 }))
    await table.reload()
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  }
}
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
}
.row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
}
.muted {
  color: var(--text-3);
}
</style>
