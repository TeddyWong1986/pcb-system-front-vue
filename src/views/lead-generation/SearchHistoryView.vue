<template>
  <div class="sh">
    <PageHeader :title="t('leadgen.history.title')" :subtitle="t('leadgen.history.subtitle')">
      <template #actions>
        <el-button type="primary" @click="go('/lead-generation/search')">
          <Search :size="14" aria-hidden="true" /> {{ t('leadgen.history.newSearch') }}
        </el-button>
      </template>
    </PageHeader>

    <section class="card">
      <div class="card-body">
        <FilterPanel v-model="filterValues" :fields="fields" :label="t('leadgen.history.filters')" @search="applyFilters" />
        <DataTable
          :table="table"
          :columns="columns"
          :caption="t('leadgen.history.title')"
          :empty-text="t('leadgen.history.empty')"
          row-key="id"
        >
          <template #cell-id="{ row }">
            <RouterLink class="mono" :to="`/lead-generation/search?search=${row.id}`">{{ row.id }}</RouterLink>
          </template>
          <template #cell-keyword="{ row }">
            <div class="kw">{{ row.keyword }}</div>
            <div class="muted small">{{ [row.region, row.industry, row.product].filter(Boolean).join(' · ') || '—' }}</div>
          </template>
          <template #cell-countryCode="{ row }">
            {{ row.countryName }} <span class="muted small">{{ row.countryCode }}</span>
          </template>
          <template #cell-sources="{ row }">
            <div class="src-list">
              <span v-for="s in row.sources" :key="s" class="src-tag"><component :is="iconOf(s)" :size="12" aria-hidden="true" /> {{ sourceName(s) }}</span>
            </div>
          </template>
          <template #cell-createdAt="{ row }">{{ fmtDateTime(row.createdAt) }}</template>
          <template #cell-resultCount="{ row }"><b>{{ fmtNumber(row.resultCount) }}</b></template>
          <template #cell-status="{ row }">
            <StatusTag :value="row.status" :options="CRAWL_STATUS_OPTIONS" />
          </template>
          <template #cell-actions="{ row }">
            <el-button link size="small" :title="t('leadgen.history.resultsTitle')" @click="go(`/lead-generation/search?search=${row.id}`)">
              {{ t('leadgen.history.results') }}
            </el-button>
            <el-button link size="small" type="primary" :title="t('leadgen.history.rerunTitle')" @click="rerun(row)">
              {{ t('leadgen.history.rerun') }}
            </el-button>
            <el-button link size="small" :title="t('leadgen.history.editRerunTitle')" @click="go(`/lead-generation/search?rerun=${row.id}`)">
              {{ t('leadgen.history.editRerun') }}
            </el-button>
            <el-button link size="small" :title="t('leadgen.history.tasksTitle')" @click="go(`/lead-generation/tasks?search=${row.id}`)">
              {{ t('leadgen.history.tasks') }}
            </el-button>
          </template>
        </DataTable>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
/**
 * Search History (T08; prototype pages-leadgen.js `searchHistory`): every search keeps its
 * criteria, tasks and results. Re-run creates a NEW search with new tasks (the original stays
 * unchanged); Edit & re-run only pre-fills the Global Search form. Filters live in the URL.
 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Search } from 'lucide-vue-next'
import { Building2, CalendarDays, FileText, Link, Users } from 'lucide-vue-next'
import type { Component } from 'vue'
import PageHeader from '@/components/common/PageHeader.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import DataTable from '@/components/common/DataTable.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { useTable, type UseTable } from '@/composables/useTable'
import { useQuerySync } from '@/composables/useQuerySync'
import { leadgenApi } from '@/api/modules/leadgen'
import { errMsg, idem } from '@/components/leadgen/helpers'
import { confirmDialog } from '@/composables/useConfirm'
import { COUNTRY_OPTIONS, CRAWL_STATUS_OPTIONS, SOURCE_TYPE_OPTIONS } from '@/utils/constants'
import { fmtDateTime, fmtNumber } from '@/utils/format'
import type { TableColumn, FilterField, FilterValues } from '@/components/common/types'
import type { SearchSummary } from '@/types'

const { t } = useI18n()
const router = useRouter()
function go(path: string): void {
  void router.push(path)
}

const { state } = useQuerySync({ keyword: '', country: '', source: '', status: '' })

const fields: FilterField[] = [
  { key: 'keyword', label: t('leadgen.history.fKeyword'), placeholder: t('leadgen.history.fKeywordHint') },
  { key: 'country', label: t('leadgen.history.country'), type: 'select', options: COUNTRY_OPTIONS.map((c) => ({ value: c.code, label: c.name })) },
  {
    key: 'source',
    label: t('leadgen.searchStatus.source'),
    type: 'select',
    options: SOURCE_TYPE_OPTIONS.filter((o) => ['GOOGLE', 'CUSTOMS', 'LINKEDIN', 'WEBSITE', 'B2B', 'EXHIBITION'].includes(o.value)).map((o) => ({ value: o.value, label: t(o.labelKey) }))
  },
  {
    key: 'status',
    label: t('leadgen.history.fStatus'),
    type: 'select',
    options: (['RUNNING', 'COMPLETED', 'PARTIAL_SUCCESS', 'FAILED', 'CANCELLED'] as const).map((s) => ({ value: s, label: t(`common.enums.crawlStatus.${s}`) }))
  }
]
const filterValues = ref<FilterValues>({})

const table: UseTable<SearchSummary> = useTable((query) => leadgenApi.listSearchHistory(query), {
  params: nonEmpty(state)
})

function nonEmpty(state: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(state)) if (v !== '') out[k] = v
  return out
}

function applyFilters(values: FilterValues): void {
  Object.assign(state, values)
}

// URL → table (also covers back / forward while the page is cached under keep-alive).
watch(state, (v) => void table.query(nonEmpty(v)))

const columns: TableColumn[] = [
  { key: 'id', label: t('leadgen.history.colId'), sortable: true, nowrap: true },
  { key: 'keyword', label: t('leadgen.history.colKeyword'), sortable: true },
  { key: 'countryCode', label: t('leadgen.history.country'), sortable: true, nowrap: true },
  { key: 'sources', label: t('leadgen.searchStatus.source') },
  { key: 'createdAt', label: t('leadgen.history.colTime'), sortable: true, nowrap: true },
  { key: 'resultCount', label: t('leadgen.history.colResults'), sortable: true },
  { key: 'status', label: t('leadgen.searchStatus.status') },
  { key: 'actions', label: t('leadgen.common.actions'), align: 'right' }
]

const ICONS: Record<string, Component> = {
  GOOGLE: Search,
  CUSTOMS: FileText,
  LINKEDIN: Users,
  WEBSITE: Link,
  B2B: Building2,
  EXHIBITION: CalendarDays
}
const iconOf = (id: string): Component => ICONS[id] ?? Search

function sourceName(id: string): string {
  return t(`common.enums.sourceType.${id}`)
}

async function rerun(row: SearchSummary): Promise<void> {
  const okToGo = await confirmDialog({
    title: t('leadgen.history.rerunConfirmTitle', { id: row.id }),
    message: t('leadgen.history.rerunConfirmMessage', { keyword: row.keyword, country: row.countryName }),
    detail: t('leadgen.history.rerunConfirmDetail', { sources: row.sources.map(sourceName).join(', ') }),
    confirmText: t('leadgen.history.rerun')
  })
  if (!okToGo) return
  try {
    const data = await leadgenApi.createSearch({
      keyword: row.keyword,
      country: row.countryCode,
      region: row.region,
      industry: row.industry,
      product: row.product,
      companyType: row.companyType,
      limit: row.limit,
      sources: row.sources,
      filters: row.filters,
      idempotencyKey: idem()
    })
    void ElMessage.success(t('leadgen.history.rerunToast', { id: data.search.id, from: row.id }))
    void router.push(`/lead-generation/search?search=${data.search.id}`)
  } catch (e) {
    const details = errMsg(e)
    void ElMessage.error(details)
  }
}
</script>

<style scoped>
.sh {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: hidden;
}
.card {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  overflow: hidden;
}
.card-body {
  padding: 16px 20px 20px;
}
.kw {
  font-weight: 500;
}
.src-list {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.src-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12.5px;
  color: var(--pcb-primary);
}
.muted {
  color: var(--pcb-text-secondary);
}
.small {
  font-size: 12px;
}
</style>
