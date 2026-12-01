<template>
  <DetailDrawer :model-value="modelValue" :title="t('leadgen.configDrawer.title', { name: source.name })" size="520px" @update:model-value="onVisible">
    <el-alert v-if="source.id === 'LINKEDIN'" type="warning" show-icon :closable="false" class="li-note">
      <span class="small">{{ t('leadgen.configDrawer.linkedinNote') }}</span>
    </el-alert>

    <el-form ref="formRef" :model="form" label-position="top" @submit.prevent="save">
      <el-form-item :label="t('leadgen.configDrawer.provider')" required prop="provider">
        <el-input v-model="form.provider" :maxlength="120" :placeholder="t('leadgen.configDrawer.providerPlaceholder')" />
      </el-form-item>
      <el-form-item :label="t('leadgen.configDrawer.license')" required prop="license">
        <el-select v-model="form.license" :placeholder="t('common.ui.importLicenseSelect')">
          <el-option v-for="l in licenseOptions" :key="l" :label="l" :value="l" />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('leadgen.configDrawer.credential')" prop="credential">
        <el-input
          v-model="form.credential"
          type="password"
          autocomplete="new-password"
          :placeholder="credentialPlaceholder"
        />
        <p class="muted small cred-hint">{{ t('leadgen.configDrawer.credentialHint') }}</p>
      </el-form-item>
      <el-form-item :label="t('leadgen.configDrawer.rateLimit')" prop="rateLimit">
        <el-input v-model="form.rateLimit" type="number" :min="1" :max="600" />
      </el-form-item>
      <el-form-item :label="t('leadgen.configDrawer.scope')" prop="scope">
        <el-input v-model="form.scope" type="textarea" :maxlength="500" :rows="3" :placeholder="t('leadgen.configDrawer.scopePlaceholder')" />
      </el-form-item>
    </el-form>

    <p class="muted small save-hint">
      <Info :size="13" aria-hidden="true" /> {{ t('leadgen.configDrawer.saveHint') }}
    </p>

    <template #footer>
      <el-button @click="onVisible(false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="primary" :loading="saving" @click="save">{{ t('leadgen.configDrawer.save') }}</el-button>
    </template>
  </DetailDrawer>
</template>

<script setup lang="ts">
/**
 * Configure drawer (prototype `configure`): provider + licence basis are required (DATA-SOURCE
 * §2 — CONFIGURED needs a protected configuration and licence). The credential is write-only:
 * stored as an encrypted reference, never returned to the browser; blank keeps the current value
 * (TBD-20/25). Saving sets NOT_CONFIGURED → CONFIGURED and CONNECTED → CONFIGURED (re-test).
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { Info } from 'lucide-vue-next'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import { leadgenApi } from '@/api/modules/leadgen'
import { errMsg } from './helpers'
import type { DataSourceView } from '@/types'

const LICENSES = [
  'Provider API terms',
  'Licensed data vendor contract',
  'robots.txt and site terms checked per domain',
  'Official API — approved application',
  'Exhibitor directory terms permit reuse',
  'Lawful user import'
]

const props = defineProps<{ modelValue: boolean; source: DataSourceView }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; saved: [] }>()
const { t } = useI18n()
const formRef = ref<FormInstance>()
const saving = ref(false)

const form = reactive({ provider: '', license: '', credential: '', rateLimit: '', scope: '' })

const licenseOptions = computed(() =>
  props.source.license && !LICENSES.includes(props.source.license) ? [...LICENSES, props.source.license] : LICENSES
)

const credentialPlaceholder = computed(() =>
  props.source.credentialRef
    ? t('leadgen.configDrawer.credentialSet', { hint: props.source.credentialHint ?? '••••' })
    : t('leadgen.configDrawer.credentialNew')
)

watch(
  () => [props.modelValue, props.source] as const,
  ([open]) => {
    if (open) {
      form.provider = props.source.provider ?? ''
      form.license = props.source.license ?? ''
      form.credential = ''
      form.rateLimit = props.source.rateLimit ? String(props.source.rateLimit) : ''
      form.scope = props.source.scope ?? ''
      formRef.value?.clearValidate()
    }
  },
  { immediate: true }
)

const rules: FormRules = {
  provider: [{ required: true, message: () => t('common.validation.required'), trigger: 'blur' }],
  license: [{ required: true, message: () => t('leadgen.configDrawer.licenseRequired'), trigger: 'change' }],
  credential: [
    {
      validator: (_rule, value: string, callback: (error?: Error) => void) => {
        if (value && value.length < 8) callback(new Error(t('leadgen.configDrawer.credentialShort')))
        else callback()
      },
      trigger: 'blur'
    }
  ],
  rateLimit: [
    {
      validator: (_rule, value: string, callback: (error?: Error) => void) => {
        if (value === '' || value == null) callback()
        else {
          const n = Number(value)
          if (!Number.isInteger(n) || n < 1 || n > 600) callback(new Error(t('leadgen.configDrawer.rateLimitInvalid')))
          else callback()
        }
      },
      trigger: 'blur'
    }
  ]
}

function onVisible(value: boolean): void {
  emit('update:modelValue', value)
}

async function save(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  try {
    const data = await leadgenApi.saveSourceConfig(props.source.id, {
      provider: form.provider.trim(),
      license: form.license,
      ...(form.credential ? { credential: form.credential } : {}),
      rateLimit: form.rateLimit === '' ? null : Number(form.rateLimit),
      scope: form.scope
    })
    void ElMessage.success(
      t('leadgen.configDrawer.saved', {
        name: props.source.name,
        capability: t(`common.enums.capability.${data.capability}`)
      })
    )
    emit('update:modelValue', false)
    emit('saved')
  } catch (e) {
    void ElMessage.error(errMsg(e))
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.li-note {
  margin-bottom: 12px;
}
.cred-hint {
  margin: 4px 0 0;
}
.save-hint {
  margin-top: 12px;
  display: flex;
  gap: 6px;
  align-items: flex-start;
}
.muted {
  color: var(--pcb-text-secondary);
}
.small {
  font-size: 12px;
}
</style>
