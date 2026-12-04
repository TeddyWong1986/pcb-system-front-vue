<template>
  <section class="page">
    <SettingsNav />
    <PageHeader :title="t('settings.backup.title')" :subtitle="t('settings.backup.subtitle')" />

    <LoadingState v-if="loading && !data" :rows="6" />
    <ErrorState v-else-if="error" :error="error" :retrying="loading" @retry="retry" />

    <template v-else>
      <div class="grid">
        <section class="card">
          <div class="card-head">
            <h2 class="card-title">{{ t('settings.backup.databaseBackup') }}</h2>
            <span class="tag tag--warning">{{ t('settings.backup.simulated') }}</span>
          </div>
          <div class="card-body">
            <dl class="kv">
              <dt>{{ t('settings.backup.lastSuccessful') }}</dt>
              <dd>
                <span v-if="info?.lastSuccessful">{{ fmtDateTime(info.lastSuccessful) }}</span>
                <span v-else class="danger">{{ t('settings.common.never') }}</span>
              </dd>
              <dt>{{ t('settings.backup.schedule') }}</dt>
              <dd>{{ info?.schedule ?? DASH }}</dd>
              <dt>{{ t('settings.backup.retention') }}</dt>
              <dd>{{ info ? t('settings.backup.retentionValue', { n: info.retentionDays }) : DASH }}</dd>
              <dt>{{ t('settings.backup.target') }}</dt>
              <dd>{{ info?.target ?? DASH }}</dd>
            </dl>
            <div class="acts">
              <el-button type="primary" :loading="starting" :disabled="running" @click="startBackup">
                {{ running ? t('settings.backup.running') : t('settings.backup.backUpNow') }}
              </el-button>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h2 class="card-title">{{ t('settings.backup.exportData') }}</h2></div>
          <div class="card-body">
            <p class="hint">{{ t('settings.backup.exportHint') }}</p>
            <div class="datasets">
              <el-checkbox
                v-for="d in DATASETS"
                :key="d"
                :model-value="selected.includes(d)"
                @update:model-value="(v: boolean | string | number) => toggle(d, !!v)"
              >{{ t(`settings.backup.datasets.${d}`) }}</el-checkbox>
            </div>
            <div class="acts">
              <el-button :loading="exporting" @click="exportSelected">{{ t('settings.backup.exportSelected') }}</el-button>
            </div>
          </div>
        </section>
      </div>

      <section class="card">
        <div class="card-head"><h2 class="card-title">{{ t('settings.backup.history') }}</h2></div>
        <div class="card-body">
          <EmptyState v-if="!records.length" :title="t('common.ui.noData')" />
          <div v-else class="table-wrap">
            <table class="tbl" :aria-label="t('settings.backup.history')">
              <thead>
                <tr>
                  <th scope="col">{{ t('settings.backup.colId') }}</th>
                  <th scope="col">{{ t('settings.backup.colType') }}</th>
                  <th scope="col">{{ t('settings.backup.colStarted') }}</th>
                  <th scope="col">{{ t('settings.backup.colDuration') }}</th>
                  <th scope="col">{{ t('settings.backup.colSize') }}</th>
                  <th scope="col">{{ t('settings.backup.colStatus') }}</th>
                  <th scope="col">{{ t('settings.backup.colChecksum') }}</th>
                  <th scope="col">{{ t('settings.backup.colBy') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="b in records" :key="b.id">
                  <td class="mono">{{ b.id }}</td>
                  <td>{{ t(`settings.backup.type.${b.type}`) }}</td>
                  <td>{{ fmtDateTime(b.startedAt) }}</td>
                  <td>{{ b.finishedAt ? t('settings.backup.duration', { n: Math.round((b.finishedAt - b.startedAt) / 1000) }) : DASH }}</td>
                  <td>{{ b.sizeMb != null ? t('settings.backup.size', { n: b.sizeMb.toFixed(1) }) : DASH }}</td>
                  <td>
                    <span :class="statusClass(b.status)" :title="b.error ?? undefined">
                      {{ t(`settings.backup.status.${b.status}`) }}
                    </span>
                    <span v-if="b.error" class="small muted"> — {{ b.error }}</span>
                  </td>
                  <td class="mono">{{ b.checksum ?? DASH }}</td>
                  <td>{{ b.by }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <h2 class="card-title">{{ t('settings.backup.restore') }}</h2>
          <span class="tag tag--warning">{{ t('settings.backup.restoreTag') }}</span>
        </div>
        <div class="card-body">
          <ol class="steps">
            <li v-for="n in 6" :key="n">{{ t(`settings.backup.step${n}`) }}</li>
          </ol>
          <p class="hint">{{ t('settings.backup.restoreFooter') }}</p>
        </div>
      </section>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * T18 Backup (prototype pages-settings.js `backup`).
 * Backups are simulated (no database in the demo) and cannot be started twice at once. Exports go
 * through GET /exports/{dataset} — credentials and secrets are never part of them — and the CSV is
 * UTF-8 with BOM plus the formula guard. Restore is an operations procedure, not a button.
 */
import { computed, onActivated, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import PageHeader from '@/components/common/PageHeader.vue'
import SettingsNav from '@/components/settings/SettingsNav.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { useAsync } from '@/composables/useAsync'
import { usePolling } from '@/composables/usePolling'
import { settingsApi } from '@/api/modules/settings'
import { toApiError } from '@/api/errors'
import { DASH, fmtDateTime } from '@/utils/format'
import { downloadCsv, type CsvColumn } from '@/utils/export'
import type { BackupRecord, ExportDataset, ExportRow } from '@/types'

const { t } = useI18n()

const DATASETS: ExportDataset[] = ['companies', 'contacts', 'emails', 'followups', 'opportunities', 'suppressions']

const { data, error, loading, retry } = useAsync(() => settingsApi.listBackups(), { immediate: true })
const info = computed(() => data.value)
const records = computed<BackupRecord[]>(() => data.value?.records ?? [])
const running = computed(() => records.value.some((b) => b.status === 'RUNNING'))

const starting = ref(false)
const exporting = ref(false)
const selected = ref<ExportDataset[]>(['companies', 'contacts'])

// Poll while a backup is running; stops as soon as nothing is RUNNING.
const poller = usePolling(
  async () => {
    await retry()
    return running.value
  },
  { interval: 1200, immediate: false }
)

watch(running, (value) => {
  if (value) poller.start()
  else poller.stop()
})

onActivated(() => {
  void retry()
})

function toggle(dataset: ExportDataset, checked: boolean): void {
  selected.value = checked
    ? DATASETS.filter((d) => d === dataset || selected.value.includes(d))
    : selected.value.filter((d) => d !== dataset)
}

function statusClass(status: BackupRecord['status']): string {
  if (status === 'COMPLETED') return 'st st--success'
  if (status === 'FAILED') return 'st st--danger'
  return 'st st--info'
}

async function startBackup(): Promise<void> {
  starting.value = true
  try {
    const record = await settingsApi.startBackup()
    ElMessage.success(t('settings.backup.started', { id: record.id }))
    await retry()
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    starting.value = false
  }
}

function columnsOf(rows: ExportRow[]): CsvColumn<ExportRow>[] {
  const first = rows[0]
  if (!first) return []
  return Object.keys(first).map((key) => ({ key, label: key }))
}

async function exportSelected(): Promise<void> {
  if (!selected.value.length) {
    ElMessage.error(t('settings.backup.selectDataset'))
    return
  }
  exporting.value = true
  try {
    let files = 0
    const stamp = new Date().toISOString().slice(0, 10)
    for (const dataset of selected.value) {
      const result = await settingsApi.exportDataset(dataset)
      if (!result.records.length) {
        ElMessage.warning(t('settings.backup.nothingToExport', { dataset }))
        continue
      }
      downloadCsv(`pcb-${dataset}-${stamp}.csv`, columnsOf(result.records), result.records)
      files++
    }
    if (files) ElMessage.success(t('settings.backup.exported', { n: files }))
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    exporting.value = false
  }
}
</script>

<style scoped src="./settings-shared.css"></style>

<style scoped>
.kv {
  display: grid;
  grid-template-columns: minmax(120px, 160px) minmax(0, 1fr);
  gap: 6px 12px;
  margin: 0 0 12px;
  font-size: 13px;
}
.kv dt {
  color: var(--pcb-text-secondary);
}
.kv dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.acts {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
}
.datasets {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.hint {
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm);
}
.tbl {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  background: #fff;
}
.tbl th,
.tbl td {
  padding: 9px 12px;
  border-bottom: 1px solid #f3f4f6;
  text-align: left;
  white-space: nowrap;
}
.tbl thead th {
  background: #f9fafb;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--pcb-text-secondary);
}
.tbl tbody tr:last-child td {
  border-bottom: 0;
}
.tag {
  font-size: 11.5px;
  padding: 1px 8px;
  border-radius: 10px;
}
.tag--warning {
  background: #fef3c7;
  color: #92400e;
}
.st {
  font-weight: 500;
}
.st--success {
  color: #15803d;
}
.st--danger {
  color: #b91c1c;
}
.st--info {
  color: #1d4ed8;
}
.danger {
  color: #b91c1c;
}
.steps {
  margin: 0 0 10px;
  padding-left: 20px;
  font-size: 13px;
  color: var(--pcb-text-secondary);
  display: grid;
  gap: 6px;
}
@media (max-width: 900px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 640px) {
  .kv {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
