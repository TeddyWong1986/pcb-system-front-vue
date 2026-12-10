<template>
  <el-drawer
    :model-value="open"
    :title="job ? t('email.sent.detailTitle', { id: `JOB-${job.id}` }) : ''"
    size="min(720px, 100vw)"
    append-to-body
    @update:model-value="(v: boolean) => emit('update:open', v)"
  >
    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" @retry="load" />
    <div v-else-if="job" class="jd">
      <div class="jd__head">
        <StatusTag :value="job.status" />
        <span v-if="job.aiGenerated" class="jd__ai">{{ t('email.sent.aiDraft') }}</span>
        <span v-if="job.replied" class="jd__ok">{{ t('email.sent.replied') }}</span>
        <span v-if="job.bounced" class="jd__bad">{{ t('email.sent.bounced') }}</span>
      </div>
      <p class="jd__subject">{{ job.subject }}</p>
      <dl class="jd__meta">
        <div><dt>{{ t('email.sent.to') }}</dt><dd>{{ job.to }}</dd></div>
        <div><dt>{{ t('email.sent.company') }}</dt><dd>{{ job.companyName ?? '—' }}</dd></div>
        <div><dt>{{ t('email.sent.from') }}</dt><dd>{{ job.accountEmail ?? '—' }}</dd></div>
        <div><dt>{{ t('email.sent.messageId') }}</dt><dd class="jd__mono">{{ job.messageId }}</dd></div>
        <div><dt>{{ t('email.sent.inReplyTo') }}</dt><dd class="jd__mono">{{ job.replyToMessageId ?? '—' }}</dd></div>
        <div><dt>{{ t('email.sent.campaign') }}</dt><dd>{{ job.campaignName ?? '—' }}</dd></div>
        <div><dt>{{ t('email.sent.template') }}</dt><dd>{{ job.templateId ? `#${job.templateId} v${job.templateVersion ?? 1}` : '—' }}</dd></div>
        <div><dt>{{ t('email.sent.approved') }}</dt><dd>{{ fmtDate(job.approvedAt) }} · {{ job.approvedBy }}</dd></div>
        <div><dt>{{ t('email.sent.scheduledLabel') }}</dt><dd>{{ fmtDate(job.scheduleAt) }}</dd></div>
        <div><dt>{{ t('email.sent.delivered') }}</dt><dd class="jd__muted">{{ t('email.sent.deliveredNa') }}</dd></div>
      </dl>
      <p v-if="job.blockedReason" class="jd__error">{{ t('email.sent.blockedReason') }}: {{ job.blockedReason }}</p>
      <p v-if="job.error" class="jd__error">{{ job.error }}</p>
      <p v-if="job.reconcile" class="jd__hint">
        {{ job.reconcile.result }} · {{ fmtDate(job.reconcile.at) }} — {{ job.reconcile.note }}
      </p>

      <section v-if="job.workerChecks?.length" class="jd__block">
        <h4>{{ t('email.sent.workerChecks') }}</h4>
        <ul class="jd__checks">
          <li v-for="c in job.workerChecks" :key="c.key" :class="`tone-${c.state}`">
            <b>{{ t(`email.check.${c.key}`, c.key) }}</b> — {{ c.message }}
          </li>
        </ul>
      </section>
      <section v-if="job.checks" class="jd__block">
        <h4>{{ t('email.sent.checksAtQueue') }}</h4>
        <ul class="jd__checks">
          <li v-for="c in job.checks.checks" :key="c.key" :class="`tone-${c.state}`">
            <b>{{ t(`email.check.${c.key}`, c.key) }}</b> — {{ c.message }}
          </li>
        </ul>
      </section>
      <section class="jd__block">
        <h4>{{ t('email.sent.events') }}</h4>
        <AppTimeline :items="eventItems" />
      </section>
      <section class="jd__block">
        <h4>{{ t('email.sent.colSubject') }}</h4>
        <pre class="jd__body">{{ job.body || t('email.sent.emptyBody') }}</pre>
      </section>

      <div class="jd__actions">
        <el-button v-if="job.status === 'UNKNOWN'" type="primary" size="small" @click="reconcileOpen = true">
          {{ t('email.sent.reconcile') }}
        </el-button>
        <el-button v-if="job.status === 'FAILED' && !job.permanent" size="small" @click="retry">
          {{ t('email.sent.retry') }}
        </el-button>
        <el-button
          v-if="job.status === 'QUEUED' || job.status === 'PAUSED'"
          size="small"
          type="danger"
          @click="cancelJob"
        >
          {{ t('email.sent.cancelJob') }}
        </el-button>
        <el-button v-if="job.replied && job.replyId" size="small" @click="openReply">
          {{ t('email.sent.openReply') }}
        </el-button>
      </div>

      <el-dialog v-model="reconcileOpen" :title="t('email.sent.reconcileTitle', { id: `JOB-${job.id}` })" width="min(520px, calc(100vw - 32px))" append-to-body>
        <el-alert type="warning" :closable="false" show-icon :title="t('email.sent.reconcileIntro')" />
        <el-form label-position="top" class="jd__form">
          <el-form-item :label="t('email.sent.result')" required>
            <el-radio-group v-model="result">
              <el-radio value="SENT">{{ t('email.sent.resultSent') }}</el-radio>
              <el-radio value="NOT_SENT">{{ t('email.sent.resultNotSent') }}</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item :label="t('email.sent.verifiedHow')" required>
            <el-input v-model="note" type="textarea" :rows="3" :placeholder="t('email.sent.notePh')" />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="reconcileOpen = false">{{ t('common.ui.cancel') }}</el-button>
          <el-button type="primary" :loading="busy" @click="submitReconcile">{{ t('email.sent.record') }}</el-button>
        </template>
      </el-dialog>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
/**
 * Sent-email detail (prototype `jobDetail`): SMTP result, worker re-check, approval/events, body.
 * UNKNOWN → manual reconcile (never auto-resend); FAILED (temporary) → retry = new approval.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import StatusTag from '@/components/common/StatusTag.vue'
import AppTimeline from '@/components/common/AppTimeline.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import { emailApi } from '@/api/modules/email'
import { toApiError, type ApiError } from '@/api/errors'
import { fmtDate } from '@/utils/format'
import type { SendJob } from '@/types'
import type { SendJobDetail } from '@/api/modules/email'

const props = defineProps<{ open: boolean; jobId?: string | null }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; changed: [] }>()
const { t } = useI18n()
const router = useRouter()

const job = ref<SendJobDetail | null>(null)
const loading = ref(false)
const error = ref<ApiError | null>(null)
const busy = ref(false)
const reconcileOpen = ref(false)
const result = ref<'SENT' | 'NOT_SENT'>('SENT')
const note = ref('')

const eventItems = computed(() =>
  (job.value?.events ?? []).map((e, i) => ({
    id: `${e.at}-${i}`,
    text: `${e.event}${e.detail ? ` — ${e.detail}` : ''}`,
    at: fmtDate(e.at),
    tone: e.event === 'FAILED' || e.event === 'BLOCKED' ? ('danger' as const) : e.event === 'ACCEPTED' ? ('success' as const) : ('info' as const),
  })),
)

async function load(): Promise<void> {
  if (!props.jobId) return
  loading.value = true
  error.value = null
  try {
    job.value = await emailApi.getSendJob(props.jobId)
  } catch (e) {
    error.value = toApiError(e)
  } finally {
    loading.value = false
  }
}
function actionError(e: unknown): void {
  ElMessage.error(toApiError(e).message)
}
function commit(j: SendJob): void {
  if (job.value) job.value = { ...job.value, ...j }
  emit('changed')
}

async function submitReconcile(): Promise<void> {
  if (!job.value) return
  if (note.value.trim().length < 3) return actionError(new Error(t('email.sent.errNote')))
  busy.value = true
  try {
    commit(await emailApi.reconcileSendJob(job.value.id, { result: result.value, note: note.value.trim() }))
    ElMessage.success(t('email.sent.recorded'))
    reconcileOpen.value = false
    note.value = ''
  } catch (e) {
    actionError(e)
  } finally {
    busy.value = false
  }
}
async function cancelJob(): Promise<void> {
  if (!job.value) return
  try {
    await ElMessageBox.confirm(t('email.sent.cancelMessage'), t('email.sent.cancelTitle', { id: `JOB-${job.value.id}` }), {
      confirmButtonText: t('email.sent.cancelConfirm'),
      cancelButtonText: t('common.ui.cancel'),
      type: 'warning',
    })
    commit(await emailApi.cancelSendJob(job.value.id))
    ElMessage.success(t('email.sent.cancelled', { id: `JOB-${job.value.id}` }))
  } catch (e) {
    if (e !== 'cancel' && e !== 'close') actionError(e)
  }
}
async function retry(): Promise<void> {
  if (!job.value) return
  try {
    await ElMessageBox.confirm(t('email.sent.retryDetail'), t('email.sent.retryTitle', { id: `JOB-${job.value.id}` }), {
      confirmButtonText: t('email.sent.retryConfirm'),
      cancelButtonText: t('common.ui.cancel'),
      type: 'warning',
    })
    const n = await emailApi.retrySendJob(job.value.id, true)
    ElMessage.success(t('email.sent.retryQueued', { id: `JOB-${n.id}` }))
    emit('changed')
    emit('update:open', false)
  } catch (e) {
    if (e !== 'cancel' && e !== 'close') actionError(e)
  }
}
function openReply(): void {
  if (job.value?.replyId) void router.push({ path: '/email/inbox', query: { message: String(job.value.replyId) } })
}

watch(
  () => [props.open, props.jobId],
  () => {
    if (props.open) void load()
  },
  { immediate: true },
)
</script>

<style scoped>
.jd {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.jd__head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.jd__ai {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #ede9fe;
  color: #6d28d9;
}
.jd__ok {
  font-size: 12px;
  color: #047857;
}
.jd__bad {
  font-size: 12px;
  color: var(--pcb-danger);
}
.jd__subject {
  font-size: 15px;
  font-weight: 600;
  margin: 0;
}
.jd__meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px 16px;
  margin: 0;
}
.jd__meta dt {
  font-size: 12px;
  color: var(--text-3);
}
.jd__meta dd {
  margin: 2px 0 0;
  font-size: 13px;
  word-break: break-all;
}
.jd__mono {
  font-family: ui-monospace, monospace;
  font-size: 12px;
}
.jd__muted {
  color: var(--text-3);
}
.jd__error {
  margin: 0;
  padding: 8px 10px;
  background: #fef2f2;
  color: #b91c1c;
  border-radius: var(--radius-sm);
  font-size: 12.5px;
}
.jd__hint {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-3);
}
.jd__block h4 {
  margin: 0 0 6px;
  font-size: 13px;
}
.jd__checks {
  margin: 0;
  padding-left: 18px;
  font-size: 12.5px;
}
.jd__checks .tone-WARN {
  color: #b45309;
}
.jd__checks .tone-BLOCK {
  color: #b91c1c;
}
.jd__body {
  max-height: 220px;
  overflow: auto;
  background: #f9fafb;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm);
  padding: 10px;
  margin: 0;
  white-space: pre-wrap;
  font-size: 12.5px;
}
.jd__actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.jd__form {
  margin-top: 12px;
}
</style>
