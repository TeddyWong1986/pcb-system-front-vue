<template>
  <el-dialog
    :model-value="modelValue"
    :title="title ?? t('common.ui.importTitle')"
    width="min(760px, calc(100vw - 32px))"
    append-to-body
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <el-alert type="warning" :closable="false" show-icon :title="t('common.ui.importWarning', { mb: limitMb, rows: maxRows })" />

    <div class="imp__grid">
      <div class="imp__field">
        <label :for="`${uid}-src`">{{ t('common.ui.importSource') }} <span class="imp__req" aria-hidden="true">*</span></label>
        <el-input
          :id="`${uid}-src`"
          v-model="source"
          maxlength="120"
          :placeholder="t('common.ui.importSourcePlaceholder')"
          :aria-invalid="!!errors.source"
          aria-required="true"
          @input="invalidate"
        />
        <span v-if="errors.source" class="imp__err" role="alert">{{ errors.source }}</span>
      </div>
      <div class="imp__field">
        <label :for="`${uid}-lic`">{{ t('common.ui.importLicense') }} <span class="imp__req" aria-hidden="true">*</span></label>
        <el-select
          :id="`${uid}-lic`"
          v-model="license"
          :placeholder="t('common.ui.importLicenseSelect')"
          :aria-label="t('common.ui.importLicense')"
          @change="invalidate"
        >
          <el-option v-for="l in LICENSES" :key="l.value" :value="l.value" :label="t(l.labelKey)" />
        </el-select>
        <span v-if="errors.license" class="imp__err" role="alert">{{ errors.license }}</span>
      </div>
    </div>

    <div class="imp__field imp__file">
      <label :for="`${uid}-file`">
        {{ t('common.ui.importFile', { accept }) }} <span class="imp__req" aria-hidden="true">*</span>
        <span class="imp__muted">— {{ t('common.ui.importFileHint') }}</span>
      </label>
      <input :id="`${uid}-file`" ref="fileEl" type="file" :accept="accept" aria-required="true" @change="onFile" />
      <span v-if="errors.file" class="imp__err" role="alert">{{ errors.file }}</span>
    </div>
    <div class="imp__cols">
      <span>{{ t('common.ui.importRequiredColumns', { columns: requiredColumns.join(', ') }) }}</span>
      <el-button v-if="templateColumns?.length" text size="small" @click="downloadTemplate">
        <Download :size="14" aria-hidden="true" class="imp__icon" />{{ t('common.ui.importTemplate') }}
      </el-button>
    </div>

    <div class="imp__result" aria-live="polite">
      <el-alert v-if="rejected" type="error" :closable="false" show-icon :title="t('common.ui.importRejected')" :description="rejected" />
      <template v-else-if="checked">
        <el-alert v-if="!onPreview" type="success" :closable="false" show-icon :title="t('common.ui.importPrecheckOk')" :description="statsText" />
        <LoadingState v-else-if="previewing" :rows="3" />
        <template v-else-if="preview">
          <el-alert v-if="preview.message" :type="preview.canImport ? 'success' : 'warning'" :closable="false" show-icon :title="preview.message" />
          <slot name="preview" :preview="preview" :context="checked" />
        </template>
      </template>
    </div>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button v-if="!checked || (props.onPreview != null && !preview)" type="primary" :loading="busy" @click="precheck">
        {{ t('common.ui.importPrecheck') }}
      </el-button>
      <el-button v-else type="primary" :loading="busy" :disabled="!!onPreview && !preview?.canImport" @click="confirmImport">
        {{ t('common.ui.importConfirm') }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Import dialog (prototype `UI.importDialog`): source + licence basis (required, DATA-SOURCE §10) →
 * file → client pre-check (size, UTF-8, delimiter, column aliases, required columns, row limit) →
 * optional server preview (`onPreview`) → confirm (`onConfirm`, true closes). Nothing is imported
 * before the confirm. TBD-24: template, size and row limits are provisional.
 */
import { computed, reactive, ref, shallowRef, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { Download } from 'lucide-vue-next'
import { downloadCsv } from '@/utils/export'
import { precheckCsv } from '@/utils/csv'
import { toApiError } from '@/api/errors'
import LoadingState from './LoadingState.vue'
import type { ImportContext, ImportPreview } from './types'

/** Licence bases (prototype values kept verbatim for mock / API parity; labels translated). */
const LICENSES = [
  { value: 'Vendor licence', labelKey: 'common.ui.license.vendor' },
  { value: 'Exhibitor directory terms permit reuse', labelKey: 'common.ui.license.exhibitor' },
  { value: 'Public page permitted by terms', labelKey: 'common.ui.license.publicPage' },
  { value: 'Own records', labelKey: 'common.ui.license.own' }
] as const

const props = withDefaults(
  defineProps<{
    modelValue: boolean
    title?: string
    accept?: string
    requiredColumns?: string[]
    headerAliases?: Record<string, string>
    templateColumns?: string[]
    templateRows?: Record<string, string>[]
    templateName?: string
    maxBytes?: number
    maxRows?: number
    onPreview?: (ctx: ImportContext) => Promise<ImportPreview>
    onConfirm?: (ctx: ImportContext) => Promise<boolean>
  }>(),
  {
    title: undefined,
    accept: '.csv',
    requiredColumns: () => ['company_name', 'website', 'country_code'],
    headerAliases: () => ({}),
    templateColumns: undefined,
    templateRows: () => [],
    templateName: 'import-template.csv',
    maxBytes: 5 * 1024 * 1024,
    maxRows: 1000,
    onPreview: undefined,
    onConfirm: undefined
  }
)
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; imported: [ctx: ImportContext] }>()

const { t } = useI18n()
const uid = useId()
const fileEl = ref<HTMLInputElement | null>(null)
const source = ref('')
const license = ref('')
const file = shallowRef<File | null>(null)
const errors = reactive<{ source: string; license: string; file: string }>({ source: '', license: '', file: '' })
const rejected = ref('')
const checked = shallowRef<ImportContext | null>(null)
const formulaRows = ref(0)
const preview = shallowRef<ImportPreview | null>(null)
const previewing = ref(false)
const busy = ref(false)

const limitMb = computed(() => Math.round(props.maxBytes / 1048576))
const statsText = computed(() => {
  const c = checked.value
  if (!c) return ''
  const base = t('common.ui.importStats', { rows: c.rows.length, columns: c.headers.length, delimiter: c.delimiter })
  return formulaRows.value ? `${base} · ${t('common.ui.importFormulaRows', { count: formulaRows.value })}` : base
})

function newKey(): string {
  return `imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function invalidate(): void {
  checked.value = null
  preview.value = null
  rejected.value = ''
}

function resetAll(): void {
  source.value = ''
  license.value = ''
  file.value = null
  if (fileEl.value) fileEl.value.value = ''
  errors.source = errors.license = errors.file = ''
  invalidate()
}

// Every opening starts from an empty form.
watch(
  () => props.modelValue,
  (open) => {
    if (open) resetAll()
  }
)

function onFile(e: Event): void {
  const input = e.target instanceof HTMLInputElement ? e.target : null
  file.value = input?.files?.[0] ?? null
  invalidate()
}

function validate(): boolean {
  errors.source = source.value.trim() ? '' : t('common.ui.importSourceRequired')
  errors.license = license.value ? '' : t('common.ui.importLicenseRequired')
  errors.file = file.value ? '' : t('common.ui.importFileRequired')
  return !errors.source && !errors.license && !errors.file
}

async function precheck(): Promise<void> {
  if (!validate() || !file.value) return
  invalidate()
  const f = file.value
  if (f.size > props.maxBytes) {
    rejected.value = t('common.ui.importTooLarge', { size: (f.size / 1048576).toFixed(1), limit: limitMb.value })
    return
  }
  busy.value = true
  const text = await f.text().catch(() => null)
  busy.value = false
  if (text === null) {
    rejected.value = t('common.ui.importUnreadable')
    return
  }
  const res = precheckCsv(text, { requiredColumns: props.requiredColumns, headerAliases: props.headerAliases, maxRows: props.maxRows })
  if (res.code === 'notUtf8') rejected.value = t('common.ui.importNotUtf8')
  else if (res.code === 'missingColumns')
    rejected.value = t('common.ui.importMissingColumns', { missing: res.missing.join(', '), found: res.found.join(', ') || t('common.ui.none') })
  else if (res.code === 'noRows') rejected.value = t('common.ui.importNoRows')
  else if (res.code === 'tooManyRows') rejected.value = t('common.ui.importTooManyRows', { rows: res.rows, limit: res.limit })
  if (res.code !== 'ok') return

  formulaRows.value = res.formulaRows
  const ctx: ImportContext = {
    fileName: f.name,
    headers: res.parsed.headers,
    rows: res.parsed.rows,
    delimiter: res.delimiterLabel,
    source: source.value.trim(),
    license: license.value,
    key: newKey()
  }
  checked.value = ctx
  if (!props.onPreview) return
  previewing.value = true
  busy.value = true
  try {
    preview.value = await props.onPreview(ctx)
  } catch (e: unknown) {
    const err = toApiError(e)
    checked.value = null
    rejected.value = err.code > 0 ? `[${err.code}] ${err.message}` : err.message
  } finally {
    previewing.value = false
    busy.value = false
  }
}

async function confirmImport(): Promise<void> {
  const ctx = checked.value
  if (!ctx) return
  if (!props.onConfirm) {
    void ElMessage({ type: 'info', message: t('common.ui.importNotConnected') })
    emit('update:modelValue', false)
    return
  }
  busy.value = true
  try {
    if (await props.onConfirm(ctx)) {
      emit('imported', ctx)
      emit('update:modelValue', false)
    }
  } catch (e: unknown) {
    const err = toApiError(e)
    void ElMessage({ type: 'error', message: err.code > 0 ? `[${err.code}] ${err.message}` : err.message })
  } finally {
    busy.value = false
  }
}

function downloadTemplate(): void {
  const cols = (props.templateColumns ?? []).map((k) => ({ key: k, label: k }))
  downloadCsv(props.templateName, cols, props.templateRows)
  void ElMessage({ type: 'success', message: t('common.ui.importTemplateDone') })
}

defineExpose({ precheck, confirmImport })
</script>

<style scoped>
.imp__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 12px;
}
.imp__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.imp__field label {
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
}
.imp__file {
  margin-top: 12px;
}
.imp__req {
  color: var(--pcb-danger);
}
.imp__muted {
  color: var(--pcb-text-secondary);
}
.imp__err {
  font-size: 12px;
  color: var(--pcb-danger);
}
.imp__cols {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
}
.imp__result {
  margin-top: 12px;
}
.imp__icon {
  margin-right: 4px;
}
@media (max-width: 640px) {
  .imp__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
