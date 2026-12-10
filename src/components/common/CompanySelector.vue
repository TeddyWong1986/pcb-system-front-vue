<template>
  <el-select
    class="company-selector"
    :model-value="modelValue ?? undefined"
    filterable
    remote
    clearable
    :remote-method="onQuery"
    :loading="state === 'loading'"
    :placeholder="placeholder ?? t('common.ui.companySearch')"
    :aria-label="label ?? t('common.ui.company')"
    :disabled="disabled"
    popper-class="pcb-selector-pop"
    @update:model-value="onChange"
  >
    <el-option v-for="c in options" :key="c.id" :value="c.id" :label="c.companyName">
      <span class="company-selector__name">{{ c.companyName }}</span>
      <span class="company-selector__sub">{{ c.domain }} · {{ c.countryCode }}</span>
    </el-option>
    <template #loading>
      <div class="company-selector__state">{{ t('common.ui.searching') }}</div>
    </template>
    <template #empty>
      <div v-if="state === 'error'" class="company-selector__state company-selector__state--error" role="alert">
        {{ t('common.ui.loadFailed', { message: errorMessage }) }}
      </div>
      <div v-else-if="state === 'done'" class="company-selector__state">{{ t('common.ui.noCompany') }}</div>
      <div v-else class="company-selector__state">{{ t('common.ui.companySearch') }}</div>
    </template>
  </el-select>
</template>

<script setup lang="ts">
/**
 * Company picker with remote search (prototype `UI.companySelector`): GET /companies?keyword=,
 * debounced 250 ms, stale responses ignored. v-model = company id; `select` emits the company row
 * (null when cleared). Archived companies are excluded by the API (T10).
 */
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import type { CompanyListItem } from '@/types'

const props = defineProps<{
  /** Company ids are snowflake longs returned as strings by the API (contract V4). */
  modelValue: number | string | null | undefined
  placeholder?: string
  label?: string
  disabled?: boolean
  /** Preselected company (shown before any search). */
  initial?: CompanyListItem | null
}>()
const emit = defineEmits<{
  'update:modelValue': [value: number | string | null]
  select: [company: CompanyListItem | null]
}>()

const DEBOUNCE_MS = 250
const MAX_RESULTS = 10

const { t } = useI18n()
const options = shallowRef<CompanyListItem[]>(props.initial ? [props.initial] : [])
const state = ref<'idle' | 'loading' | 'done' | 'error'>('idle')
const errorMessage = ref('')
let timer: ReturnType<typeof setTimeout> | null = null
let controller: AbortController | null = null

function cancel(): void {
  if (timer !== null) clearTimeout(timer)
  timer = null
  controller?.abort()
  controller = null
}

async function run(term: string): Promise<void> {
  const ctl = new AbortController()
  controller = ctl
  try {
    const page = await companiesApi.list({ keyword: term, size: MAX_RESULTS }, { signal: ctl.signal })
    if (ctl.signal.aborted) return
    options.value = page.records
    state.value = 'done'
  } catch (e: unknown) {
    if (ctl.signal.aborted) return
    errorMessage.value = toApiError(e).message
    options.value = []
    state.value = 'error'
  }
}

function onQuery(query: string): void {
  cancel()
  const term = query.trim()
  if (!term) {
    state.value = 'idle'
    return
  }
  state.value = 'loading'
  timer = setTimeout(() => void run(term), DEBOUNCE_MS)
}

function onChange(value: unknown): void {
  // Company ids are snowflake longs: the API returns them as strings so JavaScript cannot lose
  // precision. Keep whatever the option carried instead of coercing to number (that truncated the
  // id and left the picker empty).
  const id = typeof value === 'number' || typeof value === 'string' ? value : null
  emit('update:modelValue', id)
  emit('select', id === null ? null : (options.value.find((c) => String(c.id) === String(id)) ?? null))
}

onBeforeUnmount(cancel)

defineExpose({ search: onQuery, options, state })
</script>

<style scoped>
.company-selector {
  width: 100%;
}
.company-selector__name {
  display: block;
  line-height: 1.3;
}
.company-selector__sub {
  display: block;
  font-size: 12px;
  color: var(--pcb-text-secondary);
  line-height: 1.3;
}
.company-selector__state {
  padding: 10px 12px;
  font-size: 13px;
  color: var(--pcb-text-secondary);
}
.company-selector__state--error {
  color: var(--pcb-danger);
}
</style>

<style>
/* Popper is teleported to <body>: unscoped. Two-line options. */
.pcb-selector-pop .el-select-dropdown__item {
  height: auto;
  padding-top: 6px;
  padding-bottom: 6px;
}
</style>
