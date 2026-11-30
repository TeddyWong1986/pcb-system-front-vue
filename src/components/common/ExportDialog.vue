<template>
  <el-dialog
    :model-value="modelValue"
    :title="title ?? t('common.ui.exportTitle')"
    width="min(520px, calc(100vw - 32px))"
    append-to-body
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <el-alert type="info" :closable="false" show-icon :title="t('common.ui.exportInfo')" />
    <fieldset class="export__group">
      <legend class="export__legend">{{ t('common.ui.columns') }}</legend>
      <el-checkbox-group v-model="selected" class="export__columns">
        <el-checkbox v-for="c in columns" :key="c.key" :value="c.key">{{ c.label }}</el-checkbox>
      </el-checkbox-group>
      <p v-if="noColumn" class="export__error" role="alert">{{ t('common.ui.exportNoColumn') }}</p>
    </fieldset>
    <div class="export__group">
      <label class="export__legend" :for="formatId">{{ t('common.ui.format') }}</label>
      <el-select :id="formatId" model-value="csv" :aria-label="t('common.ui.format')">
        <el-option value="csv" :label="t('common.ui.formatCsv')" />
        <el-option value="xlsx" :label="t('common.ui.formatXlsx')" disabled />
      </el-select>
    </div>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="primary" :loading="busy" @click="run">
        <Download v-if="!busy" :size="14" aria-hidden="true" class="export__icon" />{{ t('common.ui.exportButton') }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts" generic="T extends object">
/**
 * Export dialog (prototype `UI.exportDialog`): column selection (all checked by default), CSV with
 * UTF-8 BOM + formula-injection guard (utils/export.ts). `getRows` returns the CURRENT FILTERED
 * result (the page fetches it with its filters). XLSX needs a backend export API (TBD-24).
 */
import { ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { Download } from 'lucide-vue-next'
import { downloadCsv, type CsvColumn } from '@/utils/export'
import { toApiError } from '@/api/errors'
import type { ExportColumn } from './types'

const props = withDefaults(
  defineProps<{
    modelValue: boolean
    columns: ExportColumn[]
    getRows: () => Promise<T[]>
    filename?: string
    title?: string
  }>(),
  { filename: 'export.csv', title: undefined }
)
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; exported: [count: number] }>()

const { t } = useI18n()
const formatId = useId()
const selected = ref<string[]>([])
const noColumn = ref(false)
const busy = ref(false)

function onOpen(): void {
  selected.value = props.columns.map((c) => c.key)
  noColumn.value = false
}
// Every opening starts with all columns checked (watch, not @open: it also covers an initially open dialog).
watch(
  () => props.modelValue,
  (open) => {
    if (open) onOpen()
  },
  { immediate: true }
)

async function run(): Promise<void> {
  if (!selected.value.length) {
    noColumn.value = true
    return
  }
  noColumn.value = false
  busy.value = true
  try {
    const rows = await props.getRows()
    const cols: CsvColumn<T>[] = props.columns
      .filter((c) => selected.value.includes(c.key))
      .map((c) => ({ key: c.key, label: c.label }))
    downloadCsv(props.filename, cols, rows)
    void ElMessage({ type: 'success', message: t('common.ui.exportDone', { count: rows.length }) })
    emit('exported', rows.length)
    emit('update:modelValue', false)
  } catch (e: unknown) {
    void ElMessage({ type: 'error', message: toApiError(e).message })
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.export__group {
  border: 0;
  margin: 12px 0 0;
  padding: 0;
  min-width: 0;
}
.export__legend {
  display: block;
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
  margin-bottom: 6px;
  padding: 0;
}
.export__columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px 12px;
}
.export__error {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--pcb-danger);
}
.export__icon {
  margin-right: 4px;
}
@media (max-width: 480px) {
  .export__columns {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
