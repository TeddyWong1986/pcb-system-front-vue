<template>
  <el-dialog
    :model-value="modelValue"
    :title="contact ? t('crm.contacts.formEdit', { name: contact.fullName }) : t('crm.contacts.formAdd')"
    width="min(720px, calc(100vw - 24px))"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
    @closed="reset"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-position="top" class="form" @submit.prevent>
      <el-form-item :label="t('crm.contacts.company')" class="form__full" :error="companyError">
        <div class="form__company">
          <CompanySelector
            v-if="companyId == null"
            :model-value="picked?.id ?? null"
            :placeholder="t('crm.contacts.companyPlaceholder')"
            :label="t('crm.contacts.company')"
            @select="onPickCompany"
          />
          <StatusTag v-if="resolvedCompanyName" :value="resolvedCompanyName" :label="resolvedCompanyName" tone="info" />
        </div>
      </el-form-item>
      <el-form-item :label="t('crm.contacts.firstName')">
        <el-input v-model="form.firstName" maxlength="100" />
      </el-form-item>
      <el-form-item :label="t('crm.contacts.lastName')">
        <el-input v-model="form.lastName" maxlength="100" />
      </el-form-item>
      <el-form-item :label="`${t('crm.contacts.fullName')} ${t('crm.contacts.fullNameHint')}`" prop="fullName" class="form__full">
        <el-input v-model="form.fullName" maxlength="200" />
      </el-form-item>
      <el-form-item :label="t('crm.contacts.jobTitle')">
        <el-input v-model="form.jobTitle" maxlength="120" list="crm-titles" />
        <datalist id="crm-titles">
          <option v-for="title in CRM_TITLES" :key="title" :value="title" />
        </datalist>
      </el-form-item>
      <el-form-item :label="t('crm.contacts.department')">
        <el-input v-model="form.department" maxlength="100" />
      </el-form-item>
      <el-form-item :label="t('crm.contacts.email')" prop="email">
        <el-input v-model="form.email" maxlength="200" />
        <div class="form__hint">{{ t('crm.contacts.emailHint') }}</div>
      </el-form-item>
      <el-form-item :label="t('crm.contacts.emailStatus')">
        <div v-if="locked" class="form__locked">
          <StatusTag :value="contact?.emailStatus ?? null" :options="EMAIL_VERIFICATION_OPTIONS" />
          <span class="form__hint">{{ t('crm.contacts.emailStatusLocked') }}</span>
        </div>
        <template v-else>
          <el-select v-model="form.emailStatus" :disabled="!contact">
            <el-option v-for="s in MANUAL_EMAIL_STATUSES" :key="s" :value="s" :label="t(`common.enums.emailStatus.${s}`)" />
          </el-select>
          <div class="form__hint">{{ contact ? t('crm.contacts.emailStatusHint') : t('crm.contacts.emailStatusNew') }}</div>
        </template>
      </el-form-item>
      <el-form-item :label="t('crm.contacts.phone')">
        <el-input v-model="form.phone" maxlength="40" />
      </el-form-item>
      <el-form-item :label="t('crm.contacts.linkedin')" prop="linkedinUrl">
        <el-input v-model="form.linkedinUrl" maxlength="300" placeholder="https://www.linkedin.com/in/…" />
      </el-form-item>
      <el-form-item :label="t('crm.contacts.source')" prop="source">
        <el-select v-model="form.source" :placeholder="t('crm.form.select')">
          <el-option v-for="s in CONTACT_SOURCE_OPTIONS" :key="s.value" :value="s.value" :label="t(s.labelKey)" />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('crm.contacts.sourceUrl')">
        <el-input v-model="form.sourceUrl" maxlength="300" />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="primary" :loading="saving" @click="submit">{{ contact ? t('crm.common.save') : t('crm.common.add') }}</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Add / edit contact (T10; prototype `openContactForm`). A contact always belongs to an active
 * company; emails are optional and never guessed. BOUNCED / UNSUBSCRIBED can only come from real
 * email events, so they are shown read-only (EMAIL-FLOW §10).
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { contactsApi } from '@/api/modules/contacts'
import { toApiError } from '@/api/errors'
import StatusTag from '@/components/common/StatusTag.vue'
import CompanySelector from '@/components/common/CompanySelector.vue'
import { CONTACT_SOURCE_OPTIONS, CRM_TITLES } from './shared'
import { EMAIL_VERIFICATION_OPTIONS, MANUAL_EMAIL_STATUSES } from '@/utils/constants'
import type { CompanyListItem, ContactRow, ContactSource, EmailVerificationStatus } from '@/types'

const props = defineProps<{
  modelValue: boolean
  /** Pre-selected company (company detail / `?companyId=`); omitted = pick one in the form (T11). */
  companyId?: number | null
  companyName?: string
  /** null = create. */
  contact?: ContactRow | null
}>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: [contact: ContactRow]
}>()

const { t } = useI18n()
const formRef = ref<FormInstance>()
const saving = ref(false)
const picked = ref<CompanyListItem | null>(null)
const companyError = ref('')

/** A new contact needs a company; an existing contact keeps the one it belongs to. */
const needsCompanyPick = computed(() => !props.contact && props.companyId == null)
const resolvedCompanyId = computed(() => props.companyId ?? props.contact?.companyId ?? picked.value?.id ?? null)
const resolvedCompanyName = computed(() => props.companyName ?? props.contact?.companyName ?? picked.value?.companyName ?? '')

function onPickCompany(company: CompanyListItem | null): void {
  picked.value = company
  companyError.value = ''
}

interface FormState {
  firstName: string
  lastName: string
  fullName: string
  jobTitle: string
  department: string
  email: string
  emailStatus: EmailVerificationStatus
  phone: string
  linkedinUrl: string
  source: ContactSource | ''
  sourceUrl: string
}

const empty = (): FormState => ({
  firstName: '',
  lastName: '',
  fullName: '',
  jobTitle: '',
  department: '',
  email: '',
  emailStatus: 'UNVERIFIED',
  phone: '',
  linkedinUrl: '',
  source: '',
  sourceUrl: ''
})

const form = reactive<FormState>(empty())

const locked = computed(() => !!props.contact && (props.contact.emailStatus === 'BOUNCED' || props.contact.emailStatus === 'UNSUBSCRIBED'))

function fill(x: ContactRow | null | undefined): void {
  Object.assign(form, empty())
  if (!x) return
  form.firstName = x.firstName ?? ''
  form.lastName = x.lastName ?? ''
  form.fullName = x.fullName
  form.jobTitle = x.jobTitle ?? ''
  form.department = x.department ?? ''
  form.email = x.email ?? ''
  form.emailStatus = x.emailStatus ?? 'UNVERIFIED'
  form.phone = x.phone ?? ''
  form.linkedinUrl = x.linkedinUrl ?? ''
  form.source = x.source
  form.sourceUrl = ''
}

watch(
  () => [props.modelValue, props.contact] as const,
  ([open]) => {
    if (!open) return
    fill(props.contact ?? null)
    picked.value = null
    companyError.value = ''
  },
  { immediate: true }
)

const rules = computed<FormRules<FormState>>(() => ({
  fullName: [
    {
      validator: (_rule, _value, callback) => {
        if (!form.fullName.trim() && !form.firstName.trim() && !form.lastName.trim()) callback(new Error(t('crm.contacts.errName')))
        else callback()
      },
      trigger: 'blur'
    }
  ],
  email: [{ type: 'email', message: t('common.validation.invalidEmail'), trigger: 'blur' }],
  linkedinUrl: [
    {
      pattern: /^$|^https:\/\/(www\.)?linkedin\.com\/(in|company)\/[A-Za-z0-9\-_%.]+\/?$/,
      message: 'https://www.linkedin.com/in/…',
      trigger: 'blur'
    }
  ],
  source: [{ required: true, message: t('crm.contacts.errSource'), trigger: 'change' }]
}))

function reset(): void {
  Object.assign(form, empty())
  formRef.value?.clearValidate()
}

async function submit(): Promise<void> {
  if (needsCompanyPick.value && resolvedCompanyId.value == null) {
    companyError.value = t('crm.contacts.errCompany')
    return
  }
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  const payload = {
    companyId: Number(resolvedCompanyId.value),
    firstName: form.firstName.trim(),
    lastName: form.lastName.trim(),
    fullName: form.fullName.trim(),
    jobTitle: form.jobTitle.trim(),
    department: form.department.trim(),
    email: form.email.trim(),
    phone: form.phone.trim(),
    linkedinUrl: form.linkedinUrl.trim(),
    source: form.source as ContactSource,
    sourceUrl: form.sourceUrl.trim()
  }
  try {
    if (props.contact) {
      const res = await contactsApi.update(props.contact.id, {
        ...payload,
        emailStatus: locked.value ? undefined : form.emailStatus,
        version: props.contact.version
      })
      ElMessage.success(res.changes?.length ? t('crm.contacts.saved') : t('crm.contacts.noChanges'))
      ;(res.warnings ?? []).forEach((w) => ElMessage.warning(w))
      emit('saved', res)
    } else {
      const res = await contactsApi.create(payload)
      ElMessage.success(t('crm.contacts.created', { name: res.fullName }))
      ;(res.warnings ?? []).forEach((w) => ElMessage.warning(w))
      emit('saved', res)
    }
    emit('update:modelValue', false)
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}
.form__full {
  grid-column: 1 / -1;
}
.form__company {
  display: flex;
  align-items: center;
  gap: 8px;
}
.form__locked {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.form__hint {
  font-size: 12px;
  color: var(--pcb-text-secondary);
  line-height: 1.4;
}
@media (max-width: 640px) {
  .form {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
