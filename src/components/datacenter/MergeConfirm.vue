<template>
  <el-dialog
    :model-value="modelValue"
    :title="t('datacenter.dup.mergeConfirmTitle', { id: detail.id })"
    width="min(720px, calc(100vw - 32px))"
    append-to-body
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <p class="mc__intro">
      {{ detail.type === 'INCOMING' ? t('datacenter.dup.mergeIntroIncoming') : t('datacenter.dup.mergeIntroPair') }}
    </p>
    <div class="mc__wrap">
      <table class="mc__table">
        <thead>
          <tr>
            <th scope="col">{{ t('datacenter.dup.mergeField') }}</th>
            <th scope="col">{{ t('datacenter.dup.mergeResult') }}</th>
            <th scope="col">{{ t('datacenter.dup.mergeFrom') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.label">
            <td class="mc__field">{{ r.label }}</td>
            <td>{{ r.value }}</td>
            <td>
              <StatusTag
                :value="r.side === 'same' ? 'same' : r.side"
                :label="r.side === 'same' ? t('datacenter.dup.mergeSame') : r.side"
                :tone="r.side === 'B' ? 'info' : 'neutral'"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="mc__note">{{ t('datacenter.dup.mergeRecorded') }}</p>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">{{ t('datacenter.dup.back') }}</el-button>
      <el-button type="primary" :loading="busy" @click="emit('confirm')">{{ t('datacenter.dup.confirmMerge') }}</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Merge preview (prototype `confirmMerge`, Phase 4 `MergeConfirm`): resulting value per mergeable
 * field and where it comes from. Nothing is merged before this confirmation; the decision keeps a
 * snapshot of both records (TBD-08: no undo).
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import StatusTag from '@/components/common/StatusTag.vue'
import { fmtDate } from '@/utils/format'
import type { DuplicateCaseDetail } from '@/types'

const props = defineProps<{
  modelValue: boolean
  detail: DuplicateCaseDetail
  merge: Record<string, string>
  busy?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; confirm: [] }>()
const { t } = useI18n()

interface Row {
  label: string
  value: string
  side: 'same' | 'A' | 'B'
}

const rows = computed<Row[]>(() =>
  props.detail.fields
    .filter((f) => f.mergeable)
    .map((f) => {
      const side = f.same ? 'a' : (props.merge[f.key] ?? 'a')
      return { label: f.label, value: format(f.key, f[side as 'a' | 'b']), side: f.same ? 'same' : (side.toUpperCase() as 'A' | 'B') }
    })
)

function format(key: string, value: string | number | null): string {
  if (value === null || value === undefined || value === '') return '—'
  if (key === 'createdAt') return fmtDate(String(value))
  return String(value)
}
</script>

<style scoped>
.mc__intro,
.mc__note {
  margin: 0 0 10px;
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
}
.mc__note {
  margin: 10px 0 0;
}
.mc__wrap {
  overflow-x: auto;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius);
}
.mc__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  background: #fff;
}
.mc__table th {
  background: #f9fafb;
  text-align: left;
  font-weight: 500;
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
  padding: 8px 10px;
  border-bottom: 1px solid var(--pcb-border);
}
.mc__table td {
  padding: 8px 10px;
  border-bottom: 1px solid #f3f4f6;
}
.mc__field {
  color: var(--pcb-text-secondary);
  white-space: nowrap;
}
</style>
