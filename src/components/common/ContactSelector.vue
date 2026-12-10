<template>
  <el-select
    class="contact-selector"
    :model-value="modelValue ?? undefined"
    :disabled="companyId === null || companyId === undefined || disabled"
    :loading="state === 'loading'"
    :placeholder="companyId === null || companyId === undefined ? t('common.ui.selectCompanyFirst') : t('common.ui.selectContact')"
    :aria-label="label ?? t('common.ui.contact')"
    clearable
    popper-class="pcb-selector-pop"
    @update:model-value="onChange"
  >
    <el-option
      v-for="c in options"
      :key="c.id"
      :value="c.id"
      :label="c.email ? `${c.name} <${c.email}>` : c.name"
      :disabled="!!c.disabledReason"
    >
      <span class="contact-selector__name">{{ c.name }}</span>
      <span class="contact-selector__sub">
        {{ c.email ?? t('common.ui.noEmail') }}<template v-if="c.disabledReason"> · {{ c.disabledReason }}</template>
      </span>
    </el-option>
    <template #empty>
      <div v-if="state === 'error'" class="contact-selector__state contact-selector__state--error" role="alert">
        {{ t('common.ui.loadFailed', { message: errorMessage }) }}
        <el-button text size="small" @click="load">{{ t('common.ui.retry') }}</el-button>
      </div>
      <div v-else-if="state === 'loading'" class="contact-selector__state">{{ t('common.ui.loading') }}</div>
      <div v-else class="contact-selector__state">{{ t('common.ui.noContacts') }}</div>
    </template>
  </el-select>
</template>

<script setup lang="ts">
/**
 * Contact picker bound to a company (prototype `UI.contactSelector`): disabled until a company is
 * chosen, then loads GET /companies/{id}/contacts. Contacts without an email show "No email" (never
 * guessed); `disabledReason` greys an option out and shows why (T12 uses it for non-contactable
 * people). Changing the company clears the selection. `loader` overrides the API (gallery / tests).
 */
import { ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import type { ContactOption } from './types'

const props = defineProps<{
  companyId: number | string | null | undefined
  modelValue: string | number | null | undefined
  label?: string
  disabled?: boolean
  loader?: (companyId: number | string) => Promise<ContactOption[]>
}>()
const emit = defineEmits<{
  'update:modelValue': [value: string | number | null]
  select: [contact: ContactOption | null]
}>()

const { t } = useI18n()
const options = shallowRef<ContactOption[]>([])
const state = ref<'idle' | 'loading' | 'done' | 'error'>('idle')
const errorMessage = ref('')
let seq = 0

async function defaultLoader(companyId: number | string): Promise<ContactOption[]> {
  const page = await companiesApi.listContacts(companyId)
  return page.records.map((c) => ({ id: c.id, name: c.fullName, email: c.email }))
}

async function load(): Promise<void> {
  const id = props.companyId
  const mine = ++seq
  options.value = []
  if (id === null || id === undefined) {
    state.value = 'idle'
    return
  }
  state.value = 'loading'
  try {
    const list = await (props.loader ?? defaultLoader)(id)
    if (mine !== seq) return
    options.value = list
    state.value = 'done'
  } catch (e: unknown) {
    if (mine !== seq) return
    errorMessage.value = toApiError(e).message
    state.value = 'error'
  }
}

watch(
  () => props.companyId,
  (id, old) => {
    if (old !== undefined && id !== old && props.modelValue !== null && props.modelValue !== undefined) {
      emit('update:modelValue', null)
      emit('select', null)
    }
    void load()
  },
  { immediate: true }
)

function onChange(value: unknown): void {
  const id = typeof value === 'number' || typeof value === 'string' ? value : null
  emit('update:modelValue', id)
  emit('select', id === null ? null : (options.value.find((c) => c.id === id) ?? null))
}

defineExpose({ reload: load, options, state })
</script>

<style scoped>
.contact-selector {
  width: 100%;
}
.contact-selector__name {
  display: block;
  line-height: 1.3;
}
.contact-selector__sub {
  display: block;
  font-size: 12px;
  color: var(--pcb-text-secondary);
  line-height: 1.3;
}
.contact-selector__state {
  padding: 10px 12px;
  font-size: 13px;
  color: var(--pcb-text-secondary);
}
.contact-selector__state--error {
  color: var(--pcb-danger);
}
</style>
