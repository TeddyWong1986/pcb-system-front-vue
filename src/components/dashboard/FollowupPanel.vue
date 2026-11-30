<script setup lang="ts">
/**
 * Upcoming Follow-ups panel for the Dashboard (T07).
 * Shows today / overdue / next-7-days tabs with task items.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Lock } from 'lucide-vue-next'
import GradeTag from '@/components/common/GradeTag.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import type { DashboardFollowupTask, FollowupStatsResponse } from '@/types'

const props = defineProps<{
  data: FollowupStatsResponse
}>()

const emit = defineEmits<{
  (e: 'navigate', path: string): void
}>()

const { t } = useI18n()
const tab = ref<'today' | 'overdue' | 'next7'>('today')

const items = computed<DashboardFollowupTask[]>(() => props.data[tab.value] as DashboardFollowupTask[])

const targetPath = computed(() => tab.value === 'overdue' ? '/followup/overdue' : '/followup/today')

const tabLabelKey = (k: string): string => {
  if (k === 'today') return 'dashboard.followupTabToday'
  if (k === 'overdue') return 'dashboard.followupTabOverdue'
  return 'dashboard.followupTabNext7'
}

const emptyKey = (k: string): string => {
  if (k === 'today') return 'dashboard.followupEmptyToday'
  if (k === 'overdue') return 'dashboard.followupEmptyOverdue'
  return 'dashboard.followupEmptyNext7'
}
</script>

<template>
  <div>
    <div class="tab-row" role="tablist" :aria-label="t('dashboard.followupTitle')">
      <button
        v-for="k in (['today', 'overdue', 'next7'] as const)"
        :key="k"
        type="button"
        role="tab"
        :aria-selected="tab === k"
        :class="['seg-btn', { 'seg-btn--on': tab === k }]"
        @click="tab = k"
      >
        {{ t(tabLabelKey(k)) }}
        <span
          class="tab-cnt"
          :class="{ 'tab-cnt--danger': k === 'overdue' && data.counts.overdue > 0 }"
        >{{ data.counts[k] }}</span>
      </button>
    </div>

    <EmptyState v-if="!items.length" :title="t(emptyKey(tab))" />
    <ul v-else class="fu-list">
      <li v-for="item in items.slice(0, 6)" :key="item.id">
        <button
          type="button"
          class="fu-item"
          :aria-label="`${item.companyName} · ${item.type}`"
          @click="emit('navigate', targetPath)"
        >
          <span class="fu-item__info">
            <span class="fu-item__name">{{ item.companyName }}</span>
            <GradeTag v-if="item.grade" :grade="item.grade" />
          </span>
          <span class="fu-item__meta">{{ item.type }} · {{ item.contact }}</span>
        </button>
      </li>
    </ul>
    <button
      v-if="items.length > 6"
      type="button"
      class="btn-text"
      @click="emit('navigate', targetPath)"
    >
      {{ t('dashboard.followupMore', { count: items.length - 6 }) }}
    </button>
    <p class="fu-note">
      <Lock :size="12" aria-hidden="true" />
      {{ t('dashboard.followupApprovalNote') }}
    </p>
  </div>
</template>

<style scoped>
.tab-row { display: flex; gap: 4px; margin-bottom: 10px; flex-wrap: wrap; }
.seg-btn {
  display: flex; align-items: center; gap: 4px;
  padding: 4px 10px; font-size: 13px;
  border: 1px solid var(--pcb-border); border-radius: var(--pcb-radius-sm);
  background: none; cursor: pointer; color: var(--pcb-text);
}
.seg-btn--on { background: var(--pcb-primary); color: #fff; border-color: var(--pcb-primary); }
.seg-btn:focus-visible { outline: 2px solid var(--pcb-primary); outline-offset: 2px; }
.tab-cnt {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 18px; height: 18px; padding: 0 4px; font-size: 11px;
  border-radius: 9px; background: rgba(0,0,0,.1);
}
.tab-cnt--danger { background: var(--pcb-danger); color: #fff; }
.fu-list { list-style: none; margin: 0; padding: 0; }
.fu-item {
  display: flex; flex-direction: column; align-items: flex-start;
  width: 100%; padding: 7px 4px;
  background: none; border: none; cursor: pointer; text-align: left;
  border-radius: var(--pcb-radius-sm); color: var(--pcb-text);
}
.fu-item:hover, .fu-item:focus-visible { background: var(--pcb-bg-hover, #f8fafc); }
.fu-item:focus-visible { outline: 2px solid var(--pcb-primary); outline-offset: 2px; }
.fu-item__info { display: flex; align-items: center; gap: 6px; width: 100%; }
.fu-item__name { flex: 1; font-size: 13px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fu-item__meta { font-size: 12px; color: var(--pcb-text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.btn-text { font-size: 13px; color: var(--pcb-primary); background: none; border: none; cursor: pointer; text-decoration: underline; margin-top: 6px; }
.fu-note { display: flex; align-items: center; gap: 4px; margin: 8px 0 0; font-size: 12px; color: var(--pcb-text-secondary); }
</style>
