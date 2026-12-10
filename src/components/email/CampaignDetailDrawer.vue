<template>
  <el-drawer
    :model-value="open"
    :title="campaign ? t('email.campaigns.detailTitle', { id: `CMP-${campaign.id}` }) : ''"
    size="min(760px, 100vw)"
    append-to-body
    @update:model-value="(v: boolean) => emit('update:open', v)"
  >
    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" @retry="load" />
    <div v-else-if="campaign" class="cd">
      <div class="cd__head">
        <h3 class="cd__name">{{ campaign.name }}</h3>
        <StatusTag :value="campaign.status" />
      </div>
      <dl class="cd__meta">
        <div><dt>{{ t('email.campaigns.detailTemplate') }}</dt><dd>{{ campaign.templateName ?? '—' }}</dd></div>
        <div><dt>{{ t('email.campaigns.detailAccount') }}</dt><dd>{{ campaign.accountEmail ?? '—' }}</dd></div>
        <div>
          <dt>{{ t('email.campaigns.detailApproved') }}</dt>
          <dd>
            <template v-if="campaign.approvedAt">
              {{ t('email.campaigns.detailApprovedBy', { at: fmtDate(campaign.approvedAt), by: campaign.approvedBy ?? '—' }) }}
            </template>
            <template v-else>{{ t('email.campaigns.detailNotApproved') }}</template>
          </dd>
        </div>
        <div><dt>{{ t('email.campaigns.detailScheduled') }}</dt><dd>{{ campaign.scheduledAt ? fmtDate(campaign.scheduledAt) : '—' }}</dd></div>
      </dl>
      <div class="cd__stats">
        <span>{{ t('email.campaigns.colSent') }} <b>{{ campaign.sentCount }}</b></span>
        <span>{{ t('email.campaigns.colReplies') }} <b>{{ campaign.replyCount }}</b></span>
        <span>{{ t('email.campaigns.colReplyRate') }} <b>{{ campaign.replyRate }}%</b></span>
        <span v-if="campaign.blocked">{{ t('email.campaigns.blockedCount', { n: campaign.blocked }) }}</span>
      </div>
      <p class="cd__note">{{ t('email.campaigns.detailDelivered') }}</p>
      <div class="cd__actions">
        <el-button v-if="campaign.status === 'DRAFT'" size="small" type="primary" @click="emit('edit', campaign.id)">
          {{ t('email.campaigns.detailEditApprove') }}
        </el-button>
        <el-button size="small" @click="emit('sent', campaign.id)">{{ t('email.campaigns.detailSentEmails') }}</el-button>
      </div>
      <el-table :data="campaign.targets" size="small" max-height="440">
        <el-table-column prop="companyName" :label="t('email.campaigns.detailTargets')" min-width="180" show-overflow-tooltip />
        <el-table-column prop="contactName" :label="t('email.campaigns.detailRecipient')" min-width="150" show-overflow-tooltip />
        <el-table-column prop="email" :label="t('email.campaigns.detailEmail')" min-width="180" show-overflow-tooltip />
        <el-table-column :label="t('email.campaigns.detailStatus')" width="110">
          <template #default="{ row }"><StatusTag :value="row.status" /></template>
        </el-table-column>
        <el-table-column :label="t('email.campaigns.detailInfo')" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">{{ row.reason ?? (row.sentAt ? fmtDate(row.sentAt) : '—') }}</template>
        </el-table-column>
      </el-table>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
/**
 * Campaign preview drawer (prototype `campaignDetail`). Read-only: DRAFT offers "Edit & approve",
 * every campaign links to its send jobs. Live jobs are re-checked in Sent Emails.
 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import StatusTag from '@/components/common/StatusTag.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import { emailApi } from '@/api/modules/email'
import { toApiError, type ApiError } from '@/api/errors'
import { fmtDate } from '@/utils/format'
import type { CampaignDetail } from '@/types'

const props = defineProps<{ open: boolean; campaignId?: string | null }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; edit: [id: string]; sent: [id: string] }>()
const { t } = useI18n()

const campaign = ref<CampaignDetail | null>(null)
const loading = ref(false)
const error = ref<ApiError | null>(null)

async function load(): Promise<void> {
  if (!props.campaignId) return
  loading.value = true
  error.value = null
  try {
    campaign.value = await emailApi.getCampaign(props.campaignId)
  } catch (e) {
    error.value = toApiError(e)
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.open, props.campaignId],
  () => {
    if (props.open) void load()
  },
  { immediate: true },
)
</script>

<style scoped>
.cd {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.cd__head {
  display: flex;
  align-items: center;
  gap: 10px;
}
.cd__name {
  margin: 0;
  font-size: 16px;
}
.cd__meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px 16px;
  margin: 0;
}
.cd__meta dt {
  font-size: 12px;
  color: var(--text-3);
}
.cd__meta dd {
  margin: 2px 0 0;
  font-size: 13px;
}
.cd__stats {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 13px;
  padding: 10px 12px;
  background: var(--pcb-primary-50);
  border-radius: var(--radius-sm);
}
.cd__note {
  margin: 0;
  font-size: 12px;
  color: var(--text-3);
}
.cd__actions {
  display: flex;
  gap: 8px;
}
</style>
