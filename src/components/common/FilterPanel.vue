<template>
  <form class="filter" novalidate :aria-label="label" @submit.prevent="submit">
    <div v-for="f in fields" :key="f.key" class="filter__field">
      <label :for="`${uid}-${f.key}`" class="filter__label">{{ f.label }}</label>
      <el-select
        v-if="f.type === 'select'"
        :id="`${uid}-${f.key}`"
        :model-value="local[f.key] ?? ''"
        :placeholder="t('common.ui.all')"
        :aria-label="f.label"
        clearable
        @update:model-value="(v: unknown) => set(f.key, v)"
      >
        <el-option :label="t('common.ui.all')" value="" />
        <el-option v-for="o in f.options ?? []" :key="o.value" :label="o.label" :value="o.value" />
      </el-select>
      <el-input
        v-else
        :id="`${uid}-${f.key}`"
        :model-value="local[f.key] ?? ''"
        :placeholder="f.placeholder"
        clearable
        @update:model-value="(v: unknown) => set(f.key, v)"
      />
    </div>
    <div class="filter__actions">
      <el-button native-type="button" @click="reset">
        <RotateCcw :size="14" aria-hidden="true" class="filter__btn-icon" />{{ t('common.ui.reset') }}
      </el-button>
      <el-button type="primary" native-type="submit">
        <Search :size="14" aria-hidden="true" class="filter__btn-icon" />{{ t('common.ui.search') }}
      </el-button>
    </div>
  </form>
</template>

<script setup lang="ts">
/**
 * Schema-driven filter form (prototype `UI.filterPanel`). Enter in a text field submits.
 * `search` receives only the non-empty values. Reset clears every field, then emits `reset` and
 * `search({})` (listen to `search` only unless the page needs to know about the reset).
 * Usually bound to useQuerySync state via v-model.
 */
import { reactive, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RotateCcw, Search } from 'lucide-vue-next'
import type { FilterField, FilterValues } from './types'

const props = withDefaults(
  defineProps<{
    fields: FilterField[]
    modelValue?: FilterValues
    label?: string
  }>(),
  { modelValue: () => ({}), label: undefined }
)
const emit = defineEmits<{
  'update:modelValue': [value: FilterValues]
  search: [value: FilterValues]
  reset: []
}>()

const { t } = useI18n()
const uid = useId() ?? 'filter'
const local = reactive<FilterValues>({})

function sync(values: FilterValues): void {
  for (const f of props.fields) local[f.key] = values[f.key] ?? ''
}
watch(() => props.modelValue, sync, { immediate: true, deep: true })

function set(key: string, value: unknown): void {
  local[key] = typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value)
}

function nonEmpty(): FilterValues {
  const out: FilterValues = {}
  for (const f of props.fields) {
    const v = (local[f.key] ?? '').trim()
    if (v !== '') out[f.key] = v
  }
  return out
}

function submit(): void {
  const values = nonEmpty()
  emit('update:modelValue', values)
  emit('search', values)
}

function reset(): void {
  for (const f of props.fields) local[f.key] = ''
  emit('update:modelValue', {})
  emit('reset')
  emit('search', {})
}
</script>

<style scoped>
.filter {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px 16px;
}
.filter__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.filter__label {
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
}
.filter__actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  align-items: flex-end;
  grid-column: -2 / -1;
}
.filter__btn-icon {
  margin-right: 4px;
}
@media (max-width: 1366px) {
  .filter {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 1100px) {
  .filter {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 760px) {
  .filter {
    grid-template-columns: minmax(0, 1fr);
  }
  .filter__actions {
    grid-column: auto;
  }
}
</style>
