<template>
  <DetailDrawer
    :model-value="modelValue"
    :title="t('datacenter.imports.drawerTitle', { id: batchId })"
    size="760px"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <LoadingState v-if="loading" :rows="8" />
    <ErrorState v-else-if="error" :error="error" @retry="load" />
    <template v-else-if="batch">
      <div class="ib__head">
        <StatusTag :value="batch.status" :options="BATCH_STATUS_OPTIONS" />
        <span class="ib__type">{{ batch.typeLabel }}</span>
        <span class="ib__muted">{{ fmtDateTime(batch.createdAt) }} → {{ fmtDateTime(batch.finishedAt) }}</span>
      </div>

      <el-alert
        v-if="batch.fileError"
        type="error"
        :closable="false"
        show-icon
        :title="t('datacenter.imports.fileRejected')"
        :description="batch.fileError"
      />

      <div class="ib__stats">
        <div v-for="s in miniStats" :key="s.label" class="ib__stat">
          <span class="ib__muted">{{ s.label }}</span>
          <b>{{ s.value }}</b>
        </div>
      </div>

      <dl class="ib__kv">
        <dt>{{ batch.fileName ? t('datacenter.imports.kvFile') : t('datacenter.imports.kvLabel') }}</dt>
        <dd>{{ batch.fileName ?? batch.label }}</dd>
        <template v-if="batch.source">
          <dt>{{ t('datacenter.imports.kvSource') }}</dt>
          <dd>{{ batch.source }}</dd>
        </template>
        <template v-if="batch.license">
          <dt>{{ t('datacenter.imports.kvLicence') }}</dt>
          <dd>{{ batch.license }}</dd>
        </template>
        <template v-if="batch.delimiter">
          <dt>{{ t('datacenter.imports.kvFormat') }}</dt>
          <dd>{{ t('datacenter.imports.formatValue', { encoding: batch.encoding ?? DASH, delimiter: batch.delimiter }) }}</dd>
        </template>
        <dt>{{ t('datacenter.imports.kvBy') }}</dt>
        <dd>{{ batch.by }}</dd>
      </dl>

      <template v-if="batch.rows.length">
        <StatusBar v-model="filter" :items="outcomeItems" :label="t('datacenter.imports.outcome')" />
        <div class="ib__wrap">
          <table class="ib__table">
            <caption class="sr-only">{{ t('datacenter.imports.drawerTitle', { id: batchId }) }}</caption>
            <thead>
              <tr>
                <th scope="col">{{ t('datacenter.imports.row') }}</th>
                <th scope="col">{{ t('datacenter.imports.record') }}</th>
                <th scope="col">{{ t('datacenter.imports.outcome') }}</th>
                <th scope="col">{{ t('datacenter.imports.details') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in shownRows" :key="`${r.row}-${r.rawId}`">
                <td class="ib__nowrap">{{ r.row }}</td>
                <td>
                  <div class="ib__label" :title="r.label">{{ r.label }}</div>
                  <RouterLink v-if="r.rawId" class="ib__mono ib__link" :to="`/data-center/raw?raw=${r.rawId}`">{{ r.rawId }}</RouterLink>
                </td>
                <td class="ib__nowrap"><StatusTag :value="r.outcome" :options="ROW_OUTCOME_OPTIONS" /></td>
                <td class="ib__details">
                  {{ r.message }}
                  <template v-if="r.companyId">
                    · <RouterLink class="ib__link" :to="`/crm/companies/${r.companyId}`">{{ t('datacenter.imports.companyLink', { id: r.companyId }) }}</RouterLink>
                  </template>
                  <template v-if="r.caseId">
                    · <RouterLink class="ib__link" :to="`/data-center/duplicates?case=${r.caseId}`">{{ r.caseId }}</RouterLink>
                    {{ r.caseStatus && r.caseStatus !== 'OPEN' ? `(${decisionLabel(r.caseDecision) ?? r.caseStatus})` : t('datacenter.imports.openCase') }}
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
      <p v-else class="ib__muted ib__empty">{{ t('datacenter.imports.noRows') }}</p>
    </template>

    <template #footer>
      <el-button size="small" :disabled="!batch?.failed" @click="downloadErrors">{{ t('datacenter.imports.downloadErrors', { count: batch?.failed ?? 0 }) }}</el-button>
      <RouterLink v-if="batch" class="ib__foot-link" :to="`/data-center/raw?ref=${batch.id}`">{{ t('datacenter.imports.rawRecords') }}</RouterLink>
    </template>
  </DetailDrawer>
</template>

<script setup lang="ts">
/**
 * Import batch drawer (prototype `openBatch`, Phase 4 `ImportBatchDrawer`): status, file metadata,
 * per-row outcomes with a filter, links to the raw record / company / review case, and a download of
 * the failed rows (original columns + raw_id + error). Failed rows are never dropped silently.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import StatusBar from '@/components/common/StatusBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { BATCH_STATUS_OPTIONS, DECISION_OPTIONS, ROW_OUTCOME_OPTIONS, downloadBatchErrors } from './shared'
import { dataCenterApi } from '@/api/modules/datacenter'
import { toApiError, type ApiError } from '@/api/errors'
import { errMsg } from '@/components/leadgen/helpers'
import { DASH, fmtDateTime } from '@/utils/format'
import type { DuplicateAction, ImportBatchDetail } from '@/types'
import type { StatusBarItem } from '@/components/common/types'

const props = defineProps<{ modelValue: boolean; batchId: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const { t } = useI18n()

const batch = ref<ImportBatchDetail | null>(null)
const loading = ref(false)
const error = ref<ApiError | null>(null)
const filter = ref('')

const miniStats = computed(() => {
  const b = batch.value
  return [
    { label: t('datacenter.imports.miniTotal'), value: b?.total ?? 0 },
    { label: t('datacenter.imports.miniCreated'), value: b?.success ?? 0 },
    { label: t('datacenter.imports.miniLinked'), value: b?.linked ?? 0 },
    { label: t('datacenter.imports.miniReview'), value: b?.review ?? 0 },
    { label: t('datacenter.imports.miniFailed'), value: b?.failed ?? 0 }
  ]
})

const outcomeItems = computed<StatusBarItem[]>(() => {
  const rows = batch.value?.rows ?? []
  const count = (k: string): number => rows.filter((r) => r.outcome === k).length
  return [
    { value: '', label: t('common.ui.all'), count: rows.length },
    ...ROW_OUTCOME_OPTIONS.filter((o) => count(o.value) > 0).map((o) => ({ value: o.value, label: t(o.labelKey), count: count(o.value) }))
  ]
})

const shownRows = computed(() => (batch.value?.rows ?? []).filter((r) => !filter.value || r.outcome === filter.value))

function decisionLabel(action: DuplicateAction | null | undefined): string | null {
  if (!action) return null
  const option = DECISION_OPTIONS.find((o) => o.value === action)
  return option ? t(option.labelKey) : action
}

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    batch.value = await dataCenterApi.getImportBatch(props.batchId)
  } catch (e) {
    error.value = toApiError(e)
    batch.value = null
  } finally {
    loading.value = false
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open || !props.batchId) return
    filter.value = ''
    void load()
  },
  // 深链接 `/data-center/imports?batch=` 首次挂载时 modelValue 已经是 true：必须立即加载。
  { immediate: true }
)

function downloadErrors(): void {
  const b = batch.value
  if (!b) return
  const count = downloadBatchErrors(b)
  if (!count) {
    void ElMessage.info(t('datacenter.imports.noFailedToast'))
    return
  }
  void ElMessage.success(t('datacenter.imports.downloaded', { count }))
}
</script>

<style scoped>
.ib__head {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.ib__type {
  font-size: 12.5px;
  border: 1px solid var(--pcb-border);
  border-radius: 4px;
  padding: 0 6px;
}
.ib__muted {
  color: var(--pcb-text-secondary);
  font-size: 12px;
}
.ib__stats {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
  margin: 12px 0;
}
.ib__stat {
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm);
  padding: 6px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.ib__stat b {
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}
.ib__kv {
  display: grid;
  grid-template-columns: 140px minmax(0, 1fr);
  gap: 4px 12px;
  font-size: 12px;
  margin: 0 0 12px;
}
.ib__kv dt {
  color: var(--pcb-text-secondary);
}
.ib__kv dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.ib__wrap {
  overflow-x: auto;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius);
}
.ib__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  background: #fff;
}
.ib__table th {
  background: #f9fafb;
  text-align: left;
  font-weight: 500;
  font-size: 12px;
  color: var(--pcb-text-secondary);
  padding: 8px 10px;
  border-bottom: 1px solid var(--pcb-border);
}
.ib__table td {
  padding: 8px 10px;
  border-bottom: 1px solid #f3f4f6;
  vertical-align: top;
}
.ib__nowrap {
  white-space: nowrap;
}
.ib__label {
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ib__mono {
  font-family: var(--font-mono);
  font-size: 11.5px;
}
.ib__link {
  color: var(--pcb-primary);
}
.ib__details {
  font-size: 12px;
}
.ib__empty {
  margin: 12px 0 0;
}
.ib__foot-link {
  font-size: 12.5px;
  color: var(--pcb-primary);
  margin-left: auto;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
@media (max-width: 640px) {
  .ib__stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
