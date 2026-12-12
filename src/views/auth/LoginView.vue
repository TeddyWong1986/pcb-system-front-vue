<template>
  <div class="login">
    <section class="login__hero">
      <div class="login__brand">
        <span class="login__mark"><Workflow :size="18" /></span>
        <b>{{ t('common.appName') }}</b>
      </div>
      <div>
        <h2 class="login__headline">{{ t('common.auth.heroTitle') }}</h2>
        <p class="login__lead">{{ t('common.auth.heroText') }}</p>
      </div>
      <div class="login__edition">{{ t('common.auth.edition') }}</div>
    </section>

    <section class="login__panel">
      <el-form
        ref="formRef"
        class="login__box"
        :model="form"
        :rules="rules"
        label-position="top"
        novalidate
        @submit.prevent="submit"
      >
        <h1 class="login__title">{{ t('menu.page.login') }}</h1>
        <p class="login__sub">{{ t('common.auth.subtitle') }}</p>

        <el-form-item :label="t('common.auth.email')" prop="email" required>
          <el-input
            v-model="form.email"
            type="email"
            name="email"
            autocomplete="username"
            size="large"
            :aria-label="t('common.auth.email')"
          />
        </el-form-item>
        <el-form-item :label="t('common.auth.password')" prop="password" required>
          <el-input
            v-model="form.password"
            type="password"
            name="password"
            autocomplete="current-password"
            size="large"
            show-password
            :aria-label="t('common.auth.password')"
          />
        </el-form-item>

        <el-alert v-if="errorMessage" :title="errorMessage" type="error" :closable="false" show-icon role="alert" class="login__error" />

        <el-button class="login__submit" type="primary" size="large" native-type="submit" :loading="submitting">
          {{ t('common.auth.signIn') }}
        </el-button>

        <el-alert type="warning" :closable="false" show-icon class="login__note">
          <template #title>{{ t('common.auth.demoNote') }}</template>
        </el-alert>
      </el-form>
    </section>
  </div>
</template>

<script setup lang="ts">
/**
 * Sign-in (prototype app.js `LoginPage`, flow F01). TBD-02: protocol not defined — in mock mode any
 * valid email + a password of 8+ characters opens a demo session (POST /auth/login, candidate).
 * The password is held only in this form while typing and cleared after the attempt.
 */
import { computed, nextTick, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import type { FormInstance, FormRules } from 'element-plus'
import { Workflow } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { safeRedirect } from '@/router/guards'
import { isApiError } from '@/api/errors'
import { apiErrorText } from '@/api/errorText'
import { isValidEmail } from '@/utils/validators'

const MIN_PASSWORD = 8

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const formRef = ref<FormInstance>()
const form = reactive({ email: '', password: '' })
const submitting = ref(false)
const errorMessage = ref('')

type Validator = (rule: unknown, value: unknown, callback: (error?: Error) => void) => void

const emailRule: Validator = (_rule, value, callback) => {
  if (typeof value !== 'string' || value.trim() === '') callback(new Error(t('common.validation.required')))
  else if (!isValidEmail(value)) callback(new Error(t('common.validation.invalidEmail')))
  else callback()
}

const passwordRule: Validator = (_rule, value, callback) => {
  if (typeof value !== 'string' || value === '') callback(new Error(t('common.validation.required')))
  else if (value.length < MIN_PASSWORD) callback(new Error(t('common.auth.passwordMin')))
  else callback()
}

// `required: true` sits inside the rule (not only as the `<el-form-item required>` attribute) on
// purpose: with the attribute alone Element Plus appends an extra trigger-less `{ required: true }`
// rule, which then fires on every trigger — including the `change` validation that el-input runs
// when `submit()` clears the password after a failed attempt — and paints its own untranslated
// "password is required" fallback under an input the user never touched.
const rules = computed<FormRules>(() => ({
  email: [{ required: true, validator: emailRule, trigger: 'blur' }],
  password: [{ required: true, validator: passwordRule, trigger: 'blur' }]
}))

async function submit(): Promise<void> {
  if (submitting.value) return
  errorMessage.value = ''
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    await auth.login({ email: form.email, password: form.password })
    form.password = ''
    await router.replace(safeRedirect(route.query.redirect))
  } catch (e: unknown) {
    form.password = ''
    // Clearing the field re-runs the validator and would leave a stale "password is required"
    // message under an input the user has not touched since submitting.
    await nextTick()
    formRef.value?.clearValidate('password')
    // J02: the server names the offending field in `details.fieldErrors[]`; surface it on the input
    // so the user sees where the problem is, and keep the banner for the overall reason.
    const blamed = isApiError(e) ? (e.fieldMessage('email') ?? e.fieldMessage('password')) : undefined
    errorMessage.value = blamed ?? apiErrorText(e)
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.login {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  min-height: 100%;
}
.login__hero {
  background: var(--pcb-navy);
  color: #fff;
  padding: 40px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 24px;
}
.login__brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.login__mark {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  background: var(--pcb-primary);
  display: grid;
  place-items: center;
}
.login__headline {
  font-size: 28px;
  margin: 0 0 12px;
  line-height: 1.25;
  max-width: 460px;
}
.login__lead {
  color: #bfdbfe;
  max-width: 420px;
  line-height: 1.6;
  margin: 0;
}
.login__edition {
  font-size: 12.5px;
  color: #93c5fd;
}
.login__panel {
  display: grid;
  place-items: center;
  padding: 24px;
}
.login__box {
  width: 100%;
  max-width: 380px;
}
.login__title {
  font-size: 22px;
  font-weight: 600;
  margin: 0;
}
.login__sub {
  color: var(--pcb-text-secondary);
  margin: 6px 0 20px;
}
.login__error {
  margin-bottom: 12px;
}
.login__submit {
  width: 100%;
}
.login__note {
  margin-top: 16px;
}

@media (max-width: 767px) {
  .login {
    grid-template-columns: minmax(0, 1fr);
  }
  .login__hero {
    display: none;
  }
}
</style>
