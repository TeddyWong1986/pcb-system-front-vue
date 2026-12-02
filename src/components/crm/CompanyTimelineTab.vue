<template>
  <div class="crm-tab">
    <div class="chips" role="group" :aria-label="t('crm.enum.tab.activityTimeline')">
      <button type="button" class="chip" :class="{ on: category === '' }" @click="pick('')">
        {{ t('crm.timeline.all') }} <b>{{ totalCount }}</b>
      </button>
      <button
        v-for="c in categories"
        :key="c.key"
        type="button"
        class="chip"
        :class="{ on: category === c.key }"
        :disabled="c.count === 0 && category !== c.key"
        @click="pick(c.key)"
      >
        {{ t(`crm.enum.timeline.${c.key}`) }} <b>{{ c.count }}</b>
      </button>
    </div>

    <LoadingState v-if="loading" :rows="7" />
    <ErrorState v-else-if="error" :error="error" @retry="retry" />
    <EmptyState v-else-if="!groups.length" :title="t('crm.timeline.empty')" />
    <div v-else class="tl">
      <section v-for="g in groups" :key="g.day" class="tl__day">
        <h4 class="tl__date">
          {{ g.day }} <span class="small muted">{{ relDay(t, g.at) }}</span>
        </h4>
        <div v-for="e in g.events" :key="`${e.type}-${e.at}-${e.ref?.id ?? e.title}`" class="ev" :class="e.tone ? `ev--${e.tone}` : ''">
          <span class="ev__ic" aria-hidden="true">
            <component :is="TIMELINE_ICONS[e.category]" :size="15" />
          </span>
          <div class="ev__body">
            <div class="ev__title">{{ e.title }}</div>
            <div v-if="e.detail" class="small muted">{{ e.detail }}</div>
            <div class="small muted">{{ fmtDateTime(e.at) }} · {{ t(`crm.enum.timeline.${e.category}`) }}</div>
          </div>
          <el-button v-if="e.ref?.route" link size="small" @click="open(e.ref.route)">
            {{ t('crm.timeline.openRecord') }}
          </el-button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Activity Timeline tab of the company detail (T10; prototype `timelineView`).
 * One merged, newest-first history of discovery, CRM edits, emails, follow-ups, trade evidence,
 * AI runs and sales events. Events are grouped by day; a referenced record can be opened.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { TIMELINE_ICONS, relDay } from './shared'
import { useAsync } from '@/composables/useAsync'
import { companiesApi } from '@/api/modules/companies'
import { fmtDate, fmtDateTime } from '@/utils/format'
import type { CompanyDetail, CompanyTimelineEvent } from '@/types'

const props = defineProps<{ company: CompanyDetail }>()
const { t } = useI18n()
const router = useRouter()

const category = ref('')

const { data, error, loading, run, retry } = useAsync((cat: string) =>
  companiesApi.listTimeline(props.company.id, cat || undefined)
)

const categories = computed(() => data.value?.categories ?? [])
const totalCount = computed(() => categories.value.reduce((s, c) => s + c.count, 0))

interface DayGroup {
  day: string
  at: number
  events: CompanyTimelineEvent[]
}

const groups = computed<DayGroup[]>(() => {
  const out: DayGroup[] = []
  for (const e of data.value?.records ?? []) {
    const day = fmtDate(e.at)
    const last = out[out.length - 1]
    if (last && last.day === day) last.events.push(e)
    else out.push({ day, at: e.at, events: [e] })
  }
  return out
})

function pick(key: string): void {
  category.value = key
  void run(key)
}

function open(route: string): void {
  void router.push(route)
}

void run('')
</script>

<style scoped>
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid var(--pcb-border);
  border-radius: 999px;
  background: #fff;
  color: var(--pcb-text-secondary);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}
.chip b {
  color: var(--pcb-text);
}
.chip.on {
  border-color: var(--pcb-primary);
  background: var(--pcb-primary-50);
  color: var(--pcb-primary);
}
.chip:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.tl {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.tl__date {
  margin: 0 0 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--pcb-text-secondary);
}
.ev {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px solid #f3f4f6;
}
.ev:last-child {
  border-bottom: 0;
}
.ev__ic {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #eff6ff;
  color: var(--pcb-primary);
}
.ev--success .ev__ic {
  background: #dcfce7;
  color: #166534;
}
.ev--warning .ev__ic {
  background: #fef3c7;
  color: #92400e;
}
.ev--danger .ev__ic {
  background: #fee2e2;
  color: #991b1b;
}
.ev__body {
  min-width: 0;
  flex: 1;
}
.ev__title {
  font-weight: 500;
  overflow-wrap: anywhere;
}
</style>
