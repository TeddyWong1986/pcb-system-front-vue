<template>
  <el-dialog
    :model-value="modelValue"
    :title="phase === 'summary' ? summaryTitle : t('leadgen.importDialog.runningTitle')"
    width="min(560px, calc(100vw - 32px))"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="onVisible"
  >
    <!-- Phase 1: per-record import progress (concurrency 4, prototype runImports). -->
    <template v-if="phase === 'running'">
      <div class="progress" role="progressbar" :aria-valuenow="done" aria-valuemin="0" :aria-valuemax="total" :aria-label="t('leadgen.importDialog.runningTitle')">
        <i :style="{ width: `${total ? (done / total) * 100 : 0}%` }" />
      </div>
      <p class="muted small prog-note">{{ done }} / {{ total }}</p>
    </template>

    <!-- Phase 2: outcome summary — nothing is merged automatically. -->
    <template v-else>
      <table class="summary">
        <tbody>
          <tr v-for="row in summaryRows" :key="row.label">
            <td>{{ row.label }}</td>
            <td class="summary__num"><StatusTag :value="null" :label="String(row.value)" :tone="row.tone" /></td>
          </tr>
        </tbody>
      </table>
      <el-alert v-if="outcome.failed.length" type="error" show-icon :closable="false" class="failed-alert">
        <div class="small">
          <div v-for="f in outcome.failed" :key="f">{{ f }}</div>
        </div>
      </el-alert>
      <p v-if="outcome.SENT_TO_REVIEW" class="muted small review-note">
        {{ t('leadgen.importDialog.reviewNote') }}
        <RouterLink to="/data-center/duplicates">{{ t('menu.page.duplicateReview') }}</RouterLink>
      </p>
    </template>

    <template #footer>
      <template v-if="phase === 'summary'">
        <el-button @click="onVisible(false)">{{ t('common.ui.close') }}</el-button>
        <el-button v-if="outcome.importId" @click="goImports">{{ t('leadgen.importDialog.importHistory') }}</el-button>
        <el-button type="primary" @click="goCompanies">{{ t('leadgen.importDialog.openCompanies') }}</el-button>
      </template>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Bulk "Import to CRM" (prototype `runImports` + `importSummary`):
 * one auditable `POST /imports` batch, then per-record idempotent `POST /raw-data/{id}/import`
 * (4 concurrent workers, like the prototype). Outcomes: new company created, exact domain match
 * linked as an additional source, suspected duplicates sent to Duplicate Review (never merged),
 * already-processed rows skipped.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import StatusTag from '@/components/common/StatusTag.vue'
import { leadgenApi } from '@/api/modules/leadgen'
import { errMsg } from './helpers'
import type { TagTone } from '@/utils/constants'
import type { SearchResultRecord } from '@/types'

interface Outcome {
  CREATED: number
  LINKED_EXISTING: number
  SENT_TO_REVIEW: number
  ALREADY_IMPORTED: number
  ALREADY_IN_REVIEW: number
  failed: string[]
  importId: string | null
}

const props = defineProps<{
  modelValue: boolean
  rows: SearchResultRecord[]
  /** Batch label, e.g. "Global Search S-0001 · 5 selected rows". */
  label: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; done: [] }>()
const { t } = useI18n()
const router = useRouter()

const phase = ref<'running' | 'summary'>('running')
const done = ref(0)
const outcome = ref<Outcome>(emptyOutcome())

const total = computed(() => props.rows.length)
const summaryTitle = computed(() =>
  outcome.value.importId
    ? t('leadgen.importDialog.summaryTitle', { id: outcome.value.importId })
    : t('leadgen.importDialog.summaryTitlePlain')
)

const summaryRows = computed(() => {
  const o = outcome.value
  return [
    { label: t('leadgen.outcome.CREATED'), value: o.CREATED, tone: 'success' as TagTone },
    { label: t('leadgen.outcome.LINKED_EXISTING'), value: o.LINKED_EXISTING, tone: 'info' as TagTone },
    { label: t('leadgen.outcome.SENT_TO_REVIEW'), value: o.SENT_TO_REVIEW, tone: 'warning' as TagTone },
    { label: t('leadgen.outcome.skipped'), value: o.ALREADY_IMPORTED + o.ALREADY_IN_REVIEW, tone: 'neutral' as TagTone },
    { label: t('leadgen.outcome.failed'), value: o.failed.length, tone: 'danger' as TagTone }
  ]
})

function emptyOutcome(): Outcome {
  return { CREATED: 0, LINKED_EXISTING: 0, SENT_TO_REVIEW: 0, ALREADY_IMPORTED: 0, ALREADY_IN_REVIEW: 0, failed: [], importId: null }
}

watch(
  () => props.modelValue,
  (open) => {
    if (open && props.rows.length) void run()
  }
)

async function run(): Promise<void> {
  phase.value = 'running'
  done.value = 0
  outcome.value = emptyOutcome()
  const o = outcome.value
  const rows = props.rows
  let importId: string | null = null
  try {
    const batch = await leadgenApi.createImportBatch({ type: 'SEARCH_RESULTS', label: props.label, total: rows.length })
    importId = String(batch.id)
    o.importId = importId
  } catch (e) {
    o.failed.push(...rows.map((r) => `${r.companyName}: ${t('leadgen.importDialog.notStarted')}`))
    void ElMessage({ type: 'error', message: `${t('leadgen.importDialog.batchFailed')} ${errMsg(e)}` })
    phase.value = 'summary'
    emit('done')
    return
  }
  const batchId = importId
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < rows.length) {
      const row = rows[next++]
      try {
        const res = await leadgenApi.importRawRecord(row.rawId, batchId)
        o[res.outcome] = (o[res.outcome] ?? 0) + 1
      } catch (e) {
        o.failed.push(`${row.companyName}: ${errMsg(e)}`)
      }
      done.value++
    }
  }
  await Promise.all([1, 2, 3, 4].map(worker))
  phase.value = 'summary'
  emit('done')
}

function onVisible(value: boolean): void {
  // Closing is allowed only on the summary phase — an import run cannot be aborted halfway.
  if (phase.value === 'running') return
  emit('update:modelValue', value)
}

function goImports(): void {
  emit('update:modelValue', false)
  void router.push(`/data-center/imports?batch=${outcome.value.importId ?? ''}`)
}
function goCompanies(): void {
  emit('update:modelValue', false)
  void router.push('/crm/companies')
}
</script>

<style scoped>
.progress {
  height: 8px;
  border-radius: 4px;
  background: #e5e7eb;
  overflow: hidden;
}
.progress i {
  display: block;
  height: 100%;
  background: var(--pcb-primary);
  transition: width 0.2s;
}
.prog-note {
  margin: 8px 0 0;
}
.summary {
  width: 100%;
  border-collapse: collapse;
  font-size: 13.5px;
}
.summary td {
  padding: 8px 4px;
  border-bottom: 1px solid #f3f4f6;
}
.summary__num {
  text-align: right;
}
.failed-alert {
  margin-top: 12px;
}
.review-note {
  margin: 12px 0 0;
}
.muted {
  color: var(--pcb-text-secondary);
}
.small {
  font-size: 12px;
}
</style>
