<template>
  <div class="crm-tab">
    <template v-if="summary">
      <div class="crm-mini">
        <div>
          <span>{{ t('crm.emailHistory.sent') }}</span>
          <b>{{ summary.sent }}</b>
        </div>
        <div>
          <span>{{ t('crm.emailHistory.accepted') }}</span>
          <b>{{ summary.accepted }}</b>
        </div>
        <div>
          <span>{{ t('crm.emailHistory.failed') }}</span>
          <b>{{ summary.failed }}</b>
        </div>
        <div>
          <span>{{ t('crm.emailHistory.bounced') }}</span>
          <b>{{ summary.bounced }}</b>
        </div>
        <div>
          <span>{{ t('crm.emailHistory.replies') }}</span>
          <b>{{ summary.replies }}</b>
        </div>
        <div>
          <span>{{ t('crm.emailHistory.delivered') }}</span>
          <b class="tight">{{ t('common.ui.notApplicable') }}</b>
        </div>
      </div>

      <div class="crm-tab__bar">
        <span class="small muted">{{ t('crm.emailHistory.note') }}</span>
        <b v-if="summary.pendingReplies" class="small">{{ t('crm.emailHistory.pending', { n: summary.pendingReplies }) }}</b>
        <span class="crm-tab__sp" />
        <el-button v-if="!company.archived" type="primary" size="small" :disabled="dncBlocked" :title="sendHint" @click="compose">
          <Send :size="14" aria-hidden="true" /> {{ t('crm.emailHistory.send') }}
        </el-button>
      </div>
    </template>

    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" @retry="retry" />
    <EmptyState v-else-if="!records.length" :title="t('crm.emailHistory.empty')" />
    <ul v-else class="mails">
      <li v-for="e in records" :key="e.id" class="mail" :class="toneOf(e)">
        <span class="mail__ic" aria-hidden="true">
          <Inbox v-if="e.direction === 'INBOUND'" :size="15" />
          <Send v-else :size="15" />
        </span>
        <div class="mail__body">
          <div class="mail__subject">{{ e.subject || t('crm.emailHistory.noSubject') }}</div>
          <div class="small muted">
            <template v-if="e.direction === 'INBOUND'">{{ t('crm.emailHistory.from', { value: e.from ?? '—' }) }}</template>
            <template v-else>{{ t('crm.emailHistory.to', { value: e.to ?? '—' }) }}</template>
            · {{ fmtDateTime(e.at) }}
          </div>
          <div class="mail__tags">
            <template v-if="e.direction === 'INBOUND'">
              <template v-if="e.kind === 'AUTO_REPLY'">
                <StatusTag value="AUTO_REPLY" :label="t('crm.emailHistory.tagAutoReply')" tone="neutral" />
                <span class="small muted">{{ t('crm.emailHistory.tagAutoReplyNote') }}</span>
              </template>
              <StatusTag v-else-if="e.kind === 'BOUNCE'" value="BOUNCE" :label="t('crm.emailHistory.tagBounce')" tone="danger" />
              <template v-else>
                <StatusTag value="REPLIED" :label="t('crm.emailHistory.tagReplied')" tone="warning" />
                <StatusTag
                  v-if="e.handled"
                  value="HANDLED"
                  :label="t('crm.emailHistory.tagHandled')"
                  tone="success"
                />
                <StatusTag v-else value="PENDING" :label="t('crm.emailHistory.tagPending')" tone="danger" />
              </template>
            </template>
            <template v-else>
              <StatusTag value="SENT" :label="t('crm.emailHistory.tagSent')" tone="neutral" />
              <StatusTag
                :value="e.smtpStatus"
                :label="e.smtpStatus === 'ACCEPTED' ? t('crm.emailHistory.tagAccepted') : t('crm.emailHistory.tagFailed')"
                :tone="e.smtpStatus === 'ACCEPTED' ? 'info' : 'danger'"
              />
              <StatusTag v-if="e.bounced" value="BOUNCED" :label="t('crm.emailHistory.tagBounced')" tone="danger" />
            </template>
          </div>
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
/**
 * Email History tab of the company detail (T10; prototype `PANE['email-history']`).
 * - Auto-replies and bounces are labelled and never counted as replies (summary.replies comes from
 *   the backend, which only counts real replies).
 * - "Delivered" is N/A: SMTP ACCEPTED is not proof of delivery (EMAIL-FLOW §7).
 * - Send Email stays disabled until the composer arrives (T12).
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Inbox, Send } from 'lucide-vue-next'
import StatusTag from '@/components/common/StatusTag.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { useAsync } from '@/composables/useAsync'
import { useEmailComposer } from '@/composables/useEmailComposer'
import { companiesApi } from '@/api/modules/companies'
import { fmtDateTime } from '@/utils/format'
import type { CompanyDetail, CompanyEmailRow } from '@/types'

const props = defineProps<{ company: CompanyDetail }>()
const { t } = useI18n()

const { data, error, loading, retry } = useAsync(() => companiesApi.listEmails(props.company.id), {
  immediate: true,
  args: []
})

const summary = computed(() => data.value?.summary ?? null)
const records = computed(() => data.value?.records ?? [])

const sendHint = computed(() =>
  props.company.leadStatus === 'DO_NOT_CONTACT' ? t('crm.detail.dncBlocked') : undefined
)

/** DO_NOT_CONTACT blocks marketing email (precheck blocks it too; this is the visible guard). */
const dncBlocked = computed(() => props.company.leadStatus === 'DO_NOT_CONTACT')
const composer = useEmailComposer()

function compose(): void {
  composer.open({ companyId: props.company.id, lockCompany: true })
}

function toneOf(e: CompanyEmailRow): string {
  if (e.direction === 'INBOUND') return e.kind === 'BOUNCE' ? 'mail--danger' : e.kind === 'AUTO_REPLY' ? 'mail--neutral' : 'mail--warning'
  return e.smtpStatus === 'ACCEPTED' ? '' : 'mail--danger'
}
</script>

<style scoped>
.mails {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.mail {
  display: flex;
  gap: 10px;
  padding: 12px 4px;
  border-bottom: 1px solid #f3f4f6;
}
.mail:last-child {
  border-bottom: 0;
}
.mail__ic {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #eff6ff;
  color: var(--pcb-primary);
}
.mail--warning .mail__ic {
  background: #fef3c7;
  color: #92400e;
}
.mail--danger .mail__ic {
  background: #fee2e2;
  color: #991b1b;
}
.mail--neutral .mail__ic {
  background: #f3f4f6;
  color: #4b5563;
}
.mail__body {
  min-width: 0;
  flex: 1;
}
.mail__subject {
  font-weight: 500;
  overflow-wrap: anywhere;
}
.mail__tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
}
</style>
