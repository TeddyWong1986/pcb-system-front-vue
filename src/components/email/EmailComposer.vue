<template>
  <el-dialog
    :model-value="composer.state.open"
    :title="options.replyToEmailId ? t('email.composer.replyTitle') : t('email.composer.title')"
    width="min(980px, calc(100vw - 24px))"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="(v: boolean) => !v && close()"
    @closed="reset"
  >
    <el-alert v-if="options.aiGenerated" type="warning" :closable="false" show-icon class="cmp__alert" :title="t('email.composer.aiAlert')" />
    <el-alert
      v-if="options.replyToEmailId"
      type="info"
      :closable="false"
      show-icon
      class="cmp__alert"
      :title="t('email.composer.replyAlert', { id: options.replyToEmailId, from: options.replyFrom ?? DASH })"
    />

    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="loadError" :error="loadError" @retry="load" />
    <div v-else class="cmp">
      <div class="cmp__col">
        <div class="cmp__grid">
          <label class="cmp__field">
            <span class="cmp__label">{{ t('email.composer.account') }}</span>
            <el-select v-model="form.accountId" :placeholder="t('email.composer.accountPh')" class="cmp__ctl">
              <el-option
                v-for="a in accounts"
                :key="a.id"
                :value="a.id"
                :disabled="!a.enabled || a.smtpStatus !== 'CONNECTED'"
                :label="accountLabel(a)"
              />
            </el-select>
          </label>
          <label class="cmp__field">
            <span class="cmp__label">{{ t('email.composer.template') }}</span>
            <el-select
              v-model="form.templateId"
              clearable
              :placeholder="t('email.composer.templatePh')"
              class="cmp__ctl"
              @change="onTemplate"
            >
              <el-option-group v-for="g in templateGroups" :key="g.key" :label="g.label">
                <el-option v-for="tp in g.items" :key="tp.id" :value="tp.id" :label="`${tp.templateName} · v${tp.version ?? 1}`" />
              </el-option-group>
            </el-select>
          </label>
          <label class="cmp__field">
            <span class="cmp__label">{{ t('email.composer.company') }}</span>
            <CompanySelector v-model="form.companyId" :disabled="options.lockCompany" />
          </label>
          <div class="cmp__field">
            <span class="cmp__label">{{ t('email.composer.contact') }}</span>
            <ContactSelector
              v-model="form.contactId"
              :company-id="form.companyId"
              :loader="loadContacts"
              :label="t('email.composer.contact')"
              @select="onContact"
            />
          </div>
        </div>

        <p v-if="!accounts.some(usable)" class="cmp__note cmp__note--danger" role="alert">{{ t('email.composer.noAccount') }}</p>

        <label class="cmp__field">
          <span class="cmp__label">{{ t('email.composer.subject') }}</span>
          <el-input v-model="form.subject" maxlength="200" :placeholder="t('email.composer.subjectPh')" class="cmp__ctl" />
        </label>

        <div class="cmp__field">
          <span class="cmp__label">{{ t('email.composer.body') }}</span>
          <el-input ref="bodyRef" v-model="form.body" type="textarea" :rows="7" :placeholder="t('email.composer.bodyPh')" />
          <div class="cmp__chips" role="group" :aria-label="t('email.composer.variables')">
            <button v-for="v in variables" :key="v" type="button" class="cmp__chip" @click="insertVar(v)">&#123;&#123;{{ v }}&#125;&#125;</button>
          </div>
        </div>
      </div>

      <div class="cmp__col">
        <div class="cmp__panel">
          <div class="cmp__panel-head">
            <b>{{ t('email.composer.preview') }}</b>
            <span class="cmp__small">{{ t('email.composer.previewHint') }}</span>
          </div>
          <p class="cmp__small cmp__to">{{ t('email.composer.to') }}: {{ preview?.to || DASH }}</p>
          <p class="cmp__subject">
            <template v-for="(s, i) in subjectParts" :key="i">
              <mark v-if="s.mark" class="cmp__mark">{{ s.text }}</mark>
              <template v-else>{{ s.text }}</template>
            </template>
          </p>
          <pre class="cmp__body"><template v-for="(s, i) in bodyParts" :key="i"><mark v-if="s.mark" class="cmp__mark">{{ s.text }}</mark><template v-else>{{ s.text }}</template></template></pre>
          <p class="cmp__small" :class="{ 'cmp__note--danger': unresolved.length }">
            {{ unresolved.length ? t('email.composer.missing', { n: unresolved.length, list: unresolved.join(', ') }) : t('email.composer.allResolved') }}
          </p>
        </div>

        <div class="cmp__panel">
          <div class="cmp__panel-head"><b>{{ t('email.composer.checks') }}</b></div>
          <ul class="cmp__checks">
            <li v-for="c in displayChecks" :key="c.key" class="cmp__check" :class="`cmp__check--${c.state}`">
              <span class="cmp__dot" aria-hidden="true" />
              <span class="cmp__check-label">{{ checkLabel(c) }}</span>
              <span class="cmp__check-msg">{{ c.message }}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="cmp__footer">
        <el-radio-group v-model="form.mode" size="small">
          <el-radio-button value="now">{{ t('email.composer.sendNow') }}</el-radio-button>
          <el-radio-button value="later">{{ t('email.composer.sendLater') }}</el-radio-button>
        </el-radio-group>
        <el-date-picker
          v-if="form.mode === 'later'"
          v-model="form.scheduleAt"
          type="datetime"
          :placeholder="t('email.composer.scheduleAt')"
          :aria-label="t('email.composer.scheduleAt')"
        />
        <span class="cmp__sp" />
        <span class="cmp__small">{{ t('email.composer.footerNote') }}</span>
      </div>
      <el-checkbox v-model="form.approved" class="cmp__approve">{{ t('email.composer.approval') }}</el-checkbox>
      <div class="cmp__actions">
        <el-button @click="close">{{ t('common.ui.cancel') }}</el-button>
        <el-button type="primary" :loading="sending" :disabled="!form.approved" @click="submit">
          {{ sending ? t('email.composer.submitting') : t('email.composer.submit') }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Email composer (T12; prototype pages-email.js `SH().composeEmail`).
 *
 * - Human approval is mandatory: the submit button stays disabled without the checkbox and the API
 *   rejects `approved !== true` with 422 (EMAIL-FLOW §3) — it is not a UI-only guard.
 * - The pre-send checklist is the backend's nine checks (debounced, stale responses ignored); a
 *   blocking check stops the queueing, warnings do not.
 * - Non-contactable recipients are disabled in the picker with the reason, never silently hidden.
 * - Queued ≠ sent: the toast says so and the SMTP result only appears in Sent Emails (T13).
 */
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import CompanySelector from '@/components/common/CompanySelector.vue'
import ContactSelector from '@/components/common/ContactSelector.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import { useEmailComposer } from '@/composables/useEmailComposer'
import { useConfirm } from '@/composables/useConfirm'
import { emailApi, type EmailTemplatesPage } from '@/api/modules/email'
import { companiesApi } from '@/api/modules/companies'
import { toApiError, type ApiError } from '@/api/errors'
import { TEMPLATE_CATEGORY_OPTIONS, TEMPLATE_VARIABLES } from '@/utils/constants'
import { DASH } from '@/utils/format'
import type { ContactOption } from '@/components/common/types'
import type { ContactRow } from '@/types'
import type {
  EmailAccountView,
  EmailPreviewResult,
  EmailTemplateView,
  PrecheckCheck,
  PrecheckResult
} from '@/types'

const { t } = useI18n()
const composer = useEmailComposer()
const confirm = useConfirm()
const options = computed(() => composer.state.options)

const variables = TEMPLATE_VARIABLES
const DEBOUNCE_MS = 250

const loading = ref(false)
const loadError = ref<ApiError | null>(null)
const sending = ref(false)
const accounts = ref<EmailAccountView[]>([])
const templates = ref<EmailTemplateView[]>([])
const templatePage = ref<EmailTemplatesPage | null>(null)
const preview = ref<EmailPreviewResult | null>(null)
const checks = ref<PrecheckCheck[]>([])
const bodyRef = ref<{ textarea?: HTMLTextAreaElement } | null>(null)
let refreshSeq = 0
let timer: ReturnType<typeof setTimeout> | null = null

const form = reactive({
  accountId: null as number | string | null,
  templateId: null as number | string | null,
  companyId: null as number | string | null,
  contactId: null as string | null,
  subject: '',
  body: '',
  mode: 'now' as 'now' | 'later',
  scheduleAt: null as Date | null,
  approved: false
})

const usable = (a: EmailAccountView): boolean => a.enabled && a.smtpStatus === 'CONNECTED'

function accountLabel(a: EmailAccountView): string {
  if (!a.enabled) return `${a.emailAddress} — ${t('email.accounts.disabled')}`
  if (a.smtpStatus !== 'CONNECTED') return `${a.emailAddress} — SMTP ${a.smtpStatus.replace('_', ' ')}`
  return t('email.composer.accountUsage', { email: a.emailAddress, sent: a.sentToday, limit: a.dailyLimit })
}

const templateGroups = computed(() =>
  TEMPLATE_CATEGORY_OPTIONS.map((o) => ({
    key: o.value,
    label: t(o.labelKey),
    items: templates.value.filter((tp) => tp.category === o.value)
  })).filter((g) => g.items.length)
)

/** Non-contactable recipients stay visible but disabled, with the reason (T12 requirement). */
async function loadContacts(companyId: number | string): Promise<ContactOption[]> {
  const page = await companiesApi.listContacts(companyId)
  return page.records.map((c: ContactRow) => {
    const state = c.contactability.state
    const allowed = state === 'OK' || state === 'UNVERIFIED'
    return {
      id: c.id,
      name: c.fullName,
      email: c.email,
      disabledReason: allowed ? undefined : [c.contactability.label, c.contactability.reason].filter(Boolean).join(' — ')
    }
  })
}

function onContact(c: ContactOption | null): void {
  if (c) void refresh()
}

const unresolved = computed(() => [...(preview.value?.missing ?? []), ...(preview.value?.unknown ?? [])])

interface Part {
  text: string
  mark: boolean
}

function parts(text: string | null | undefined): Part[] {
  const out: Part[] = []
  const re = /\{\{\s*[a-zA-Z0-9_]+\s*\}\}/g
  let last = 0
  for (const m of String(text ?? '').matchAll(re)) {
    const at = m.index ?? 0
    if (at > last) out.push({ text: String(text).slice(last, at), mark: false })
    out.push({ text: m[0], mark: true })
    last = at + m[0].length
  }
  if (last < String(text ?? '').length) out.push({ text: String(text).slice(last), mark: false })
  return out
}

const subjectParts = computed(() => parts(preview.value?.subject ?? form.subject))
const bodyParts = computed(() => parts(preview.value?.body ?? form.body))

const approvalCheck = computed<PrecheckCheck>(() => ({
  key: 'approval',
  label: t('email.check.approval'),
  state: form.approved ? 'ok' : 'block',
  message: form.approved ? t('email.composer.approvalOk') : t('email.composer.approvalPending')
}))

const displayChecks = computed<PrecheckCheck[]>(() => [...checks.value, approvalCheck.value])

/** The backend labels are English; translate by check key and fall back to its label. */
function checkLabel(c: PrecheckCheck): string {
  const key = `email.check.${c.key}`
  const translated = t(key)
  return translated === key ? c.label : translated
}

async function refresh(): Promise<void> {
  const mine = ++refreshSeq
  try {
    const pv = await emailApi.previewEmail({
      subject: form.subject,
      body: form.body,
      companyId: form.companyId,
      contactId: form.contactId,
      accountId: form.accountId
    })
    if (mine !== refreshSeq) return
    preview.value = pv
    const pc: PrecheckResult = await emailApi.precheckEmail({
      accountId: form.accountId,
      companyId: form.companyId,
      contactId: form.contactId,
      subject: pv.subject,
      body: pv.body,
      replyToEmailId: options.value.replyToEmailId ?? null
    })
    if (mine !== refreshSeq) return
    checks.value = pc.checks
  } catch (e: unknown) {
    if (mine === refreshSeq) checks.value = []
  }
}

function schedule(): void {
  if (timer !== null) clearTimeout(timer)
  timer = setTimeout(() => void refresh(), DEBOUNCE_MS)
}

watch(
  () => [form.accountId, form.companyId, form.contactId, form.subject, form.body],
  () => {
    if (composer.state.open) schedule()
  }
)

function insertVar(name: string): void {
  const text = `{{${name}}}`
  const el = bodyRef.value?.textarea
  if (!el) {
    form.body += text
    return
  }
  const start = el.selectionStart ?? form.body.length
  const end = el.selectionEnd ?? start
  form.body = form.body.slice(0, start) + text + form.body.slice(end)
  void nextTick(() => {
    el.focus()
    el.setSelectionRange(start + text.length, start + text.length)
  })
}

async function onTemplate(id: number | string | null): Promise<void> {
  const tp = templates.value.find((x) => x.id === id)
  if (!tp) return
  if (form.subject.trim() || form.body.trim()) {
    const ok = await confirm({
      title: t('email.composer.template'),
      message: t('email.composer.templateConfirm'),
      confirmText: t('common.ui.confirm')
    })
    if (!ok) {
      form.templateId = null
      return
    }
  }
  form.subject = tp.subject
  form.body = tp.body
}

async function load(): Promise<void> {
  loading.value = true
  loadError.value = null
  try {
    const [acc, tpl] = await Promise.all([emailApi.listAccounts(), emailApi.listTemplates({ size: 100 })])
    accounts.value = acc
    templates.value = tpl.records
    templatePage.value = tpl
    applyPrefill()
    loading.value = false
    void refresh()
  } catch (e: unknown) {
    loadError.value = toApiError(e)
    loading.value = false
  }
}

function applyPrefill(): void {
  const o = options.value
  form.accountId = o.accountId ?? accounts.value.find(usable)?.id ?? null
  form.companyId = o.companyId ?? null
  form.contactId = o.contactId ?? null
  form.subject = o.subject ?? ''
  form.body = o.body ?? ''
  form.templateId = o.templateId ?? null
}

function reset(): void {
  if (timer !== null) clearTimeout(timer)
  timer = null
  refreshSeq++
  Object.assign(form, {
    accountId: null,
    templateId: null,
    companyId: null,
    contactId: null,
    subject: '',
    body: '',
    mode: 'now',
    scheduleAt: null,
    approved: false
  })
  preview.value = null
  checks.value = []
  loadError.value = null
}

function close(): void {
  composer.close()
}

watch(
  () => composer.state.open,
  (open) => {
    if (open) void load()
  },
  { immediate: true }
)

async function submit(): Promise<void> {
  if (!form.accountId) return void ElMessage.warning(t('email.composer.errAccount'))
  if (!form.companyId) return void ElMessage.warning(t('email.composer.errCompany'))
  if (!form.contactId) return void ElMessage.warning(t('email.composer.errContact'))
  if (!form.subject.trim()) return void ElMessage.warning(t('email.composer.errSubject'))
  if (!form.body.trim()) return void ElMessage.warning(t('email.composer.errBody'))
  if (!form.approved) return void ElMessage.warning(t('email.composer.errApproval'))
  if (form.mode === 'later' && !form.scheduleAt) return void ElMessage.warning(t('email.composer.errSchedule'))
  // Authoritative precheck at submit time: the debounced refresh may be stale or racing
  // (a pending refresh invalidates this one via refreshSeq), so submit re-checks the exact
  // current recipient/subject/body instead of trusting possibly outdated check results.
  let blocking: PrecheckCheck[] = []
  try {
    const pv = await emailApi.previewEmail({
      subject: form.subject,
      body: form.body,
      companyId: form.companyId,
      contactId: form.contactId,
      accountId: form.accountId
    })
    preview.value = pv
    const pc: PrecheckResult = await emailApi.precheckEmail({
      accountId: form.accountId,
      companyId: form.companyId,
      contactId: form.contactId,
      subject: pv.subject,
      body: pv.body,
      replyToEmailId: options.value.replyToEmailId ?? null
    })
    blocking = pc.checks.filter((c) => c.state === 'block')
  } catch {
    blocking = [] // precheck unavailable — same semantics as the debounced refresh
  }
  if (blocking.length) {
    ElMessage.error(t('email.composer.blocked', { list: blocking.map((c) => c.message).join('; ') }))
    return
  }
  sending.value = true
  try {
    const res = await emailApi.sendEmail({
      accountId: form.accountId,
      companyId: form.companyId,
      contactId: form.contactId,
      subject: preview.value?.subject ?? form.subject,
      body: preview.value?.body ?? form.body,
      templateId: form.templateId,
      approved: true,
      aiGenerated: !!options.value.aiGenerated,
      scheduleAt: form.mode === 'later' && form.scheduleAt ? form.scheduleAt.toISOString() : null,
      replyToEmailId: options.value.replyToEmailId ?? null,
      followupTaskId: options.value.followupTaskId ?? null,
      idempotencyKey: `idem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    })
    ElMessage.success(t('email.composer.queued', { id: res.id, to: res.to }))
    options.value.onSent?.()
    close()
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    sending.value = false
  }
}
</script>

<style scoped>
.cmp {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 0.9fr);
  gap: 16px;
}
.cmp__col {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.cmp__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
}
.cmp__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.cmp__label {
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
.cmp__ctl {
  width: 100%;
}
.cmp__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}
.cmp__chip {
  font-family: var(--pcb-font-mono, monospace);
  font-size: 11px;
  padding: 2px 7px;
  border: 1px solid var(--pcb-border);
  border-radius: 10px;
  background: var(--pcb-card-bg);
  color: var(--pcb-text-secondary);
  cursor: pointer;
}
.cmp__chip:hover {
  border-color: var(--pcb-primary);
  color: var(--pcb-primary);
}
.cmp__panel {
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  padding: 10px 12px;
}
.cmp__panel-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 6px;
}
.cmp__small {
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
.cmp__to {
  margin: 0 0 6px;
}
.cmp__subject {
  font-weight: 600;
  margin: 0 0 8px;
  overflow-wrap: anywhere;
}
.cmp__body {
  margin: 0 0 8px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-family: inherit;
  font-size: 13px;
  max-height: 220px;
  overflow: auto;
}
.cmp__mark {
  background: #fde68a;
  color: #78350f;
  padding: 0 1px;
}
.cmp__checks {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
  max-height: 210px;
  overflow: auto;
}
.cmp__check {
  display: grid;
  grid-template-columns: 10px 110px minmax(0, 1fr);
  gap: 6px;
  align-items: start;
  font-size: 12px;
}
.cmp__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-top: 4px;
  background: #9ca3af;
}
.cmp__check--ok .cmp__dot {
  background: #10b981;
}
.cmp__check--warn .cmp__dot {
  background: #f59e0b;
}
.cmp__check--block .cmp__dot {
  background: #ef4444;
}
.cmp__check-label {
  color: var(--pcb-text-secondary);
}
.cmp__check-msg {
  overflow-wrap: anywhere;
}
.cmp__note--danger {
  color: var(--pcb-danger);
}
.cmp__note {
  margin: 0;
  font-size: 12px;
}
.cmp__alert {
  margin-bottom: 8px;
}
.cmp__footer {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.cmp__sp {
  flex: 1;
}
.cmp__approve {
  display: block;
  margin-bottom: 10px;
  white-space: normal;
  height: auto;
}
.cmp__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
@media (max-width: 900px) {
  .cmp,
  .cmp__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
