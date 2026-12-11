<template>
  <section class="page">
    <SettingsNav />
    <PageHeader :title="t('settings.ai.title')" :subtitle="t('settings.ai.subtitle')" />

    <LoadingState v-if="loading && !data" :rows="6" />
    <ErrorState v-else-if="error" :error="error" :retrying="loading" @retry="retry" />

    <div v-else class="grid">
      <div class="card">
        <div class="card-head">
          <h2 class="card-title">{{ t('settings.ai.title') }}</h2>
          <p v-if="dirty" class="dirty" role="status">{{ t('settings.common.unsaved') }}</p>
        </div>
        <div class="card-body">
          <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent="save">
            <el-form-item :label="t('settings.ai.provider')" prop="provider">
              <el-select v-model="form.provider">
                <el-option
                  v-for="p in PROVIDERS"
                  :key="p"
                  :value="p"
                  :label="t(`settings.ai.providers.${p}`)"
                />
              </el-select>
            </el-form-item>

            <template v-if="isExternal">
              <el-form-item :label="t('settings.ai.baseUrl')" prop="baseUrl">
                <el-input v-model="form.baseUrl" :placeholder="t('settings.ai.baseUrlPh')" />
                <p class="form__hint">{{ t('settings.ai.baseUrlHelp') }}</p>
              </el-form-item>
              <el-form-item :label="t('settings.ai.apiKey')" prop="apiKey">
                <el-input
                  v-model="form.apiKey"
                  type="password"
                  show-password
                  autocomplete="new-password"
                  :placeholder="ai?.apiKeyHint ? t('settings.ai.apiKeyKeep', { hint: ai.apiKeyHint }) : t('settings.ai.apiKeyNew')"
                />
              </el-form-item>
              <el-form-item :label="t('settings.ai.model')" prop="model">
                <el-input v-model="form.model" :placeholder="t('settings.ai.modelPh')" />
              </el-form-item>
            </template>

            <div class="form__grid">
              <el-form-item :label="t('settings.ai.temperature')" prop="temperature">
                <el-input-number v-model="form.temperature" :min="0" :max="1" :step="0.05" :precision="2" controls-position="right" class="form__num" />
                <p class="form__hint">{{ t('settings.ai.temperatureHelp') }}</p>
              </el-form-item>
              <el-form-item :label="t('settings.ai.maxTokens')" prop="maxTokens">
                <el-input-number v-model="form.maxTokens" :min="128" :max="8192" :step="128" controls-position="right" class="form__num" />
              </el-form-item>
            </div>
            <el-form-item :label="t('settings.ai.maxDailyRuns')" prop="maxDailyRuns">
              <el-input-number v-model="form.maxDailyRuns" :min="1" :max="5000" controls-position="right" class="form__num" />
            </el-form-item>

            <p v-if="ai?.lastTest" class="last-test small">
              <StatusTag :value="ai.lastTest.status" :options="AI_TEST_OPTIONS" />
              <span>{{ ai.lastTest.message }}</span>
              <span class="muted">· {{ fmtDateTime(ai.lastTest.at) }}</span>
            </p>
            <p v-if="actionError" class="form__error" role="alert">{{ actionError }}</p>

            <div class="form__footer">
              <el-button :loading="testing" @click="test">{{ t('settings.ai.test') }}</el-button>
              <el-button type="primary" :loading="saving" native-type="submit">{{ t('settings.common.save') }}</el-button>
            </div>
          </el-form>
        </div>
      </div>

      <aside class="side">
        <section class="card">
          <div class="card-head"><h2 class="card-title">{{ t('settings.ai.dataShared') }}</h2></div>
          <div class="card-body">
            <p class="small">{{ ai?.dataSharing }}</p>
            <p class="small muted">{{ t('settings.ai.dataSharedNote') }}</p>
          </div>
        </section>
        <section class="card">
          <div class="card-head"><h2 class="card-title">{{ t('settings.ai.alwaysOn') }}</h2></div>
          <div class="card-body">
            <ul class="list">
              <li>{{ t('settings.ai.alwaysOn1') }}</li>
              <li>{{ t('settings.ai.alwaysOn2') }}</li>
              <li>{{ t('settings.ai.alwaysOn3') }}</li>
              <li>{{ t('settings.ai.alwaysOn4') }}</li>
            </ul>
          </div>
        </section>
        <section class="card">
          <div class="card-head"><h2 class="card-title">{{ t('settings.common.recentChanges') }}</h2></div>
          <div class="card-body">
            <AppTimeline :items="aiHistory" />
          </div>
        </section>
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * T18 AI Configuration (prototype pages-settings.js `aiConfig`).
 * The key is write-only (only `••••1234` is ever returned); the base URL must be https and a
 * public host (SSRF guard). "Test" performs a real probe in the Java backend: CONNECTED /
 * AUTH_FAILED / TIMEOUT / UNREACHABLE / NOT_CONFIGURED are distinct states (J21, Q-27).
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import PageHeader from '@/components/common/PageHeader.vue'
import SettingsNav from '@/components/settings/SettingsNav.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import AppTimeline from '@/components/common/AppTimeline.vue'
import { useAsync } from '@/composables/useAsync'
import { useConfirm } from '@/composables/useConfirm'
import { settingsApi } from '@/api/modules/settings'
import { toApiError } from '@/api/errors'
import { fmtDateTime } from '@/utils/format'
import { checkHttpsUrl, VALIDATION_MESSAGE_KEYS } from '@/utils/validators'
import type { AiProvider, AiTestResult } from '@/types'
import type { EnumOption, TagTone } from '@/utils/constants'
import type { TimelineItem } from '@/components/common/types'

const { t } = useI18n()
const confirm = useConfirm()

const PROVIDERS: AiProvider[] = ['NONE', 'DEMO_FIXTURE', 'OPENAI_COMPATIBLE', 'AZURE_OPENAI', 'OTHER']

const AI_TEST_OPTIONS: EnumOption<AiTestResult['status']>[] = [
  { value: 'CONNECTED', labelKey: 'settings.ai.testStatus.connected', tagType: 'success' as TagTone },
  { value: 'CONFIGURED', labelKey: 'settings.ai.testStatus.configured', tagType: 'warning' as TagTone },
  { value: 'NOT_CONFIGURED', labelKey: 'settings.ai.testStatus.notConfigured', tagType: 'info' as TagTone },
  { value: 'AUTH_FAILED', labelKey: 'settings.ai.testStatus.authFailed', tagType: 'danger' as TagTone },
  { value: 'TIMEOUT', labelKey: 'settings.ai.testStatus.timeout', tagType: 'warning' as TagTone },
  { value: 'UNREACHABLE', labelKey: 'settings.ai.testStatus.unreachable', tagType: 'danger' as TagTone }
]

interface AiForm {
  provider: AiProvider
  baseUrl: string
  apiKey: string
  model: string
  temperature: number
  maxTokens: number
  maxDailyRuns: number
}

const formRef = ref<FormInstance>()
const form = reactive<AiForm>({
  provider: 'NONE',
  baseUrl: '',
  apiKey: '',
  model: '',
  temperature: 0.2,
  maxTokens: 1024,
  maxDailyRuns: 200
})
const saving = ref(false)
const testing = ref(false)
const actionError = ref('')
const saved = ref('')

const { data, error, loading, retry } = useAsync(() => settingsApi.get(), { immediate: true })
const ai = computed(() => data.value?.ai ?? null)
const version = computed(() => data.value?.version ?? 1)
const isExternal = computed(() => form.provider !== 'NONE' && form.provider !== 'DEMO_FIXTURE')

function snapshot(): string {
  return JSON.stringify({ ...form, apiKey: '' })
}

const dirty = computed(() => saved.value !== '' && snapshot() !== saved.value)

watch(
  ai,
  (value) => {
    if (!value) return
    Object.assign(form, {
      provider: value.provider as AiProvider,
      baseUrl: value.baseUrl ?? '',
      apiKey: '',
      model: value.provider === 'NONE' ? '' : value.model,
      temperature: value.temperature,
      maxTokens: value.maxTokens,
      maxDailyRuns: value.maxDailyRuns
    })
    saved.value = snapshot()
    formRef.value?.clearValidate()
  },
  { immediate: true }
)

const aiHistory = computed<TimelineItem[]>(() =>
  (data.value?.history ?? [])
    .filter((h) => h.area === 'AI')
    .map((h) => ({ text: h.detail, at: h.at, meta: t('settings.common.versionTag', { version: h.version }) }))
)

const rules = computed<FormRules<AiForm>>(() => ({
  baseUrl: [
    {
      validator: (_r, v: string, cb: (e?: Error) => void) => {
        if (!isExternal.value) return cb()
        const code = checkHttpsUrl(v)
        cb(code ? new Error(code === 'httpsRequired' ? t('settings.ai.baseUrlHttps') : t(VALIDATION_MESSAGE_KEYS[code])) : undefined)
      }
    }
  ],
  apiKey: [
    {
      validator: (_r, v: string, cb: (e?: Error) => void) => {
        if (!isExternal.value || ai.value?.apiKeyHint) return cb()
        cb(v.trim() ? undefined : new Error(t('common.validation.required')))
      }
    }
  ],
  model: [
    {
      validator: (_r, v: string, cb: (e?: Error) => void) => {
        if (!isExternal.value) return cb()
        cb(v.trim() ? undefined : new Error(t('common.validation.required')))
      }
    }
  ]
}))

async function save(): Promise<void> {
  const ok = await formRef.value?.validate().catch(() => false)
  if (!ok) return
  if (form.provider === 'NONE' && ai.value?.provider !== 'NONE') {
    const go = await confirm({
      title: t('settings.ai.switchOffTitle'),
      message: t('settings.ai.switchOffMessage'),
      confirmText: t('settings.ai.switchOffConfirm'),
      danger: true
    })
    if (!go) return
  }
  saving.value = true
  actionError.value = ''
  try {
    const result = await settingsApi.saveAi({
      // 乐观锁：真实 API 缺 version 会 409（J21 前后端联调发现，Mock 不校验）。
      version: version.value,
      provider: form.provider,
      baseUrl: isExternal.value ? form.baseUrl : undefined,
      apiKey: form.apiKey ? form.apiKey : undefined,
      model: isExternal.value ? form.model : undefined,
      temperature: form.temperature,
      maxTokens: form.maxTokens,
      maxDailyRuns: form.maxDailyRuns
    })
    ElMessage.success(
      result.changed.length ? t('settings.common.savedChanged', { fields: result.changed.join(', ') }) : t('settings.common.noChanges')
    )
    form.apiKey = ''
    await retry()
  } catch (e: unknown) {
    actionError.value = toApiError(e).message
  } finally {
    saving.value = false
  }
}

async function test(): Promise<void> {
  if (dirty.value) {
    ElMessage.warning(t('settings.ai.testFirst'))
    return
  }
  testing.value = true
  try {
    const result = await settingsApi.testAi()
    if (result.status === 'CONNECTED' || result.status === 'CONFIGURED') {
      ElMessage.success(result.message)
    } else {
      ElMessage.error(result.message)
    }
    await retry()
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    testing.value = false
  }
}

onBeforeRouteLeave(async () => {
  if (!dirty.value) return true
  return confirm({ message: t('settings.common.unsavedLeave'), danger: true, confirmText: t('settings.common.discard') })
})
</script>

<style scoped src="./settings-shared.css"></style>

<style scoped>
.last-test {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin: 4px 0 0;
}
.list {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  color: var(--pcb-text-secondary);
}
.list li + li {
  margin-top: 6px;
}
</style>
