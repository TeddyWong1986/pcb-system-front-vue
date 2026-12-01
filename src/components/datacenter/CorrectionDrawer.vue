<template>
  <DetailDrawer
    :model-value="modelValue"
    :title="t('datacenter.correct.title', { id: rawId })"
    size="600px"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <LoadingState v-if="loading" :rows="8" />
    <ErrorState v-else-if="error" :error="error" @retry="load" />
    <template v-else-if="detail">
      <EmptyState v-if="!detail.editable" :title="t('datacenter.drawer.locked')" :description="t('datacenter.drawer.lockedDesc', { status: detail.processingStatus })" />
      <form v-else class="cor" novalidate @submit.prevent="save">
        <el-alert type="info" :closable="false" :title="t('datacenter.correct.info', { version: detail.version + 1 })" />
        <div v-for="f in FIELDS" :key="f.key" class="cor__field">
          <label :for="`cor-${f.key}`">{{ t(f.labelKey) }} <span v-if="f.required" class="cor__req" aria-hidden="true">*</span></label>
          <el-select
            v-if="f.options"
            :id="`cor-${f.key}`"
            v-model="values[f.key]"
            :placeholder="t('datacenter.reject.selectPlaceholder')"
            clearable
            @change="clearError(f.key)"
          >
            <el-option v-for="o in f.options" :key="o" :value="o" :label="o" />
          </el-select>
          <el-input
            v-else
            :id="`cor-${f.key}`"
            v-model="values[f.key]"
            :maxlength="f.max"
            :placeholder="f.placeholder"
            @input="clearError(f.key)"
          />
          <span class="cor__raw">{{ t('datacenter.correct.rawPrefix') }}<RawValue :value="rawOf(f.key)" inline /></span>
          <span v-if="errors[f.key]" class="cor__err" role="alert">{{ errors[f.key] }}</span>
        </div>
        <div class="cor__field">
          <label for="cor-note">{{ t('datacenter.correct.note') }} <span class="cor__req" aria-hidden="true">*</span> <span class="cor__hint">{{ t('datacenter.correct.noteHint') }}</span></label>
          <el-input id="cor-note" v-model="note" type="textarea" :rows="3" maxlength="300" show-word-limit :placeholder="t('datacenter.correct.notePlaceholder')" @input="errors.note = ''" />
          <span v-if="errors.note" class="cor__err" role="alert">{{ errors.note }}</span>
        </div>
      </form>
    </template>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="primary" :loading="saving" :disabled="!detail?.editable" @click="save">{{ t('datacenter.correct.save') }}</el-button>
    </template>
  </DetailDrawer>
</template>

<script setup lang="ts">
/**
 * Manual correction (prototype `openCorrect`, Phase 4 `CorrectionDrawer`): the original value is
 * shown under every field, a note is mandatory (audit trail) and the request carries the version
 * so a concurrent change answers 409 instead of overwriting it. A correction creates a new
 * normalized version — the raw record is never touched.
 */
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import RawValue from '@/components/common/RawValue.vue'
import { dataCenterApi } from '@/api/modules/datacenter'
import { toApiError, type ApiError } from '@/api/errors'
import { errMsg } from '@/components/leadgen/helpers'
import { COMPANY_TYPE_OPTIONS, COUNTRY_OPTIONS } from '@/utils/constants'
import type { NormalizedRecordDetail } from '@/types'

const props = defineProps<{ modelValue: boolean; rawId: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; saved: [detail: NormalizedRecordDetail] }>()
const { t } = useI18n()

type Key = 'companyName' | 'legalForm' | 'country' | 'website' | 'email' | 'phone' | 'industry' | 'companyType'
interface Field {
  key: Key
  labelKey: string
  required?: boolean
  max?: number
  placeholder?: string
  options?: string[]
}

const FIELDS: Field[] = [
  { key: 'companyName', labelKey: 'datacenter.drawer.fCompanyName', required: true, max: 200 },
  { key: 'legalForm', labelKey: 'datacenter.drawer.fLegalForm', max: 40, placeholder: t('datacenter.correct.legalFormPlaceholder') },
  { key: 'country', labelKey: 'datacenter.drawer.fCountry', required: true, options: COUNTRY_OPTIONS.map((c) => c.code) },
  { key: 'website', labelKey: 'datacenter.drawer.fWebsite', max: 300, placeholder: t('datacenter.correct.websitePlaceholder') },
  { key: 'email', labelKey: 'datacenter.drawer.fEmail', max: 200 },
  { key: 'phone', labelKey: 'datacenter.drawer.fPhone', max: 40 },
  { key: 'industry', labelKey: 'datacenter.drawer.fIndustry', max: 100 },
  { key: 'companyType', labelKey: 'datacenter.drawer.fCompanyType', options: COMPANY_TYPE_OPTIONS }
]

const detail = ref<NormalizedRecordDetail | null>(null)
const loading = ref(false)
const saving = ref(false)
const error = ref<ApiError | null>(null)
const note = ref('')
const values = reactive<Record<Key, string>>({
  companyName: '',
  legalForm: '',
  country: '',
  website: '',
  email: '',
  phone: '',
  industry: '',
  companyType: ''
})
const errors = reactive<Record<string, string>>({})

function clearError(key: string): void {
  errors[key] = ''
}

function rawOf(key: Key): string | null {
  const d = detail.value
  if (!d) return null
  if (key === 'country') return d.original.country
  if (key === 'legalForm') return d.original.legalForm ?? null
  return (d.original as unknown as Record<string, string | null>)[key] ?? null
}

function currentValue(key: Key): string {
  const d = detail.value
  if (!d) return ''
  const override = d.overrides[key]
  if (override !== undefined) return override
  if (key === 'country') return d.fields?.countryCode ?? ''
  if (key === 'legalForm') return d.fields?.legalForm ?? ''
  return (d.fields as unknown as Record<string, string | null> | null)?.[key] ?? ''
}

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const d = await dataCenterApi.getNormalized(props.rawId)
    detail.value = d
    note.value = ''
    for (const k of Object.keys(values) as Key[]) values[k] = currentValue(k)
    for (const k of Object.keys(errors)) errors[k] = ''
  } catch (e) {
    error.value = toApiError(e)
    detail.value = null
  } finally {
    loading.value = false
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (open && props.rawId) void load()
  }
)

async function save(): Promise<void> {
  const d = detail.value
  if (!d || !d.editable) return
  errors.companyName = values.companyName.trim() ? '' : t('common.validation.required')
  errors.country = values.country ? '' : t('datacenter.correct.countryRequired')
  errors.note = note.value.trim().length >= 3 ? '' : note.value.trim() ? t('datacenter.correct.noteMin') : t('datacenter.correct.noteRequired')
  if (errors.companyName || errors.country || errors.note) return
  saving.value = true
  try {
    const overrides: Record<string, string> = {}
    for (const k of Object.keys(values) as Key[]) overrides[k] = values[k].trim()
    const saved = await dataCenterApi.correctNormalized(props.rawId, { overrides, note: note.value.trim(), version: d.version })
    void ElMessage({
      type: saved.normStatus === 'FAILED' ? 'warning' : 'success',
      message: t('datacenter.correct.saved', { id: props.rawId, version: saved.version, status: t(`datacenter.enum.normStatus.${saved.normStatus}`) })
    })
    emit('saved', saved)
    emit('update:modelValue', false)
  } catch (e) {
    void ElMessage.error(errMsg(e))
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.cor {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cor__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 12px;
}
.cor__field label {
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
}
.cor__req {
  color: var(--pcb-danger);
}
.cor__hint {
  color: var(--pcb-text-secondary);
}
.cor__raw {
  font-size: 11.5px;
  color: var(--pcb-text-secondary);
  overflow-wrap: anywhere;
}
.cor__err {
  font-size: 12px;
  color: var(--pcb-danger);
}
</style>
