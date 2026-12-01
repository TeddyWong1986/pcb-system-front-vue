<template>
  <div class="cmp">
    <h4 class="cmp__h">{{ t('datacenter.dup.evidenceTitle') }}</h4>
    <ul class="cmp__ev">
      <li v-for="(e, i) in detail.evidence" :key="i" class="cmp__ev-item">
        <StatusTag :value="e.level" :options="EVIDENCE_OPTIONS" />
        <span>{{ e.label }}</span>
        <span class="cmp__ev-val" :title="t('datacenter.dup.evidenceAria', { a: e.a, b: e.b })">A: {{ e.a }} · B: {{ e.b }}</span>
      </li>
    </ul>

    <div class="table-wrap">
      <table class="dt">
        <caption class="sr-only">{{ t('datacenter.dup.title') }}</caption>
        <thead>
          <tr>
            <th scope="col" class="cmp__field">{{ t('datacenter.dup.colField') }}</th>
            <th scope="col">{{ sideTitle('A', detail.a) }}</th>
            <th scope="col">{{ sideTitle('B', detail.b) }}</th>
            <th scope="col" class="cmp__match">{{ t('datacenter.dup.colMatch') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="f in detail.fields" :key="f.key" :class="{ 'cmp__row--diff': !f.same }">
            <td class="cmp__field">
              {{ f.label }}
              <span v-if="pickable(f)" class="cmp__req" aria-hidden="true">*</span>
            </td>
            <td v-for="side in SIDES" :key="side">
              <label v-if="pickable(f)" class="cmp__pick" :class="{ 'cmp__pick--on': merge?.[f.key] === side }">
                <input
                  type="radio"
                  :name="`m-${f.key}`"
                  :value="side"
                  :checked="merge?.[f.key] === side"
                  :aria-label="`${f.label}: ${sideText(side)}`"
                  @change="emit('pick', f.key, side)"
                />
                <span><RawValue v-if="isRaw(f.key)" :value="f[side]" inline /> <template v-else>{{ shown(f.key, f[side], side) }}</template></span>
              </label>
              <span v-else :class="{ 'cmp__picked': decisionPick(f.key) === side }">
                <RawValue v-if="isRaw(f.key)" :value="f[side]" inline />
                <template v-else>{{ shown(f.key, f[side], side) }}</template>
              </span>
            </td>
            <td class="cmp__match">
              <CircleCheck v-if="f.same" :size="14" class="cmp__same" aria-hidden="true" />
              <span v-else class="cmp__differs" :title="t('datacenter.dup.differsTitle')" role="img" :aria-label="t('datacenter.dup.differsTitle')">≠</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Field-by-field comparison (prototype `.dt.cmp`, Phase 4 `CompareTable`): evidence levels plus one
 * row per field. While merging, every differing mergeable field renders a required radio pair —
 * the merge only keeps explicitly chosen values, nothing is guessed.
 */
import { useI18n } from 'vue-i18n'
import { CircleCheck } from 'lucide-vue-next'
import StatusTag from '@/components/common/StatusTag.vue'
import RawValue from '@/components/common/RawValue.vue'
import { fmtDate } from '@/utils/format'
import { EVIDENCE_OPTIONS } from './shared'
import type { DuplicateCaseDetail, DuplicateRecord, MergeField } from '@/types'

const props = defineProps<{
  detail: DuplicateCaseDetail
  /** Field → 'a' | 'b' while merging; null otherwise. */
  merge: Record<string, string> | null
}>()
const emit = defineEmits<{ pick: [key: string, side: string] }>()
const { t } = useI18n()

const SIDES = ['a', 'b'] as const

/** Raw free-text values are shown exactly as stored (spaces visible). */
const RAW_KEYS = ['companyName', 'email', 'phone', 'website', 'domain']

function isRaw(key: string): boolean {
  return RAW_KEYS.includes(key)
}

function sideText(side: 'a' | 'b'): string {
  return t('datacenter.dup.recordSame', { side: side.toUpperCase() })
}

function sideTitle(side: 'A' | 'B', rec: DuplicateRecord | null): string {
  if (!rec) return t('datacenter.dup.recordMissing', { side })
  return rec.kind === 'RAW'
    ? t('datacenter.dup.recordRaw', { side, id: String(rec.id) })
    : t('datacenter.dup.recordCompany', { side, id: `#${rec.id}` })
}

function pickable(f: MergeField): boolean {
  return props.merge !== null && f.mergeable && !f.same
}

function decisionPick(key: string): string | null {
  const fields = props.detail.decision?.fields
  return fields?.[key] ?? null
}

function shown(key: string, value: MergeField['a'], side: 'a' | 'b'): string {
  if (value === null || value === undefined || value === '') return '—'
  if (key === 'countryCode') {
    const rec = side === 'a' ? props.detail.a : props.detail.b
    return rec?.countryName ? `${rec.countryName} ${value}` : String(value)
  }
  if (key === 'createdAt') return fmtDate(String(value))
  return String(value)
}
</script>

<style scoped>
.cmp__h {
  margin: 0 0 6px;
  font-size: 13px;
  font-weight: 600;
}
.cmp__ev {
  list-style: none;
  margin: 0 0 12px;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cmp__ev-item {
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 12.5px;
  min-width: 0;
}
.cmp__ev-val {
  color: var(--pcb-text-secondary);
  font-family: var(--font-mono);
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius);
}
.dt {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  background: #fff;
}
.dt th {
  background: #f9fafb;
  text-align: left;
  font-weight: 500;
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
  padding: 8px 10px;
  border-bottom: 1px solid var(--pcb-border);
}
.dt td {
  padding: 8px 10px;
  border-bottom: 1px solid #f3f4f6;
  vertical-align: top;
}
.cmp__field {
  width: 150px;
  white-space: nowrap;
  color: var(--pcb-text-secondary);
}
.cmp__match {
  width: 60px;
  text-align: center;
}
.cmp__row--diff {
  background: #fffbeb;
}
.cmp__req {
  color: var(--pcb-danger);
}
.cmp__pick {
  display: inline-flex;
  gap: 6px;
  align-items: flex-start;
  cursor: pointer;
  border-radius: 4px;
  padding: 2px 4px;
}
.cmp__pick--on {
  background: #dbeafe;
}
.cmp__picked {
  font-weight: 600;
}
.cmp__same {
  color: var(--pcb-success);
}
.cmp__differs {
  color: var(--pcb-warning);
  font-weight: 700;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
