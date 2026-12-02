<template>
  <el-dialog
    :model-value="modelValue"
    :title="company ? t('crm.form.editTitle', { name: company.companyName }) : t('crm.form.addTitle')"
    width="min(760px, calc(100vw - 24px))"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
    @closed="reset"
  >
    <el-alert v-if="conflict" type="error" :closable="false" show-icon class="form__conflict">
      <span>{{ conflict }} {{ t('crm.form.conflict') }}</span>
      <el-button link type="primary" size="small" @click="emit('stale')">{{ t('crm.form.reload') }}</el-button>
    </el-alert>

    <el-form ref="formRef" :model="form" :rules="rules" label-position="top" class="form" @submit.prevent>
      <el-form-item :label="t('crm.form.companyName')" prop="companyName" class="form__full">
        <el-input v-model="form.companyName" maxlength="200" />
      </el-form-item>
      <el-form-item :label="t('crm.form.legalName')">
        <el-input v-model="form.legalName" maxlength="200" />
      </el-form-item>
      <el-form-item :label="t('crm.form.website')" prop="website">
        <el-input v-model="form.website" maxlength="300" placeholder="https://" />
        <div v-if="websiteError" class="form__error" role="alert">{{ websiteError }}</div>
        <div v-else class="form__hint">{{ t('crm.form.websiteHint') }}</div>
      </el-form-item>
      <el-form-item :label="t('crm.form.country')" prop="countryCode">
        <el-select v-model="form.countryCode" filterable :placeholder="t('crm.form.select')">
          <el-option v-for="c in COUNTRY_OPTIONS" :key="c.code" :value="c.code" :label="`${c.name} (${c.code})`" />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('crm.form.region')">
        <el-input v-model="form.region" maxlength="100" />
      </el-form-item>
      <el-form-item :label="t('crm.form.city')">
        <el-input v-model="form.city" maxlength="100" />
      </el-form-item>
      <el-form-item :label="t('crm.form.address')">
        <el-input v-model="form.address" maxlength="300" />
      </el-form-item>
      <el-form-item :label="t('crm.form.industry')">
        <el-select v-model="form.industry" :placeholder="t('crm.common.unknown')">
          <el-option v-for="i in CRM_INDUSTRIES" :key="i" :value="i" :label="i" />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('crm.form.companyType')">
        <el-select v-model="form.companyType" :placeholder="t('crm.common.unknown')">
          <el-option v-for="i in COMPANY_TYPE_OPTIONS" :key="i" :value="i" :label="i" />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('crm.form.employeeSize')">
        <el-select v-model="form.employeeSize" :placeholder="t('crm.common.unknown')">
          <el-option v-for="s in CRM_SIZES" :key="s" :value="s" :label="s" />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('crm.form.pcbRelated')">
        <el-select v-model="form.pcbRelated" :placeholder="t('crm.common.unknown')">
          <el-option value="true" :label="t('crm.enum.yes')" />
          <el-option value="false" :label="t('crm.enum.no')" />
        </el-select>
      </el-form-item>
      <el-form-item :label="`${t('crm.form.annualRevenue')} ${t('crm.form.annualRevenueHint')}`" prop="annualRevenue">
        <div class="form__row">
          <el-input-number v-model="form.annualRevenue" :min="0" :step="1" :controls="false" class="form__grow" />
          <el-select v-model="form.revenueCurrency" :placeholder="t('crm.enum.currency')" class="form__currency">
            <el-option v-for="c in REVENUE_CURRENCIES" :key="c" :value="c" :label="c" />
          </el-select>
        </div>
      </el-form-item>
      <el-form-item :label="t('crm.form.revenuePeriod')">
        <el-input v-model="form.revenuePeriod" maxlength="20" :placeholder="t('crm.form.revenuePeriodHint')" />
      </el-form-item>
      <el-form-item :label="t('crm.form.products')" class="form__full">
        <el-input v-model="form.products" maxlength="300" :placeholder="t('crm.form.productsHint')" />
      </el-form-item>
      <el-form-item :label="t('crm.form.description')" class="form__full">
        <el-input v-model="form.description" type="textarea" :rows="3" maxlength="2000" />
      </el-form-item>
      <template v-if="company">
        <el-form-item :label="`${t('crm.form.leadGrade')} ${t('crm.form.leadGradeHint')}`">
          <el-select v-model="form.leadGrade" :placeholder="t('crm.enum.notGraded')">
            <el-option v-for="g in ['A', 'B', 'C', 'D']" :key="g" :value="g" :label="g" />
          </el-select>
        </el-form-item>
        <el-form-item :label="`${t('crm.form.reason')} ${t('crm.form.reasonHint')}`" prop="reason">
          <el-input v-model="form.reason" maxlength="200" />
        </el-form-item>
      </template>
      <el-form-item v-else :label="t('crm.form.sourceNote')" prop="sourceNote" class="form__full">
        <el-input v-model="form.sourceNote" maxlength="300" :placeholder="t('crm.form.sourceNoteHint')" />
      </el-form-item>
    </el-form>

    <template #footer>
      <div class="form__footer">
        <span v-if="company" class="form__version">{{ t('crm.form.versionNote', { version: company.version }) }}</span>
        <el-button @click="emit('update:modelValue', false)">{{ t('crm.form.cancel') }}</el-button>
        <el-button type="primary" :loading="saving" @click="submit">
          {{ company ? t('crm.form.save') : t('crm.form.create') }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Add / edit company dialog (T10; prototype pages-crm.js `openCompanyForm`).
 *
 * - Create: source / evidence note is required (facts must have a source, DATA-SOURCE §10).
 * - Revenue without a currency is rejected: no default currency is assumed.
 * - A manual grade override needs a reason (scores come from Lead Scoring, TBD-16).
 * - Domain duplicates answer 409 and are shown on the website field; duplicates are never merged
 *   silently. A version conflict shows a "Reload latest" action instead of retrying with a stale
 *   version.
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import { COMPANY_TYPE_OPTIONS, COUNTRY_OPTIONS } from '@/utils/constants'
import { CRM_INDUSTRIES, CRM_SIZES, REVENUE_CURRENCIES } from './shared'
import type { CompanyCreatePayload, CompanyDetail, CompanyRow } from '@/types'

const props = defineProps<{
  modelValue: boolean
  /** null = create. */
  company?: CompanyRow | null
}>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: [company: CompanyDetail]
  /** Stale version: the caller should reload the record. */
  stale: []
}>()

const { t } = useI18n()
const formRef = ref<FormInstance>()
const saving = ref(false)
const conflict = ref('')
const websiteError = ref('')

interface FormState {
  companyName: string
  legalName: string
  website: string
  countryCode: string
  region: string
  city: string
  address: string
  industry: string
  companyType: string
  employeeSize: string
  pcbRelated: string
  annualRevenue: number | null
  revenueCurrency: string
  revenuePeriod: string
  products: string
  description: string
  leadGrade: string
  reason: string
  sourceNote: string
}

const empty = (): FormState => ({
  companyName: '',
  legalName: '',
  website: '',
  countryCode: '',
  region: '',
  city: '',
  address: '',
  industry: '',
  companyType: '',
  employeeSize: '',
  pcbRelated: '',
  annualRevenue: null,
  revenueCurrency: '',
  revenuePeriod: '',
  products: '',
  description: '',
  leadGrade: '',
  reason: '',
  sourceNote: ''
})

const form = reactive<FormState>(empty())

function fill(c: CompanyRow | null | undefined): void {
  Object.assign(form, empty())
  if (!c) return
  form.companyName = c.companyName
  form.legalName = c.legalName ?? ''
  form.website = c.website ?? ''
  form.countryCode = c.countryCode
  form.region = c.region ?? ''
  form.city = c.city ?? ''
  form.address = c.address ?? ''
  form.industry = c.industry ?? ''
  form.companyType = c.companyType ?? ''
  form.employeeSize = c.employeeSize ?? ''
  form.pcbRelated = c.pcbRelated === null ? '' : String(c.pcbRelated)
  form.annualRevenue = c.annualRevenue
  form.revenueCurrency = c.revenueCurrency ?? ''
  form.revenuePeriod = c.revenuePeriod ?? ''
  form.products = c.products ?? ''
  form.description = c.description ?? ''
  form.leadGrade = c.leadGrade ?? ''
}

watch(
  () => [props.modelValue, props.company] as const,
  ([open]) => {
    if (open) fill(props.company ?? null)
  },
  { immediate: true }
)

const rules = computed<FormRules<FormState>>(() => ({
  companyName: [{ required: true, message: t('crm.form.errName'), trigger: 'blur' }],
  website: [
    { required: true, message: t('crm.form.errWebsite'), trigger: 'blur' },
    { pattern: /^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+.*$/i, message: t('crm.form.errUrl'), trigger: 'blur' }
  ],
  countryCode: [{ required: true, message: t('crm.form.errCountry'), trigger: 'change' }],
  sourceNote: props.company ? [] : [{ required: true, message: t('crm.form.errSource'), trigger: 'blur' }],
  reason: [
    {
      validator: (_rule, _value, callback) => {
        const changed = (form.leadGrade || '') !== (props.company?.leadGrade ?? '')
        if (changed && !form.reason.trim()) callback(new Error(t('crm.form.errReason')))
        else callback()
      },
      trigger: 'blur'
    }
  ],
  annualRevenue: [
    {
      validator: (_rule, value: number | null, callback) => {
        if (value !== null && value !== undefined && value < 0) callback(new Error(t('crm.form.errRevenue')))
        else callback()
      },
      trigger: 'change'
    }
  ]
}))

function reset(): void {
  formRef.value?.clearValidate()
  conflict.value = ''
  websiteError.value = ''
  Object.assign(form, empty())
}

function payload(): CompanyCreatePayload {
  return {
    companyName: form.companyName.trim(),
    legalName: form.legalName.trim(),
    website: form.website.trim(),
    countryCode: form.countryCode,
    region: form.region.trim(),
    city: form.city.trim(),
    address: form.address.trim(),
    industry: form.industry,
    companyType: form.companyType,
    employeeSize: form.employeeSize,
    annualRevenue: form.annualRevenue,
    revenueCurrency: form.revenueCurrency || null,
    revenuePeriod: form.revenuePeriod.trim(),
    products: form.products.trim(),
    description: form.description.trim(),
    pcbRelated: form.pcbRelated === '' ? null : form.pcbRelated,
    sourceNote: form.sourceNote.trim()
  }
}

async function submit(): Promise<void> {
  conflict.value = ''
  websiteError.value = ''
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  if (form.annualRevenue !== null && !form.revenueCurrency) {
    ElMessage.warning(t('crm.form.errCurrency'))
    return
  }
  saving.value = true
  try {
    if (props.company) {
      const res = await companiesApi.update(props.company.id, {
        fields: {
          companyName: form.companyName.trim(),
          legalName: form.legalName.trim(),
          website: form.website.trim(),
          countryCode: form.countryCode,
          region: form.region.trim(),
          city: form.city.trim(),
          address: form.address.trim(),
          industry: form.industry,
          companyType: form.companyType,
          employeeSize: form.employeeSize,
          pcbRelated: form.pcbRelated === '' ? null : form.pcbRelated,
          annualRevenue: form.annualRevenue,
          revenueCurrency: form.revenueCurrency || null,
          revenuePeriod: form.revenuePeriod.trim(),
          products: form.products.trim(),
          description: form.description.trim(),
          leadGrade: form.leadGrade || null
        },
        reason: form.reason.trim(),
        version: props.company.version
      })
      ElMessage.success(res.changes.length ? t('crm.form.saved', { count: res.changes.length }) : t('crm.form.noChanges'))
      emit('saved', res)
      emit('update:modelValue', false)
    } else {
      const created = await companiesApi.create(payload())
      ElMessage.success(t('crm.form.created', { name: created.companyName }))
      emit('saved', created)
      emit('update:modelValue', false)
    }
  } catch (e: unknown) {
    const err = toApiError(e)
    if (err.code === 409 && /[Dd]omain/.test(err.message)) {
      websiteError.value = `${err.message} — duplicates are never merged silently`
    } else if (err.code === 409 && /[Vv]ersion/.test(err.message)) {
      conflict.value = err.message
    } else {
      ElMessage.error(err.message)
    }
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
.form__row {
  display: flex;
  gap: 8px;
  width: 100%;
}
.form__grow {
  flex: 1;
  min-width: 0;
}
.form__currency {
  width: 110px;
  flex: none;
}
.form__error {
  font-size: 12px;
  color: var(--pcb-danger);
  line-height: 1.4;
}
.form__hint {
  font-size: 12px;
  color: var(--pcb-text-secondary);
  line-height: 1.4;
}
.form__conflict {
  margin-bottom: 12px;
}
.form__footer {
  display: flex;
  align-items: center;
  gap: 8px;
}
.form__version {
  margin-right: auto;
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
@media (max-width: 640px) {
  .form {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
