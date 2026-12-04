<template>
  <section class="page">
    <SettingsNav />
    <PageHeader :title="t('settings.smtp.title')" :subtitle="t('settings.smtp.subtitle')">
      <template #actions>
        <RouterLink to="/email/accounts" class="btn">{{ t('settings.smtp.emailAccounts') }}</RouterLink>
      </template>
    </PageHeader>

    <el-alert type="info" :closable="false" show-icon :title="t('settings.smtp.info')" class="alert" />

    <LoadingState v-if="loading && !data" :rows="6" />
    <ErrorState v-else-if="error" :error="error" :retrying="loading" @retry="retry" />
    <EmptyState
      v-else-if="!accounts.length"
      :title="t('settings.smtp.emptyTitle')"
      :description="t('settings.smtp.emptyDesc')"
      :action-text="t('settings.smtp.emptyAction')"
      @action="router.push('/email/accounts')"
    />

    <div v-else class="card">
      <div class="card-head">
        <div class="card-head__main">
          <el-select
            :model-value="selectedId"
            class="account-select"
            :aria-label="t('settings.smtp.account')"
            @change="onAccountChange"
          >
            <el-option
              v-for="a in accounts"
              :key="a.id"
              :value="a.id"
              :label="`${a.emailAddress}${a.enabled ? '' : ` ${t('settings.smtp.disabled')}`}`"
            />
          </el-select>
          <div class="tags">
            <StatusTag :value="current?.smtpStatus" :options="CONNECTION_TEST_OPTIONS" :label="statusLabel('SMTP')" />
            <StatusTag :value="current?.imapStatus" :options="CONNECTION_TEST_OPTIONS" :label="statusLabel('IMAP')" />
            <span class="small muted">
              {{ current?.lastTestAt ? t('settings.smtp.tested', { at: fmtDateTime(current.lastTestAt) }) : t('settings.smtp.neverTested') }}
            </span>
          </div>
        </div>
        <p v-if="dirty" class="dirty" role="status">{{ t('settings.common.unsaved') }}</p>
      </div>

      <div class="card-body">
        <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent="save">
          <div class="form__grid">
            <el-form-item :label="t('settings.smtp.email')" prop="email">
              <el-input v-model="form.email" maxlength="200" autocomplete="off" />
            </el-form-item>
            <el-form-item :label="t('settings.smtp.authType')" prop="authType">
              <el-select v-model="form.authType">
                <el-option value="App password" :label="t('email.accountForm.authApp')" />
                <el-option value="OAuth 2.0" label="OAuth 2.0" />
                <el-option value="Password" :label="t('email.accountForm.authPassword')" />
              </el-select>
            </el-form-item>
          </div>

          <h4 class="form__section">{{ t('settings.smtp.smtpSection') }}</h4>
          <div class="form__grid">
            <el-form-item :label="t('settings.smtp.smtpHost')" prop="smtpHost">
              <el-input v-model="form.smtpHost" placeholder="smtp.example.com" />
            </el-form-item>
            <el-form-item :label="t('settings.smtp.smtpPort')" prop="smtpPort">
              <el-input-number v-model="form.smtpPort" :min="1" :max="65535" controls-position="right" class="form__num" />
            </el-form-item>
          </div>
          <div class="form__grid">
            <el-form-item :label="t('settings.smtp.smtpSecurity')" prop="smtpSecurity">
              <el-select v-model="form.smtpSecurity">
                <el-option value="SSL/TLS" label="SSL/TLS" />
                <el-option value="STARTTLS" label="STARTTLS" />
              </el-select>
            </el-form-item>
            <el-form-item :label="t('settings.smtp.smtpUser')" prop="smtpUser">
              <el-input v-model="form.smtpUser" autocomplete="off" />
            </el-form-item>
          </div>

          <h4 class="form__section">{{ t('settings.smtp.imapSection') }}</h4>
          <div class="form__grid">
            <el-form-item :label="t('settings.smtp.imapHost')" prop="imapHost">
              <el-input v-model="form.imapHost" placeholder="imap.example.com" />
            </el-form-item>
            <el-form-item :label="t('settings.smtp.imapPort')" prop="imapPort">
              <el-input-number v-model="form.imapPort" :min="1" :max="65535" controls-position="right" class="form__num" />
            </el-form-item>
          </div>
          <div class="form__grid">
            <el-form-item :label="t('settings.smtp.imapSecurity')" prop="imapSecurity">
              <el-select v-model="form.imapSecurity">
                <el-option value="SSL/TLS" label="SSL/TLS" />
                <el-option value="STARTTLS" label="STARTTLS" />
              </el-select>
            </el-form-item>
            <el-form-item :label="t('settings.smtp.imapUser')" prop="imapUser">
              <el-input v-model="form.imapUser" autocomplete="off" />
              <p class="form__hint">{{ t('settings.smtp.imapUserHint') }}</p>
            </el-form-item>
          </div>

          <el-form-item :label="t('settings.smtp.password')" prop="password">
            <el-input
              v-model="form.password"
              type="password"
              show-password
              autocomplete="new-password"
              :placeholder="t('settings.smtp.passwordPh', { hint: current?.credentialHint ?? '••••' })"
            />
            <p class="form__hint">{{ t('settings.smtp.passwordHelp') }}</p>
          </el-form-item>

          <div v-if="current?.smtpMessage" class="msg small">{{ t('settings.smtp.smtpMessage', { message: current.smtpMessage }) }}</div>
          <div v-if="current?.imapMessage" class="msg small">{{ t('settings.smtp.imapMessage', { message: current.imapMessage }) }}</div>
          <p v-if="actionError" class="form__error" role="alert">{{ actionError }}</p>

          <div class="form__footer">
            <el-button :loading="testing === 'SMTP'" @click="test('SMTP')">{{ t('settings.smtp.testSmtp') }}</el-button>
            <el-button :loading="testing === 'IMAP'" @click="test('IMAP')">{{ t('settings.smtp.testImap') }}</el-button>
            <el-button type="primary" :loading="saving" native-type="submit">{{ t('settings.common.save') }}</el-button>
          </div>
        </el-form>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * T18 SMTP / IMAP (prototype pages-settings.js `smtpImap`).
 * Per-account mail server settings; credentials are write-only and only the last 4 characters are
 * shown. A saved configuration never proves the connection — both tests must be run, and they use
 * the SAVED values, so they are refused while the form is dirty.
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import PageHeader from '@/components/common/PageHeader.vue'
import SettingsNav from '@/components/settings/SettingsNav.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { useAsync } from '@/composables/useAsync'
import { useConfirm } from '@/composables/useConfirm'
import { emailApi } from '@/api/modules/email'
import { toApiError } from '@/api/errors'
import { CONNECTION_TEST_OPTIONS } from '@/utils/constants'
import { fmtDateTime } from '@/utils/format'
import { accountRules, type MailAccountForm } from './smtp-rules'
import type { EmailAccountView } from '@/types'

const { t } = useI18n()
const confirm = useConfirm()
const router = useRouter()

type AccountForm = MailAccountForm

const formRef = ref<FormInstance>()
const form = reactive<AccountForm>(blank())
const selectedId = ref<number | null>(null)
const saving = ref(false)
const testing = ref<'SMTP' | 'IMAP' | null>(null)
const actionError = ref('')
/** Snapshot of the saved values — the page is dirty while the form differs. */
const saved = ref('')

function blank(): AccountForm {
  return {
    email: '',
    authType: 'App password',
    smtpHost: '',
    smtpPort: 587,
    smtpSecurity: 'STARTTLS',
    smtpUser: '',
    imapHost: '',
    imapPort: 993,
    imapSecurity: 'SSL/TLS',
    imapUser: '',
    password: ''
  }
}

const { data, error, loading, retry } = useAsync(() => emailApi.listAccounts(), { immediate: true })
const accounts = computed<EmailAccountView[]>(() => data.value ?? [])
const current = computed<EmailAccountView | null>(
  () => accounts.value.find((a) => a.id === selectedId.value) ?? null
)

/** Field values only — the password is never part of the dirty comparison (write-only). */
function snapshot(): string {
  const { password: _password, ...rest } = form
  return JSON.stringify(rest)
}

const dirty = computed(() => saved.value !== '' && snapshot() !== saved.value)

/** "SMTP Connected" / "IMAP Not tested" — the protocol prefix comes from the page, the status from the enum. */
function statusLabel(protocol: 'SMTP' | 'IMAP'): string {
  const account = current.value
  const value = protocol === 'SMTP' ? account?.smtpStatus : account?.imapStatus
  const option = CONNECTION_TEST_OPTIONS.find((o) => o.value === value)
  return `${protocol} ${option ? t(option.labelKey) : (value ?? '—')}`
}

function fill(a: EmailAccountView): void {
  Object.assign(form, {
    email: a.emailAddress,
    authType: a.authType ?? 'App password',
    smtpHost: a.smtpHost,
    smtpPort: a.smtpPort,
    smtpSecurity: a.smtpSecurity,
    smtpUser: a.smtpUser ?? a.username ?? '',
    imapHost: a.imapHost,
    imapPort: a.imapPort,
    imapSecurity: a.imapSecurity,
    imapUser: a.imapUser ?? '',
    password: ''
  })
  saved.value = snapshot()
  formRef.value?.clearValidate()
  actionError.value = ''
}

watch(
  accounts,
  (list) => {
    if (!list.length) return
    const keep = list.some((a) => a.id === selectedId.value)
    if (!keep) selectedId.value = list[0].id
    const a = list.find((x) => x.id === selectedId.value)
    if (a) fill(a)
  },
  { immediate: true }
)

async function onAccountChange(next: number): Promise<void> {
  if (next === selectedId.value) return
  if (dirty.value) {
    const go = await confirm({
      title: t('settings.smtp.discardTitle'),
      message: t('settings.smtp.discardMessage'),
      confirmText: t('settings.smtp.discardConfirm'),
      danger: true
    })
    if (!go) return
  }
  selectedId.value = next
  const a = accounts.value.find((x) => x.id === next)
  if (a) fill(a)
}

const rules = computed<FormRules<MailAccountForm>>(() => accountRules(t))

async function test(protocol: 'SMTP' | 'IMAP'): Promise<void> {
  if (!current.value) return
  if (dirty.value) {
    ElMessage.warning(t('settings.smtp.testFirst'))
    return
  }
  testing.value = protocol
  try {
    const result = await emailApi.testAccount(current.value.id, protocol)
    const message = t('settings.smtp.testResult', {
      protocol,
      status: result.status.replace(/_/g, ' '),
      message: result.message
    })
    if (result.status === 'CONNECTED') ElMessage.success(message)
    else ElMessage.error(message)
    await retry()
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    testing.value = null
  }
}

async function save(): Promise<void> {
  if (!current.value) return
  const ok = await formRef.value?.validate().catch(() => false)
  if (!ok) return
  saving.value = true
  actionError.value = ''
  try {
    const result = await emailApi.updateAccount(current.value.id, {
      name: current.value.accountName,
      senderName: current.value.senderName ?? current.value.accountName,
      dailyLimit: current.value.dailyLimit,
      email: form.email,
      authType: form.authType,
      smtpHost: form.smtpHost,
      smtpPort: form.smtpPort,
      smtpSecurity: form.smtpSecurity,
      smtpUser: form.smtpUser,
      imapHost: form.imapHost,
      imapPort: form.imapPort,
      imapSecurity: form.imapSecurity,
      imapUser: form.imapUser,
      ...(form.password ? { password: form.password } : {})
    })
    ElMessage[result.retestRequired ? 'warning' : 'success'](
      result.retestRequired ? t('settings.smtp.savedRetest') : t('settings.common.saved')
    )
    form.password = ''
    await retry()
  } catch (e: unknown) {
    actionError.value = toApiError(e).message
  } finally {
    saving.value = false
  }
}

onBeforeRouteLeave(async () => {
  if (!dirty.value) return true
  return confirm({
    title: t('settings.smtp.discardTitle'),
    message: t('settings.smtp.discardMessage'),
    confirmText: t('settings.smtp.discardConfirm'),
    danger: true
  })
})
</script>

<style scoped src="./settings-shared.css"></style>

<style scoped>
.alert {
  margin: 0;
}
.card-head {
  align-items: flex-start;
  gap: 12px;
}
.card-head__main {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  min-width: 0;
}
.account-select {
  width: min(320px, 100%);
}
.tags {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.card-body {
  padding-top: 16px;
}
.msg {
  color: var(--pcb-text-secondary);
  margin-bottom: 4px;
}
</style>
