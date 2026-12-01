<template>
  <ul class="cl" role="listbox" :aria-label="t('datacenter.dup.listLabel')">
    <li v-for="c in items" :key="c.id">
      <button
        type="button"
        class="cl__item"
        :class="{ 'cl__item--on': c.id === selectedId }"
        role="option"
        :aria-selected="c.id === selectedId"
        @click="emit('select', c.id)"
      >
        <span class="cl__head">
          <b class="cl__id">{{ c.id }}</b>
          <StatusTag :value="c.type" :options="CASE_TYPE_SHORT_OPTIONS" />
          <span class="cl__sp" />
          <StatusTag
            v-if="c.status === 'OPEN'"
            :value="c.confidence"
            :label="c.confidence"
            :tone="c.confidence === 'High' ? 'danger' : c.confidence === 'Medium' ? 'warning' : 'neutral'"
          />
          <StatusTag v-else :value="c.decision?.action ?? c.status" :options="DECISION_OPTIONS" />
        </span>
        <span class="cl__rec"><span class="cl__side">A</span> {{ c.a?.companyName ?? DASH }}</span>
        <span class="cl__rec"><span class="cl__side">B</span> {{ c.b?.companyName ?? DASH }}</span>
        <span v-if="chips(c).length" class="cl__chips">
          <span v-for="chip in chips(c)" :key="chip" class="cl__chip">{{ chip }}</span>
        </span>
        <span class="cl__meta">{{ fmtDate(c.createdAt) }} · {{ c.detectedBy }}</span>
      </button>
    </li>
  </ul>
</template>

<script setup lang="ts">
/**
 * Case list of the Duplicate Review page (prototype `.dr-list`, Phase 4 `CaseList`): id, type,
 * confidence or decision, both record names, the first two non-"differs" evidence labels.
 * Rendered as a listbox of buttons so every case is reachable by keyboard.
 */
import { useI18n } from 'vue-i18n'
import StatusTag from '@/components/common/StatusTag.vue'
import { DASH, fmtDate } from '@/utils/format'
import { CASE_TYPE_SHORT_OPTIONS, DECISION_OPTIONS } from './shared'
import type { DuplicateCase } from '@/types'

defineProps<{ items: DuplicateCase[]; selectedId: string | null }>()
const emit = defineEmits<{ select: [id: string] }>()
const { t } = useI18n()

function chips(c: DuplicateCase): string[] {
  return c.evidence.filter((e) => e.level !== 'differs').slice(0, 2).map((e) => e.label)
}
</script>

<style scoped>
.cl {
  list-style: none;
  margin: 0;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 70vh;
  overflow-y: auto;
}
.cl__item {
  width: 100%;
  text-align: left;
  border: 1px solid var(--pcb-border);
  background: #fff;
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.cl__item:hover {
  border-color: #93c5fd;
}
.cl__item--on {
  border-color: var(--pcb-primary);
  background: var(--pcb-primary-50);
}
.cl__head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.cl__id {
  font-family: var(--font-mono);
  font-size: 12.5px;
}
.cl__sp {
  flex: 1;
}
.cl__rec {
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cl__side {
  color: var(--pcb-text-secondary);
  margin-right: 4px;
}
.cl__chips {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  margin-top: 4px;
}
.cl__chip {
  font-size: 11.5px;
  background: #f3f4f6;
  color: var(--pcb-text-secondary);
  border-radius: 10px;
  padding: 1px 8px;
}
.cl__meta {
  font-size: 11.5px;
  color: var(--pcb-text-secondary);
  margin-top: 4px;
}
</style>
