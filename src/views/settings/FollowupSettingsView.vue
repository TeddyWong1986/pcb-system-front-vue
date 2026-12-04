<template>
  <section class="page">
    <SettingsNav />
    <PageHeader :title="t('settings.followup.title')" :subtitle="t('settings.followup.subtitle')">
      <template #actions>
        <RouterLink to="/followup/rules" class="btn">{{ t('settings.followup.rulesLink') }}</RouterLink>
      </template>
    </PageHeader>

    <LoadingState v-if="loading && !data" :rows="6" />
    <ErrorState v-else-if="error" :error="error" :retrying="loading" @retry="retry" />

    <div v-else class="grid">
      <div class="card">
        <div class="card-head">
          <h2 class="card-title">{{ t('settings.followup.title') }}</h2>
          <p v-if="dirty" class="dirty" role="status">{{ t('settings.common.unsaved') }}</p>
        </div>
        <div class="card-body">
          <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent="save">
            <div class="form__grid">
              <el-form-item :label="t('settings.followup.interval')" prop="defaultIntervalDays">
                <el-input-number v-model="form.defaultIntervalDays" :min="1" :max="90" controls-position="right" class="form__num" />
                <p class="form__hint">{{ t('settings.followup.intervalHelp') }}</p>
              </el-form-item>
              <el-form-item :label="t('settings.followup.dailyLimit')" prop="defaultDailyLimit">
                <el-input-number v-model="form.defaultDailyLimit" :min="1" :max="2000" controls-position="right" class="form__num" />
                <p class="form__hint">{{ t('settings.followup.dailyLimitHelp') }}</p>
              </el-form-item>
            </div>

            <h4 class="form__section">{{ t('settings.followup.workingHours') }}</h4>
            <div class="form__grid form__grid--3">
              <el-form-item :label="t('settings.followup.from')" prop="start">
                <el-input v-model="form.start" type="time" />
              </el-form-item>
              <el-form-item :label="t('settings.followup.to')" prop="end">
                <el-input v-model="form.end" type="time" />
              </el-form-item>
              <el-form-item :label="t('settings.followup.timezone')" prop="timezone">
                <el-select v-model="form.timezone" filterable>
                  <el-option v-for="tz in timezones" :key="tz" :value="tz" :label="tz" />
                </el-select>
              </el-form-item>
            </div>

            <el-form-item :label="t('settings.followup.workingDays')" prop="days">
              <div class="days">
                <el-checkbox
                  v-for="d in DAY_ORDER"
                  :key="d"
                  :model-value="form.days.includes(d)"
                  @update:model-value="(v: boolean | string | number) => toggleDay(d, !!v)"
                >{{ t(`settings.followup.days.${DAY_KEYS[d]}`) }}</el-checkbox>
              </div>
              <p class="form__hint">{{ t('settings.followup.hoursHint') }}</p>
            </el-form-item>

            <el-form-item>
              <el-checkbox v-model="form.autoCreateTasks">{{ t('settings.followup.autoCreate') }}</el-checkbox>
            </el-form-item>

            <div class="locked">
              <el-checkbox :model-value="true" disabled :title="approvalLocked">
                {{ t('settings.followup.approvalTemplates') }}
                <span class="locked__tag">{{ t('settings.common.locked') }}</span>
              </el-checkbox>
              <el-checkbox :model-value="true" disabled :title="approvalLocked">
                {{ t('settings.followup.approvalAi') }}
                <span class="locked__tag">{{ t('settings.common.locked') }}</span>
              </el-checkbox>
              <p class="form__hint">{{ approvalLocked }}</p>
            </div>

            <p v-if="actionError" class="form__error" role="alert">{{ actionError }}</p>
            <div class="form__footer">
              <el-button type="primary" :loading="saving" native-type="submit">{{ t('settings.common.save') }}</el-button>
            </div>
          </el-form>
        </div>
      </div>

      <aside class="side">
        <section class="card">
          <div class="card-head"><h2 class="card-title">{{ t('settings.followup.general') }}</h2></div>
          <div class="card-body">
            <el-form ref="generalRef" :model="general" :rules="generalRules" label-position="top" @submit.prevent="saveGeneral">
              <el-form-item :label="t('settings.followup.productName')" prop="productName">
                <el-input v-model="general.productName" maxlength="80" />
              </el-form-item>
              <p v-if="generalError" class="form__error" role="alert">{{ generalError }}</p>
              <div class="form__footer">
                <el-button type="primary" :loading="generalSaving" native-type="submit">{{ t('settings.common.save') }}</el-button>
              </div>
            </el-form>
          </div>
        </section>
        <section class="card">
          <div class="card-head"><h2 class="card-title">{{ t('settings.common.recentChanges') }}</h2></div>
          <div class="card-body"><AppTimeline :items="history" /></div>
        </section>
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * T18 Follow-up Settings (prototype pages-settings.js `followupSettings`).
 * Both human-approval switches are locked on (PRD §11 / EMAIL-FLOW §3): they render disabled and
 * the API answers 422 when a client tries to switch them off. The `version` is sent with every save
 * so a concurrent change answers 409 instead of silently overwriting it.
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import PageHeader from '@/components/common/PageHeader.vue'
import SettingsNav from '@/components/settings/SettingsNav.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import AppTimeline from '@/components/common/AppTimeline.vue'
import { useAsync } from '@/composables/useAsync'
import { useConfirm } from '@/composables/useConfirm'
import { settingsApi } from '@/api/modules/settings'
import { toApiError } from '@/api/errors'
import type { TimelineItem } from '@/components/common/types'

const { t } = useI18n()
const confirm = useConfirm()

/** Prototype order Mon..Sun (0 = Sunday). */
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]
const DAY_KEYS: Record<number, string> = { 0: 'sun', 1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri', 6: 'sat' }
const FALLBACK_ZONES = ['UTC', 'Europe/Berlin', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Asia/Shanghai']
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

const timezones = ((): string[] => {
  // `Intl.supportedValuesOf` is not in the TS lib target yet — read it defensively.
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
  const zones = typeof intl.supportedValuesOf === 'function' ? intl.supportedValuesOf('timeZone') : FALLBACK_ZONES
  return zones.length ? [...zones] : [...FALLBACK_ZONES]
})()

interface FollowupForm {
  defaultIntervalDays: number
  defaultDailyLimit: number
  start: string
  end: string
  timezone: string
  days: number[]
  autoCreateTasks: boolean
}

const formRef = ref<FormInstance>()
const form = reactive<FollowupForm>({
  defaultIntervalDays: 3,
  defaultDailyLimit: 50,
  start: '09:00',
  end: '17:00',
  timezone: 'UTC',
  days: [1, 2, 3, 4, 5],
  autoCreateTasks: true
})
const saving = ref(false)
const actionError = ref('')
const saved = ref('')

const { data, error, loading, retry } = useAsync(() => settingsApi.get(), { immediate: true })
const version = computed(() => data.value?.version ?? 1)
const approvalLocked = computed(() => data.value?.followup.approvalLocked ?? '')

function snapshot(): string {
  return JSON.stringify(form)
}
const dirty = computed(() => saved.value !== '' && snapshot() !== saved.value)

watch(
  data,
  (value) => {
    if (!value) return
    const f = value.followup
    Object.assign(form, {
      defaultIntervalDays: f.defaultIntervalDays,
      defaultDailyLimit: f.defaultDailyLimit,
      start: f.workingHours.start,
      end: f.workingHours.end,
      timezone: f.workingHours.timezone,
      days: [...f.workingHours.days],
      autoCreateTasks: f.autoCreateTasks
    })
    if (!timezones.includes(form.timezone)) timezones.unshift(form.timezone)
    saved.value = snapshot()
    formRef.value?.clearValidate()
  },
  { immediate: true }
)

function toggleDay(day: number, checked: boolean): void {
  form.days = checked ? [...new Set([...form.days, day])].sort((a, b) => a - b) : form.days.filter((d) => d !== day)
}

const rules = computed<FormRules<FollowupForm>>(() => ({
  defaultIntervalDays: [
    {
      validator: (_r: unknown, v: number, cb: (e?: Error) => void) =>
        cb(Number.isInteger(v) && v >= 1 && v <= 90 ? undefined : new Error(t('common.validation.required')))
    }
  ],
  defaultDailyLimit: [
    {
      validator: (_r: unknown, v: number, cb: (e?: Error) => void) =>
        cb(Number.isInteger(v) && v >= 1 && v <= 2000 ? undefined : new Error(t('common.validation.required')))
    }
  ],
  start: [
    {
      validator: (_r: unknown, v: string, cb: (e?: Error) => void) =>
        cb(TIME_RE.test(v) ? undefined : new Error(t('settings.followup.hoursFormat')))
    }
  ],
  end: [
    {
      validator: (_r: unknown, v: string, cb: (e?: Error) => void) => {
        if (!TIME_RE.test(v)) return cb(new Error(t('settings.followup.hoursFormat')))
        cb(v > form.start ? undefined : new Error(t('settings.followup.hoursOrder')))
      }
    }
  ],
  days: [
    {
      validator: (_r: unknown, v: number[], cb: (e?: Error) => void) =>
        cb(v.length ? undefined : new Error(t('settings.followup.daysRequired')))
    }
  ]
}))

async function save(): Promise<void> {
  const ok = await formRef.value?.validate().catch(() => false)
  if (!ok) return
  saving.value = true
  actionError.value = ''
  try {
    const result = await settingsApi.saveFollowup({
      version: version.value,
      defaultIntervalDays: form.defaultIntervalDays,
      defaultDailyLimit: form.defaultDailyLimit,
      workingHours: { start: form.start, end: form.end, days: form.days, timezone: form.timezone },
      autoCreateTasks: form.autoCreateTasks
    })
    ElMessage.success(
      result.changed.length ? t('settings.common.savedChanged', { fields: result.changed.join(', ') }) : t('settings.common.noChanges')
    )
    await retry()
  } catch (e: unknown) {
    const err = toApiError(e)
    actionError.value = err.message
    // 409: another session saved first — reload so the user sees the current values.
    if (err.status === 409) await retry()
  } finally {
    saving.value = false
  }
}

const generalRef = ref<FormInstance>()
const general = reactive({ productName: '' })
const generalSaving = ref(false)
const generalError = ref('')

watch(
  data,
  (value) => {
    if (value) general.productName = value.general.productName
  },
  { immediate: true }
)

const generalRules = computed<FormRules<typeof general>>(() => ({
  productName: [
    {
      validator: (_r: unknown, v: string, cb: (e?: Error) => void) =>
        cb(v.trim() ? undefined : new Error(t('settings.followup.productNameRequired')))
    }
  ]
}))

async function saveGeneral(): Promise<void> {
  const ok = await generalRef.value?.validate().catch(() => false)
  if (!ok) return
  generalSaving.value = true
  generalError.value = ''
  try {
    await settingsApi.saveGeneral({ productName: general.productName.trim() })
    ElMessage.success(t('settings.followup.productSaved'))
    await retry()
  } catch (e: unknown) {
    generalError.value = toApiError(e).message
  } finally {
    generalSaving.value = false
  }
}

const history = computed<TimelineItem[]>(() =>
  (data.value?.history ?? [])
    .filter((h) => h.area !== 'AI')
    .map((h) => ({
      text: `${h.area}: ${h.detail}`,
      at: h.at,
      meta: t('settings.common.versionTag', { version: h.version })
    }))
)

onBeforeRouteLeave(async () => {
  if (!dirty.value) return true
  return confirm({ message: t('settings.common.unsavedLeave'), danger: true, confirmText: t('settings.common.discard') })
})
</script>

<style scoped src="./settings-shared.css"></style>

<style scoped>
.days {
  display: flex;
  gap: 4px 16px;
  flex-wrap: wrap;
}
.locked {
  border: 1px dashed var(--pcb-border);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  margin-bottom: 8px;
}
.locked__tag {
  margin-left: 6px;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 10px;
  background: #f3f4f6;
  color: var(--pcb-text-secondary);
}
</style>
