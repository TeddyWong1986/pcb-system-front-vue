<template>
  <section class="page">
    <SettingsNav />
    <PageHeader :title="t('settings.apiKeys.title')" :subtitle="t('settings.apiKeys.subtitle')">
      <template #actions>
        <RouterLink to="/lead-generation/sources" class="btn">{{ t('settings.apiKeys.dataSources') }}</RouterLink>
      </template>
    </PageHeader>

    <div class="alert-warning" role="alert">
      <Lock :size="16" aria-hidden="true" />
      <span>{{ t('settings.apiKeys.warning') }}</span>
    </div>

    <LoadingState v-if="loading && !data" :rows="6" />
    <ErrorState v-else-if="error" :error="error" :retrying="loading" @retry="retry" />
    <EmptyState v-else-if="!sources.length" :title="t('common.ui.noData')" />

    <template v-else>
      <section v-for="group in groups" :key="group.key" class="card">
        <div class="card-head"><h2 class="card-title">{{ t(`settings.apiKeys.groups.${group.key}`) }}</h2></div>
        <div class="card-body">
          <div v-for="s in group.sources" :key="s.id" class="row">
            <div class="row__head">
              <span class="row__name">{{ s.name }}</span>
              <StatusTag :value="s.capability" :options="SOURCE_CAPABILITY_OPTIONS" />
            </div>
            <dl class="kv">
              <dt>{{ t('settings.apiKeys.provider') }}</dt>
              <dd>{{ s.provider || DASH }}</dd>
              <dt>{{ t('settings.apiKeys.license') }}</dt>
              <dd>{{ s.license || DASH }}</dd>
              <dt>{{ t('settings.apiKeys.apiKey') }}</dt>
              <dd>
                <span v-if="s.credentialHint" class="mono">{{ s.credentialHint }}</span>
                <span v-else class="muted">{{ t('settings.common.notSet') }}</span>
              </dd>
              <dt>{{ t('settings.apiKeys.rateLimit') }}</dt>
              <dd>{{ s.rateLimit ? t('settings.apiKeys.perMin', { n: s.rateLimit }) : DASH }}</dd>
              <dt>{{ t('settings.apiKeys.lastTest') }}</dt>
              <dd>
                <template v-if="s.lastTestAt">
                  {{ fmtDateTime(s.lastTestAt) }} · {{ s.lastTestResult ?? DASH }}
                  <span v-if="s.lastTestMessage" class="muted"> — {{ s.lastTestMessage }}</span>
                </template>
                <span v-else class="muted">{{ t('settings.common.never') }}</span>
              </dd>
              <template v-if="s.reason">
                <dt>{{ t('settings.apiKeys.reason') }}</dt>
                <dd>{{ s.reason }}</dd>
              </template>
            </dl>
            <div class="row__acts">
              <el-button
                size="small"
                :loading="testing === s.id"
                :disabled="s.capability === 'NOT_CONFIGURED'"
                :title="s.capability === 'NOT_CONFIGURED' ? t('settings.apiKeys.configureFirst') : undefined"
                @click="test(s)"
              >{{ t('settings.apiKeys.test') }}</el-button>
              <el-button size="small" type="primary" @click="openEdit(s)">
                {{ s.credentialHint ? t('settings.apiKeys.replaceKey') : t('settings.apiKeys.configure') }}
              </el-button>
            </div>
          </div>
        </div>
      </section>
    </template>

    <el-dialog
      :model-value="edit.open"
      :title="t('settings.apiKeys.editTitle', { name: edit.source?.name ?? '' })"
      width="min(560px, calc(100vw - 24px))"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="(v: boolean) => !v && (edit.open = false)"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent="save">
        <el-form-item :label="t('settings.apiKeys.vendor')" prop="provider">
          <el-input v-model="form.provider" maxlength="120" />
        </el-form-item>
        <el-form-item :label="t('settings.apiKeys.licenseBasis')" prop="license">
          <el-input v-model="form.license" maxlength="200" :placeholder="t('settings.apiKeys.licensePh')" />
          <p class="form__hint">{{ t('settings.apiKeys.licenseHelp') }}</p>
        </el-form-item>
        <el-form-item :label="t('settings.apiKeys.credential')" prop="credential">
          <el-input
            v-model="form.credential"
            type="password"
            show-password
            autocomplete="new-password"
            :placeholder="edit.source?.credentialHint ? t('settings.apiKeys.credentialKeep', { hint: edit.source.credentialHint }) : t('settings.apiKeys.credentialNew')"
          />
          <p class="form__hint">{{ t('settings.apiKeys.credentialHelp') }}</p>
        </el-form-item>
        <div class="form__grid">
          <el-form-item :label="t('settings.apiKeys.rateLimitLabel')" prop="rateLimit">
            <el-input-number v-model="form.rateLimit" :min="1" :max="600" controls-position="right" class="form__num" />
          </el-form-item>
          <el-form-item :label="t('settings.apiKeys.scope')" prop="scope">
            <el-input v-model="form.scope" maxlength="500" />
          </el-form-item>
        </div>
        <p class="form__note">{{ t('settings.apiKeys.note') }}</p>
        <p v-if="edit.error" class="form__error" role="alert">{{ edit.error }}</p>
      </el-form>
      <template #footer>
        <el-button @click="edit.open = false">{{ t('common.ui.cancel') }}</el-button>
        <el-button type="primary" :loading="edit.saving" @click="save">{{ t('settings.common.save') }}</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
/**
 * T18 API Keys (prototype pages-settings.js `apiKeys`).
 * Four provider groups over the T08 data sources: keys stay masked and write-only, a licence basis
 * is mandatory, and only a successful test moves a source from CONFIGURED to CONNECTED.
 */
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { Lock } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import SettingsNav from '@/components/settings/SettingsNav.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { useAsync } from '@/composables/useAsync'
import { leadgenApi } from '@/api/modules/leadgen'
import { toApiError } from '@/api/errors'
import { SOURCE_CAPABILITY_OPTIONS } from '@/utils/constants'
import { DASH, fmtDateTime } from '@/utils/format'
import type { DataSourceView } from '@/types'

const { t } = useI18n()

const GROUPS: { key: string; ids: string[] }[] = [
  { key: 'google', ids: ['GOOGLE'] },
  { key: 'customs', ids: ['CUSTOMS'] },
  { key: 'linkedin', ids: ['LINKEDIN'] },
  { key: 'other', ids: ['B2B', 'EXHIBITION', 'WEBSITE'] }
]

const { data, error, loading, retry } = useAsync(() => leadgenApi.listSources(), { immediate: true })
const sources = computed<DataSourceView[]>(() => data.value ?? [])

const groups = computed(() =>
  GROUPS.map((g) => ({ key: g.key, sources: sources.value.filter((s) => g.ids.includes(s.id)) })).filter(
    (g) => g.sources.length > 0
  )
)

const testing = ref<string | null>(null)

async function test(source: DataSourceView): Promise<void> {
  testing.value = source.id
  try {
    const result = await leadgenApi.testSource(source.id)
    const text = t('settings.apiKeys.testResult', {
      name: source.name,
      status: result.capability || result.lastTestResult || '',
      message: result.lastTestMessage ? ` — ${result.lastTestMessage}` : ''
    })
    if (result.capability === 'CONNECTED' || result.capability === 'VERIFIED') ElMessage.success(text)
    else ElMessage.warning(text)
    await retry()
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    testing.value = null
  }
}

const formRef = ref<FormInstance>()
const form = reactive({ provider: '', license: '', credential: '', rateLimit: 60, scope: '' })
const edit = reactive({ open: false, saving: false, error: '', source: null as DataSourceView | null })

function openEdit(source: DataSourceView): void {
  edit.source = source
  edit.error = ''
  Object.assign(form, {
    provider: source.provider,
    license: source.license,
    credential: '',
    rateLimit: source.rateLimit ?? 60,
    scope: source.scope ?? ''
  })
  edit.open = true
  formRef.value?.clearValidate()
}

const rules = computed<FormRules<typeof form>>(() => ({
  provider: [
    { validator: (_r: unknown, v: string, cb: (e?: Error) => void) => cb(v.trim() ? undefined : new Error(t('common.validation.required'))) }
  ],
  license: [
    { validator: (_r: unknown, v: string, cb: (e?: Error) => void) => cb(v.trim() ? undefined : new Error(t('common.validation.required'))) }
  ],
  credential: [
    {
      validator: (_r: unknown, v: string, cb: (e?: Error) => void) => {
        if (edit.source?.credentialHint || !v) return cb()
        cb(new Error(t('common.validation.required')))
      }
    }
  ]
}))

async function save(): Promise<void> {
  if (!edit.source) return
  const ok = await formRef.value?.validate().catch(() => false)
  if (!ok) return
  edit.saving = true
  edit.error = ''
  try {
    const result = await leadgenApi.saveSourceConfig(edit.source.id, {
      provider: form.provider.trim(),
      license: form.license,
      ...(form.credential ? { credential: form.credential } : {}),
      rateLimit: form.rateLimit,
      scope: form.scope
    })
    ElMessage.warning(t('settings.apiKeys.saved', { name: result.name }))
    edit.open = false
    await retry()
  } catch (e: unknown) {
    edit.error = toApiError(e).message
  } finally {
    edit.saving = false
  }
}
</script>

<style scoped src="./settings-shared.css"></style>

<style scoped>
.alert-warning {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 12px 16px;
  background: #fef3c7;
  border: 1px solid #fcd34d;
  border-radius: var(--pcb-radius);
  color: #92400e;
  font-size: 13px;
}
.card-body {
  padding-top: 8px;
  padding-bottom: 12px;
}
.row {
  padding: 12px 0;
  border-bottom: 1px solid #f3f4f6;
  min-width: 0;
}
.row:last-child {
  border-bottom: 0;
}
.row__head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.row__name {
  font-weight: 600;
  font-size: 14px;
}
.kv {
  display: grid;
  grid-template-columns: minmax(120px, 160px) minmax(0, 1fr);
  gap: 4px 12px;
  margin: 0;
  font-size: 13px;
}
.kv dt {
  color: var(--pcb-text-secondary);
}
.kv dd {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
}
.row__acts {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 10px;
}
@media (max-width: 640px) {
  .kv {
    grid-template-columns: minmax(0, 1fr);
  }
  .kv dt {
    margin-top: 6px;
  }
}
</style>
