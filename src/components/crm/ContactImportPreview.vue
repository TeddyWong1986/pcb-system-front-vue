<template>
  <div class="imp-preview">
    <div class="imp-preview__stats">
      <div>
        <span class="small muted">{{ t('crm.contacts.importRows', { n: preview.rows }) }}</span>
      </div>
      <div>
        <span class="small muted">{{ t('crm.contacts.importCreate') }}</span>
        <b class="ok">{{ preview.create }}</b>
      </div>
      <div>
        <span class="small muted">{{ t('crm.contacts.importInvalid') }}</span>
        <b class="bad">{{ preview.invalid.length }}</b>
      </div>
    </div>

    <div v-if="preview.invalid.length" class="imp-preview__issues imp-preview__issues--bad" role="alert">
      <div v-for="i in preview.invalid.slice(0, 8)" :key="`i-${i.row}`" class="small">
        {{ t('crm.contacts.importRowIssue', { row: i.row, message: i.message }) }}
      </div>
    </div>
    <div v-if="preview.warnings.length" class="imp-preview__issues imp-preview__issues--warn">
      <div v-for="w in preview.warnings.slice(0, 5)" :key="`w-${w.row}`" class="small">
        {{ t('crm.contacts.importRowIssue', { row: w.row, message: w.message }) }}
      </div>
    </div>

    <div v-if="preview.sample.length" class="table-wrap">
      <table class="mini">
        <thead>
          <tr>
            <th scope="col">{{ t('crm.contacts.importSampleRow') }}</th>
            <th scope="col">{{ t('crm.contacts.importSampleName') }}</th>
            <th scope="col">{{ t('crm.contacts.importSampleCompany') }}</th>
            <th scope="col">{{ t('crm.contacts.importSampleEmail') }}</th>
            <th scope="col">{{ t('crm.contacts.importSampleJob') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in preview.sample" :key="s.row">
            <td>{{ s.row }}</td>
            <td>{{ s.fullName }}</td>
            <td>{{ s.company }}</td>
            <td>{{ s.email ?? t('crm.common.noEmail') }}</td>
            <td>{{ s.jobTitle ?? '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <p class="small muted imp-preview__hint">{{ t('crm.contacts.importHint') }}</p>
  </div>
</template>

<script setup lang="ts">
/** Contact import preview (T11; prototype `importContacts` preview block). Nothing is written here. */
import { useI18n } from 'vue-i18n'
import type { ContactImportPreview } from '@/types'

defineProps<{ preview: ContactImportPreview }>()
const { t } = useI18n()
</script>

<style scoped>
.imp-preview {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.imp-preview__stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.imp-preview__stats b {
  display: block;
  font-size: 16px;
}
.ok {
  color: var(--pcb-success);
}
.bad {
  color: var(--pcb-danger);
}
.imp-preview__issues {
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.imp-preview__issues--bad {
  background: #fef2f2;
  color: #991b1b;
}
.imp-preview__issues--warn {
  background: #fffbeb;
  color: #92400e;
}
.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm);
}
.mini {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}
.mini th,
.mini td {
  padding: 6px 8px;
  text-align: left;
  border-bottom: 1px solid #f3f4f6;
  white-space: nowrap;
}
.mini th {
  background: #f9fafb;
  color: var(--pcb-text-secondary);
  font-weight: 500;
}
.imp-preview__hint {
  margin: 0;
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
</style>
