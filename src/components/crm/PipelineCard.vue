<template>
  <article
    class="kcard"
    :class="{ 'kcard--saving': saving }"
    draggable="true"
    role="listitem"
    :aria-label="`${card.companyName}, ${statusLabel}`"
    :data-id="card.id"
    @dragstart="onDragStart"
    @dragend="emit('dragend')"
  >
    <div class="kcard__top">
      <RouterLink class="kcard__name" :to="`/crm/companies/${card.id}`" draggable="false">{{ card.companyName }}</RouterLink>
      <GradeTag :grade="card.leadGrade" />
    </div>
    <div class="small muted kcard__meta">
      {{ t('crm.pipeline.cardMeta', { country: card.countryCode, contacts: contactsText, followups: followupsText }) }}
    </div>
    <div class="kcard__foot">
      <StatusTag v-if="multi" :value="card.leadStatus" :options="LEAD_STATUS_OPTIONS" />
      <span class="small muted">
        {{ card.lastContactAt ? t('crm.pipeline.lastContact', { when: relDay(t, card.lastContactAt) }) : t('crm.pipeline.notContacted') }}
      </span>
      <span class="sp" />
      <label class="move">
        <span class="sr-only">{{ t('crm.pipeline.moveHere') }}</span>
        <select class="move-select" :value="''" @change="onMove">
          <option value="" disabled>{{ t('crm.pipeline.moveTo') }}</option>
          <option v-for="c in columns" :key="c.key" :value="c.key" :disabled="isDisabled(c)">
            {{ t(c.labelKey) }}{{ c.target ? '' : ` · ${t('crm.pipeline.moveAuto')}` }}
          </option>
        </select>
      </label>
    </div>
  </article>
</template>

<script setup lang="ts">
/**
 * Lead Pipeline card (T11; prototype pages-crm.js `card`).
 * Draggable, and "Move to" is a native <select> — the keyboard alternative to dragging: Tab to it,
 * arrow keys to pick a stage, Enter to confirm. REPLIED is never a target (option disabled) and the
 * column the card is already in is disabled too, so a no-op move cannot be triggered.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import GradeTag from '@/components/common/GradeTag.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { relDay } from './shared'
import { LEAD_STATUS_OPTIONS, type PipelineColumn } from '@/utils/constants'
import type { CompanyRow } from '@/types'

const props = defineProps<{
  card: CompanyRow
  columns: PipelineColumn[]
  saving?: boolean
}>()
const emit = defineEmits<{
  move: [columnKey: string]
  dragstart: [id: number]
  dragend: []
}>()

const { t } = useI18n()

const multi = computed(() => {
  const col = props.columns.find((c) => c.statuses.includes(props.card.leadStatus))
  return !!col && col.statuses.length > 1
})
const statusLabel = computed(() => t(`common.enums.leadStatus.${props.card.leadStatus}`))
const contactsText = computed(() =>
  props.card.contacts === 1 ? t('crm.pipeline.contactOne') : t('crm.pipeline.contactMany', { n: props.card.contacts })
)
const followupsText = computed(() =>
  props.card.openFollowups === 1 ? t('crm.pipeline.followupOne') : t('crm.pipeline.followupMany', { n: props.card.openFollowups })
)

/** Same rule as the prototype: the current column is a no-op; Replied can never be targeted. */
function isDisabled(col: PipelineColumn): boolean {
  return !col.target || (col.statuses.includes(props.card.leadStatus) && col.key !== 'disqualified')
}

function onDragStart(ev: DragEvent): void {
  try {
    ev.dataTransfer?.setData('text/plain', String(props.card.id))
    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move'
  } catch {
    // dataTransfer is unavailable in some test environments — the parent keeps its own id.
  }
  emit('dragstart', props.card.id)
}

/** Keyboard alternative to dragging: the select is a normal form control (Tab / arrows / Enter). */
function onMove(ev: Event): void {
  const el = ev.target as HTMLSelectElement
  const key = el.value
  el.value = ''
  if (key) emit('move', key)
}
</script>

<style scoped>
.kcard {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  background: #fff;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm, 6px);
  cursor: grab;
}
.kcard:active {
  cursor: grabbing;
}
.kcard--saving {
  opacity: 0.6;
}
.kcard__top {
  display: flex;
  align-items: center;
  gap: 6px;
}
.kcard__name {
  flex: 1;
  min-width: 0;
  font-weight: 500;
  color: var(--pcb-text);
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kcard__name:hover {
  color: var(--pcb-primary);
}
.kcard__meta {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kcard__foot {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.sp {
  flex: 1;
}
.move {
  display: inline-flex;
}
.move-select {
  max-width: 132px;
  border: 1px solid var(--pcb-border);
  border-radius: 4px;
  background: #fff;
  padding: 2px 4px;
  font: inherit;
  font-size: 12px;
  color: var(--pcb-primary);
  cursor: pointer;
}
.move-select:focus-visible {
  outline: 2px solid var(--pcb-primary);
  outline-offset: 1px;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
</style>
