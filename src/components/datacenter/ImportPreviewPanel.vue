<template>
  <div class="ip">
    <div class="ip__head">
      <b>{{ t('datacenter.importer.rows', { count: result.rows }) }}</b>
      <span v-if="result.delimiter" class="ip__muted">{{ t('datacenter.importer.delimiter', { delimiter: result.delimiter }) }}</span>
      <span class="ip__sp" />
      <span class="ip__muted">{{ result.ruleVersion }}</span>
    </div>

    <div class="ip__stats">
      <div v-for="s in stats" :key="s.label" class="ip__stat">
        <span class="ip__muted">{{ s.label }}</span>
        <b :class="`ip__val ip__val--${s.tone}`">{{ s.value }}</b>
      </div>
    </div>

    <p v-if="result.unknownColumns.length" class="ip__muted ip__ignored">
      {{ t('datacenter.importer.ignored', { columns: result.unknownColumns.join(', ') }) }}
    </p>

    <el-alert
      v-if="result.invalid.length"
      type="error"
      :closable="false"
      show-icon
      :title="t('datacenter.importer.invalidTitle', { count: result.invalid.length })"
    >
      <template #default>
        <div class="ip__rows">
          <div v-for="r in result.invalid.slice(0, 8)" :key="r.row">{{ t('datacenter.importer.rowN', { row: r.row, message: r.message }) }}</div>
          <div v-if="result.invalid.length > 8">…</div>
        </div>
      </template>
    </el-alert>

    <el-alert v-if="result.warnings.length" type="warning" :closable="false" show-icon>
      <template #default>
        <div class="ip__rows">
          <div v-for="r in result.warnings.slice(0, 5)" :key="r.row">{{ t('datacenter.importer.rowN', { row: r.row, message: r.message }) }}</div>
          <div v-if="result.warnings.length > 5">…</div>
        </div>
      </template>
    </el-alert>

    <div class="ip__wrap">
      <table class="ip__table">
        <caption class="sr-only">{{ t('datacenter.importer.title') }}</caption>
        <thead>
          <tr>
            <th scope="col">{{ t('datacenter.importer.colRow') }}</th>
            <th scope="col">{{ t('datacenter.importer.colName') }}</th>
            <th scope="col">{{ t('datacenter.importer.colCountry') }}</th>
            <th scope="col">{{ t('datacenter.importer.colDomain') }}</th>
            <th scope="col">{{ t('datacenter.importer.colPlanned') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in result.sample" :key="s.row">
            <td>{{ s.row }}</td>
            <td>{{ s.companyName ?? DASH }}</td>
            <td>{{ s.countryCode ?? DASH }}</td>
            <td>{{ s.domain ?? DASH }}</td>
            <td>
              <StatusTag
                :value="s.outcome"
                :label="plannedLabel(s)"
                :tone="s.outcome === 'create' ? 'success' : s.outcome === 'link' ? 'info' : 'warning'"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="ip__muted ip__note">{{ t('datacenter.importer.previewOnly') }}</p>
  </div>
</template>

<script setup lang="ts">
/**
 * Server preview of a company import (prototype `onPreview` panel): planned outcome per row, the
 * rows that will fail and any warning. Preview only — nothing is written before the confirmation
 * (TBD-24: valid rows are imported, failed rows are reported per row).
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import StatusTag from '@/components/common/StatusTag.vue'
import { DASH } from '@/utils/format'
import type { ImportPreviewResult, ImportPreviewSample } from '@/types'

const props = defineProps<{ result: ImportPreviewResult }>()
const { t } = useI18n()

const stats = computed(() => [
  { label: t('datacenter.importer.create'), value: props.result.counts.create, tone: 'success' },
  { label: t('datacenter.importer.link'), value: props.result.counts.link, tone: 'primary' },
  { label: t('datacenter.importer.review'), value: props.result.counts.review, tone: 'warning' },
  { label: t('datacenter.importer.invalid'), value: props.result.counts.invalid, tone: 'danger' }
])

function plannedLabel(s: ImportPreviewSample): string {
  if (s.outcome === 'create') return t('datacenter.importer.plannedCreate')
  const match = s.match ?? DASH
  return t(s.outcome === 'link' ? 'datacenter.importer.plannedLink' : 'datacenter.importer.plannedReview', { match })
}
</script>

<style scoped>
.ip__head {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 10px;
  font-size: 12.5px;
}
.ip__sp {
  flex: 1;
}
.ip__muted {
  color: var(--pcb-text-secondary);
  font-size: 12px;
}
.ip__stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 10px;
}
.ip__stat {
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm);
  padding: 6px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ip__val {
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}
.ip__val--success {
  color: var(--pcb-success);
}
.ip__val--primary {
  color: var(--pcb-primary);
}
.ip__val--warning {
  color: #b45309;
}
.ip__val--danger {
  color: var(--pcb-danger);
}
.ip__ignored {
  margin: 0 0 8px;
}
.ip__rows {
  font-size: 12px;
  line-height: 1.6;
}
.ip__wrap {
  margin-top: 10px;
  overflow-x: auto;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius);
}
.ip__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  background: #fff;
}
.ip__table th {
  background: #f9fafb;
  text-align: left;
  font-weight: 500;
  font-size: 12px;
  color: var(--pcb-text-secondary);
  padding: 8px 10px;
  border-bottom: 1px solid var(--pcb-border);
}
.ip__table td {
  padding: 8px 10px;
  border-bottom: 1px solid #f3f4f6;
}
.ip__note {
  margin: 8px 0 0;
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
  .ip__stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
