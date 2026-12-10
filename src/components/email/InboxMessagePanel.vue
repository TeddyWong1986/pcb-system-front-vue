<template>
  <div class="panel">
    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" @retry="load" />
    <EmptyState v-else-if="!detail" :title="t('email.inbox.empty')" :description="t('email.inbox.emptyHint')" />
    <template v-else>
      <header class="panel__head">
        <div class="panel__subjectline">
          <StatusTag :value="detail.kind" />
          <h2 class="panel__subject">{{ detail.subject }}</h2>
        </div>
        <div class="panel__meta">
          <span>{{ t('email.inbox.from') }}: <b>{{ detail.fromName ? `${detail.fromName} <${detail.fromEmail}>` : detail.fromEmail }}</b></span>
          <span>{{ t('email.inbox.to') }}: {{ detail.to ?? '—' }}</span>
          <span>{{ fmtDate(detail.at) }}</span>
        </div>
        <div class="panel__badges">
          <span v-if="detail.kind !== 'REPLY'" class="badge badge--muted">{{ t('email.inbox.notCounted', { kind: detail.kind }) }}</span>
          <span v-if="detail.suppressed" class="badge badge--danger">{{ t('email.inbox.suppressed', { reason: detail.suppressedReason ?? '' }) }}</span>
          <span v-if="detail.handled" class="badge badge--ok">{{ t('email.inbox.handledAt', { at: detail.handledAt ? fmtDate(detail.handledAt) : '' }) }}</span>
          <span v-else-if="detail.kind === 'REPLY'" class="badge badge--warn">{{ t('email.inbox.unhandled') }}</span>
          <span v-if="detail.matchedBy" class="badge badge--muted">{{ t('email.inbox.matched', { by: detail.matchedBy }) }}</span>
        </div>
      </header>

      <div v-if="detail.association === 'UNMATCHED'" class="panel__unmatched">
        <b>{{ t('email.inbox.unmatchedTitle') }}</b>
        <p>{{ t('email.inbox.unmatchedHint') }}</p>
      </div>

      <pre class="panel__body">{{ detail.body || t('email.inbox.noBody') }}</pre>

      <div class="panel__actions">
        <el-button type="primary" size="small" @click="reply">{{ t('email.inbox.reply') }}</el-button>
        <el-button v-if="detail.association === 'UNMATCHED'" size="small" @click="openResolve">{{ t('email.inbox.resolve') }}</el-button>
        <el-button v-if="!detail.handled" size="small" :disabled="detail.association === 'UNMATCHED'" @click="openHandle">
          {{ t('email.inbox.markHandled') }}
        </el-button>
        <el-button v-else size="small" @click="reopen">{{ t('email.inbox.reopen') }}</el-button>
        <el-button size="small" :disabled="!detail.company" :title="detail.company ? '' : t('email.inbox.linkFirst')" @click="router.push({ path: '/sales/rfq', query: { fromEmail: String(detail.id) } })">
          {{ t('email.inbox.createRfq') }}
        </el-button>
        <el-button size="small" @click="openUnsub">{{ t('email.inbox.unsubscribe') }}</el-button>
        <el-button v-if="detail.company" size="small" text @click="openCompany">{{ detail.company.companyName }}</el-button>
      </div>

      <div v-if="detail.company" class="panel__links">
        <span>{{ t('email.inbox.company') }}: <button type="button" class="link" @click="openCompany">{{ detail.company.companyName }}</button> · {{ detail.company.countryCode }} · {{ detail.company.leadStatus }}</span>
        <span v-if="detail.contact">{{ t('email.inbox.contact') }}: {{ detail.contact.fullName }} · {{ detail.contact.email ?? '—' }}</span>
      </div>

      <InboxAiPanel :analysis="detail.analysis" :loading="analyzing" @analyze="analyze" />

      <section v-if="detail.thread.length" class="panel__thread">
        <h3>{{ t('email.inbox.thread', { n: detail.thread.length }) }}</h3>
        <AppTimeline :items="threadItems" />
      </section>

      <el-dialog v-model="handleOpen" :title="t('email.inbox.markTitle', { id: detail.id })" width="min(480px, calc(100vw - 32px))" append-to-body>
        <el-alert type="info" :closable="false" show-icon :title="t('email.inbox.markInfo')" />
        <el-input v-model="handleNote" type="textarea" :rows="3" :placeholder="t('email.inbox.markNotePh')" class="panel__field" />
        <template #footer>
          <el-button @click="handleOpen = false">{{ t('common.ui.cancel') }}</el-button>
          <el-button type="primary" :loading="busy" @click="submitHandle">{{ t('email.inbox.markConfirm') }}</el-button>
        </template>
      </el-dialog>

      <el-dialog v-model="resolveOpen" :title="t('email.inbox.resolveTitle', { id: detail.id })" width="min(560px, calc(100vw - 32px))" append-to-body>
        <p class="panel__ainote">{{ t('email.inbox.resolveIntro', { from: detail.fromEmail }) }}</p>
        <el-form label-position="top">
          <el-form-item :label="t('email.inbox.company')" required>
            <el-select v-model="resolveCompany" filterable class="panel__field" @change="onCompanyChange">
              <el-option v-for="c in companies" :key="c.id" :label="`${c.companyName} · ${c.countryName}`" :value="c.id" />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('email.inbox.contact')">
            <el-select v-model="resolveContact" clearable class="panel__field">
              <el-option :label="t('email.inbox.companyOnly')" value="" />
              <el-option v-for="c in contacts" :key="c.id" :label="`${c.fullName} · ${c.email ?? '—'}`" :value="c.id" />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('email.inbox.evidence')" required>
            <el-input v-model="resolveNote" type="textarea" :rows="3" :placeholder="t('email.inbox.evidencePh')" />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="resolveOpen = false">{{ t('common.ui.cancel') }}</el-button>
          <el-button type="primary" :loading="busy" @click="submitResolve">{{ t('email.inbox.linkMessage') }}</el-button>
        </template>
      </el-dialog>

      <InboxUnsubscribeDialog
        v-model:open="unsubOpen"
        :mail-id="detail.id"
        :from-email="detail.fromEmail"
        :domain="detail.fromEmail.split('@')[1] ?? ''"
        @done="onUnsubscribed"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * Inbox detail (prototype pages-email.js `inbox` right pane): body, association, manual linking,
 * handling, unsubscribe and the rule-based AI panel. Suggestions are never auto-applied.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import StatusTag from '@/components/common/StatusTag.vue'
import AppTimeline from '@/components/common/AppTimeline.vue'
import InboxAiPanel from './InboxAiPanel.vue'
import InboxUnsubscribeDialog from './InboxUnsubscribeDialog.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { emailApi } from '@/api/modules/email'
import { companiesApi } from '@/api/modules/companies'
import { toApiError, type ApiError } from '@/api/errors'
import { useEmailComposer } from '@/composables/useEmailComposer'
import { fmtDate } from '@/utils/format'
import type { CompanyRow, ContactRow, InboxMailDetail } from '@/types'

const props = defineProps<{ mailId?: string | null }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const router = useRouter()
const composer = useEmailComposer()

const detail = ref<InboxMailDetail | null>(null)
const loading = ref(false)
const error = ref<ApiError | null>(null)
const busy = ref(false)
const analyzing = ref(false)
const handleOpen = ref(false)
const handleNote = ref('')
const resolveOpen = ref(false)
const resolveCompany = ref<number | null>(null)
const resolveContact = ref<string>('')
const resolveNote = ref('')
const companies = ref<CompanyRow[]>([])
const contacts = ref<ContactRow[]>([])
const unsubOpen = ref(false)
const threadItems = computed(() =>
  (detail.value?.thread ?? []).map((x) => ({
    id: x.id,
    text: `${x.direction === 'INBOUND' ? '←' : '→'} ${x.subject}${x.smtpStatus ? ` · ${x.smtpStatus}` : ''}`,
    at: fmtDate(x.at),
    tone: x.direction === 'INBOUND' ? ('info' as const) : ('success' as const),
  })),
)

function fail(e: unknown): void {
  ElMessage.error(toApiError(e).message)
}
async function load(): Promise<void> {
  if (!props.mailId) {
    detail.value = null
    return
  }
  loading.value = true
  error.value = null
  try {
    detail.value = await emailApi.getInboxMail(props.mailId)
    if (!detail.value.isRead) {
      await emailApi.markInboxRead(props.mailId)
      detail.value.isRead = true
      emit('changed')
    }
  } catch (e) {
    error.value = toApiError(e)
  } finally {
    loading.value = false
  }
}
function reply(): void {
  if (!detail.value) return
  composer.open({
    companyId: detail.value.companyId,
    contactId: detail.value.contactId,
    replyToEmailId: detail.value.id,
    replyFrom: detail.value.fromEmail,
    onSent: () => {
      void load()
      emit('changed')
    },
  })
}
function openCompany(): void {
  if (detail.value?.company) void router.push(`/crm/companies/${detail.value.company.id}`)
}
function openHandle(): void {
  handleNote.value = ''
  handleOpen.value = true
}
async function submitHandle(): Promise<void> {
  if (!detail.value) return
  busy.value = true
  try {
    await emailApi.markInboxHandled(detail.value.id, { handled: true, note: handleNote.value })
    ElMessage.success(t('email.inbox.marked'))
    handleOpen.value = false
    await load()
    emit('changed')
  } catch (e) {
    fail(e)
  } finally {
    busy.value = false
  }
}
async function reopen(): Promise<void> {
  if (!detail.value) return
  try {
    await emailApi.markInboxHandled(detail.value.id, { handled: false })
    ElMessage.success(t('email.inbox.reopenToast'))
    await load()
    emit('changed')
  } catch (e) {
    fail(e)
  }
}
async function openResolve(): Promise<void> {
  resolveCompany.value = null
  resolveContact.value = ''
  resolveNote.value = ''
  contacts.value = []
  resolveOpen.value = true
  try {
    companies.value = (await companiesApi.list({ size: 1000, sort: 'companyName,asc' })).records
  } catch (e) {
    fail(e)
  }
}
async function onCompanyChange(id: number): Promise<void> {
  resolveContact.value = ''
  contacts.value = id ? (await companiesApi.listContacts(id, { size: 200 })).records : []
}
async function submitResolve(): Promise<void> {
  if (!detail.value || !resolveCompany.value) return fail(new Error(t('email.inbox.evidenceRequired')))
  if (resolveNote.value.trim().length < 3) return fail(new Error(t('email.inbox.evidenceRequired')))
  busy.value = true
  try {
    await emailApi.resolveInboxAssociation(detail.value.id, {
      companyId: resolveCompany.value,
      contactId: resolveContact.value || null,
      note: resolveNote.value.trim(),
    })
    ElMessage.success(t('email.inbox.linked', { name: companies.value.find((c) => c.id === resolveCompany.value)?.companyName ?? '' }))
    resolveOpen.value = false
    await load()
    emit('changed')
  } catch (e) {
    fail(e)
  } finally {
    busy.value = false
  }
}
function openUnsub(): void {
  unsubOpen.value = true
}
async function onUnsubscribed(): Promise<void> {
  await load()
  emit('changed')
}
async function analyze(): Promise<void> {
  if (!detail.value) return
  analyzing.value = true
  try {
    detail.value.analysis = await emailApi.analyzeInboxEmail({ emailId: detail.value.id })
    emit('changed')
  } catch (e) {
    fail(e)
  } finally {
    analyzing.value = false
  }
}

watch(() => props.mailId, () => void load(), { immediate: true })
</script>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 16px;
  background: #fff;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius);
}
.panel__head {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.panel__subjectline {
  display: flex;
  align-items: center;
  gap: 8px;
}
.panel__subject {
  margin: 0;
  font-size: 16px;
}
.panel__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  font-size: 12.5px;
  color: var(--text-3);
}
.panel__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.badge {
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 999px;
}
.badge--muted {
  background: #f3f4f6;
  color: #4b5563;
}
.badge--warn {
  background: #fffbeb;
  color: #b45309;
}
.badge--ok {
  background: #ecfdf5;
  color: #047857;
}
.badge--danger {
  background: #fef2f2;
  color: #b91c1c;
}
.panel__unmatched {
  border: 1px solid #fde68a;
  background: #fffbeb;
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  font-size: 12.5px;
}
.panel__unmatched p {
  margin: 4px 0 0;
}
.panel__body {
  margin: 0;
  white-space: pre-wrap;
  font-family: inherit;
  font-size: 13px;
  line-height: 1.65;
  max-height: 300px;
  overflow: auto;
  padding: 10px;
  background: #f9fafb;
  border-radius: var(--radius-sm);
}
.panel__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.panel__links {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12.5px;
  color: var(--text-3);
}
.panel__ainote {
  margin: 4px 0 8px;
  font-size: 11.5px;
  color: var(--text-3);
}
.panel__thread {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.panel__thread h3 {
  margin: 0;
  font-size: 13px;
}
.panel__field {
  width: 100%;
  margin-top: 10px;
}.link {
  border: 0;
  background: none;
  padding: 0;
  color: var(--pcb-primary);
  cursor: pointer;
  font: inherit;
}
</style>
