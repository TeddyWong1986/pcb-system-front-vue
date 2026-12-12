<template>
  <DetailDrawer :model-value="open" :title="t('sales.quotation.drawerTitle', { id: id })" size="660px" @update:model-value="emit('update:open', $event)" @closed="reset">
    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" @retry="load" />
    <EmptyState v-else-if="!detail" :title="t('sales.quotation.notFound')" />
    <template v-else>
      <div class="qd__head">
        <StatusTag :value="detail.status" :options="QUOTATION_STATUS_OPTIONS" />
        <b class="qd__total">{{ fmtMoneyValue(detail.totalAmount, detail.currency) }}</b>
        <span v-if="detail.status === 'EXPIRED'" class="pcb-tag pcb-tag--warn">{{ t('sales.quotation.expiredNote') }}</span>
      </div>

      <dl class="qd__kv">
        <dt>{{ t('sales.quotation.drawerCustomer') }}</dt>
        <dd><RouterLink :to="`/crm/companies/${detail.companyId}`" class="qd__link">{{ detail.customer }}</RouterLink></dd>
        <dt>{{ t('sales.quotation.rfq') }}</dt>
        <dd>
          <button v-if="detail.rfqId" type="button" class="qd__mono" @click="emit('open-rfq', detail.rfqId)">{{ detail.rfqId }}</button>
          <template v-else>{{ DASH }}</template>
        </dd>
        <dt>{{ t('sales.quotation.opportunity') }}</dt>
        <dd>
          <RouterLink v-if="detail.opportunityId" :to="`/sales/opportunities?open=${detail.opportunityId}`" class="qd__link">{{ detail.opportunityId }}</RouterLink>
          <template v-else>{{ DASH }}</template>
        </dd>
        <dt>{{ t('sales.quotation.drawerProduct') }}</dt>
        <dd>{{ detail.product }}</dd>
        <dt>{{ t('sales.quotation.drawerQuantity') }}</dt>
        <dd>{{ fmtNumber(detail.quantity) }} × {{ detail.unitPrice }} {{ detail.currency }}</dd>
        <dt>{{ t('sales.quotation.drawerValidUntil') }}</dt>
        <dd>{{ detail.validUntil || DASH }}</dd>
        <dt>{{ t('sales.quotation.drawerSent') }}</dt>
        <dd>
          {{ detail.sentAt ? fmtDate(detail.sentAt) : DASH }}
          <span v-if="detail.jobId" class="qd__small"> · {{ t('sales.quotation.sentQueued', { id: detail.id, job: detail.jobId }) }}</span>
        </dd>
        <dt>{{ t('sales.quotation.note') }}</dt>
        <dd>{{ detail.note ?? DASH }}</dd>
      </dl>

      <h4 class="qd__sub">{{ t('sales.opportunities.history') }}</h4>
      <AppTimeline :items="historyItems" />
    </template>

    <template v-if="detail && detail.status !== 'CANCELLED' && detail.status !== 'REJECTED'" #footer>
      <div class="qd__foot">
        <el-button v-if="detail.status === 'DRAFT'" size="small" type="primary" @click="sendByEmail">
          <Mail :size="14" aria-hidden="true" /> {{ t('sales.quotation.sendByEmail') }}
        </el-button>
        <el-button v-if="detail.status === 'DRAFT'" size="small" @click="askStatus('SENT')">{{ t('sales.quotation.markSent') }}</el-button>
        <el-button v-if="detail.status === 'SENT' || detail.status === 'EXPIRED'" size="small" type="success" plain @click="askStatus('ACCEPTED')">{{ t('sales.quotation.markAccepted') }}</el-button>
        <el-button v-if="detail.status === 'SENT' || detail.status === 'EXPIRED'" size="small" type="warning" plain @click="askStatus('REJECTED')">{{ t('sales.quotation.markRejected') }}</el-button>
        <el-button size="small" type="danger" plain @click="askStatus('CANCELLED')">{{ t('sales.quotation.cancelBtn') }}</el-button>
        <el-button v-if="detail.status === 'DRAFT'" size="small" @click="editOpen = true">
          <Pencil :size="14" aria-hidden="true" /> {{ t('sales.opportunities.edit') }}
        </el-button>
      </div>
    </template>
  </DetailDrawer>

  <el-dialog v-model="statusOpen" :title="statusTitle" width="min(480px, calc(100vw - 32px))" append-to-body>
    <el-input v-if="statusTo !== 'ACCEPTED'" v-model="statusNote" type="textarea" :rows="3" :placeholder="statusTo === 'SENT' ? t('sales.quotation.sentPh') : t('sales.quotation.reasonLabel')" class="qd__field" />
    <p v-if="statusTo === 'SENT'" class="qd__hint">{{ t('sales.quotation.sendHint') }}</p>
    <template #footer>
      <el-button @click="statusOpen = false">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="primary" :loading="busy" @click="submitStatus">{{ t('common.ui.confirm') }}</el-button>
    </template>
  </el-dialog>

  <QuotationFormDialog v-if="detail" v-model:open="editOpen" :editing="detail" @saved="onEdited" />
</template>

<script setup lang="ts">
/**
 * Quotation detail drawer (prototype pages-sales.js `SH().openQuote`): kv + history; footer
 * Send by email (composer, template 1007), mark sent / accepted / rejected / cancelled. Accepting
 * suggests moving the linked opportunity to Won with the quotation total as its value.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Mail, Pencil } from 'lucide-vue-next'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import AppTimeline from '@/components/common/AppTimeline.vue'
import QuotationFormDialog from './QuotationFormDialog.vue'
import { QUOTATION_STATUS_OPTIONS } from '@/utils/constants'
import { salesApi } from '@/api/modules/sales'
import { emailApi } from '@/api/modules/email'
import { toApiError, type ApiError } from '@/api/errors'
import { fmtDate, fmtNumber, DASH } from '@/utils/format'
import { fmtMoneyValue } from '@/utils/sales'
import { useEmailComposer } from '@/composables/useEmailComposer'
import type { Quotation, QuotationActionResult, QuotationDetail, QuotationStatus, SalesEvent } from '@/types'

/** Quotation quotation-cover template in the seeded templates. */
const QUOTE_TEMPLATE_ID = 1007

const props = defineProps<{ open: boolean; id: string | null }>()
const emit = defineEmits<{
  'update:open': [value: boolean]
  changed: []
  'open-rfq': [id: string]
}>()

const { t } = useI18n()
const composer = useEmailComposer()
const loading = ref(false)
const error = ref<ApiError | null>(null)
const detail = ref<QuotationDetail | null>(null)
const editOpen = ref(false)
const statusOpen = ref(false)
const statusTo = ref<QuotationStatus>('SENT')
const statusNote = ref('')
const busy = ref(false)

const statusTitle = computed(() =>
  statusTo.value === 'SENT'
    ? t('sales.quotation.markSent')
    : statusTo.value === 'ACCEPTED'
      ? t('sales.quotation.markAccepted')
      : statusTo.value === 'REJECTED'
        ? t('sales.quotation.markRejected')
        : t('sales.quotation.cancelQuotation')
)

const historyItems = computed(() =>
  (detail.value?.history ?? [])
    .slice()
    .reverse()
    .map((h: SalesEvent) => ({ text: h.event + (h.detail ? ` — ${h.detail}` : ''), at: h.at, meta: h.by }))
)

async function load(): Promise<void> {
  if (!props.id) return
  loading.value = true
  error.value = null
  try {
    detail.value = await salesApi.getQuotation(props.id)
    emit('changed')
  } catch (e: unknown) {
    error.value = toApiError(e)
  } finally {
    loading.value = false
  }
}

function sendByEmail(): void {
  if (!detail.value) return
  composer.open({
    companyId: detail.value.companyId,
    templateId: QUOTE_TEMPLATE_ID,
    subject: `${detail.value.product} — ${detail.value.id}`,
    lockCompany: true,
    onSent: () => void onEmailSent()
  })
}

async function onEmailSent(): Promise<void> {
  if (!detail.value) return
  try {
    // The composer queues the send job but does not return it here — find the newest job
    // for this company and hand its id to the quotation status endpoint.
    const jobs = await emailApi.listSendJobs({ companyId: detail.value.companyId, size: 1, sort: 'createdAt,desc' })
    const jobId = jobs.records[0]?.id ?? null
    if (jobId == null) throw toApiError(new Error('No email job found'))
    await applyStatus('SENT', undefined, jobId)
    ElMessage.success(t('sales.quotation.sentQueued', { id: detail.value.id, job: jobId }))
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

function askStatus(to: QuotationStatus): void {
  statusTo.value = to
  statusNote.value = ''
  statusOpen.value = true
}

async function submitStatus(): Promise<void> {
  if (!detail.value) return
  if (statusTo.value !== 'ACCEPTED' && statusNote.value.trim().length < 3) {
    return void ElMessage.warning(statusTo.value === 'SENT' ? t('sales.quotation.howSent') : t('sales.quotation.reasonLabel'))
  }
  await applyStatus(statusTo.value, statusNote.value.trim() || undefined)
  statusOpen.value = false
}

async function applyStatus(to: QuotationStatus, note?: string, jobId?: string | null): Promise<void> {
  if (!detail.value) return
  busy.value = true
  try {
    const res: QuotationActionResult = await salesApi.changeQuotationStatus(detail.value.id, { status: to, note: note ?? undefined, jobId: jobId ?? null })
    ElMessage.success(t('sales.quotation.statusChanged', { id: res.id, status: t(`common.enums.quotationStatus.${to}`) }))
    await load()
    if (res.suggest) await suggestWin(res)
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
}

async function suggestWin(res: QuotationActionResult): Promise<void> {
  const s = res.suggest
  if (!s) return
  const ok = window.confirm(t('sales.quotation.suggestMessage', { id: s.opportunityId, value: fmtMoneyValue(s.value, s.currency) }))
  if (!ok) return
  try {
    const opp = await salesApi.getOpportunity(s.opportunityId)
    let version = opp.version
    if (opp.value == null) {
      const withValue = await salesApi.updateOpportunity(s.opportunityId, { value: s.value, currency: s.currency, version })
      version = withValue.version
    }
    await salesApi.updateOpportunity(s.opportunityId, { stage: s.stage, version, reason: t('sales.quotation.suggestTitle') })
    ElMessage.success(t('sales.opportunities.moved', { id: s.opportunityId, stage: t('common.enums.opportunityStage.WON') }))
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

function onEdited(): void {
  editOpen.value = false
  void load()
}

function reset(): void {
  detail.value = null
  error.value = null
  editOpen.value = false
  statusOpen.value = false
}

watch(
  () => [props.open, props.id] as const,
  ([open]) => {
    if (open) void load()
  }
)
</script>

<style scoped>
.qd__head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.qd__total {
  font-size: 15px;
}
.qd__kv {
  display: grid;
  grid-template-columns: 130px minmax(0, 1fr);
  gap: 6px 12px;
  margin: 0;
  font-size: 13px;
}
.qd__kv dt {
  color: var(--pcb-text-secondary);
}
.qd__kv dd {
  margin: 0;
}
.qd__link {
  color: var(--pcb-primary);
  text-decoration: none;
}
.qd__mono {
  border: 0;
  background: none;
  padding: 0;
  color: var(--pcb-primary);
  cursor: pointer;
  font-family: ui-monospace, monospace;
  font-size: 12.5px;
}
.qd__sub {
  margin: 16px 0 8px;
  font-size: 13.5px;
}
.qd__foot {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.qd__field {
  margin-bottom: 8px;
}
.qd__hint {
  margin: 0;
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
.qd__small {
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
</style>
