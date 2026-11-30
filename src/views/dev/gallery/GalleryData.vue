<template>
  <section class="pcb-card gsec" aria-labelledby="g-data">
    <h2 id="g-data" class="pcb-card-title">{{ t('common.gallery.data') }}</h2>

    <h3 class="gsec__h">FilterPanel</h3>
    <FilterPanel v-model="filters" :fields="fields" @search="onSearch" />

    <h3 class="gsec__h">DataTable · useTable · AppPagination</h3>
    <div class="gsec__row">
      <span id="g-mode">{{ t('common.gallery.tableMode') }}</span>
      <el-radio-group v-model="mode" aria-labelledby="g-mode" @change="table.query({ ...filters })">
        <el-radio-button value="data">{{ t('common.gallery.modeData') }}</el-radio-button>
        <el-radio-button value="empty">{{ t('common.gallery.modeEmpty') }}</el-radio-button>
        <el-radio-button value="error">{{ t('common.gallery.modeError') }}</el-radio-button>
      </el-radio-group>
      <el-button @click="table.reload({ silent: true })">{{ t('common.gallery.silentRefresh') }}</el-button>
    </div>
    <DataTable :table="table" :columns="columns" selectable :caption="t('menu.page.companies')">
      <template #cell-grade="{ row }"><GradeTag :grade="row.grade" /></template>
      <template #cell-status="{ row }"><StatusTag :value="row.status" :options="LEAD_STATUS_OPTIONS" /></template>
      <template #bulk="{ selected, clear }">
        <el-button size="small" @click="clear()">{{ t('common.gallery.selectedValue', { value: selected.length }) }}</el-button>
      </template>
    </DataTable>

    <h3 class="gsec__h">DateRangePicker</h3>
    <DateRangePicker v-model="range" />
    <DateRangePicker v-model="range2" :presets="['7', '30', '90', '365', 'all']" class="gsec__spaced" />
    <p class="gsec__note">{{ JSON.stringify(range) }} · {{ JSON.stringify(range2) }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError } from '@/api/errors'
import { useTable, type TableQuery } from '@/composables/useTable'
import { COUNTRY_OPTIONS, LEAD_STATUSES, LEAD_STATUS_OPTIONS } from '@/utils/constants'
import type { LeadGrade, LeadStatus, PageResult } from '@/types'
import DataTable from '@/components/common/DataTable.vue'
import DateRangePicker from '@/components/common/DateRangePicker.vue'
import FilterPanel from '@/components/common/FilterPanel.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import type { DateRangeValue, FilterField, FilterValues, TableColumn } from '@/components/common/types'

interface DemoRow {
  id: number
  name: string
  country: string
  grade: LeadGrade
  status: LeadStatus
  contacts: number | null
}

const { t } = useI18n()
const GRADES: LeadGrade[] = ['A', 'B', 'C', 'D', 'UNKNOWN']
const ROWS: DemoRow[] = Array.from({ length: 23 }, (_, i) => ({
  id: 2001 + i,
  name: `[DEMO] Gallery Electronics ${String(i + 1).padStart(2, '0')}`,
  country: COUNTRY_OPTIONS[i % 6].code,
  grade: GRADES[i % 5],
  status: LEAD_STATUSES[i % LEAD_STATUSES.length],
  contacts: i % 7 === 0 ? null : i % 4
}))

const fields = computed<FilterField[]>(() => [
  { key: 'keyword', label: t('common.ui.search'), placeholder: '[DEMO]' },
  {
    key: 'country',
    label: t('common.gallery.country'),
    type: 'select',
    options: COUNTRY_OPTIONS.slice(0, 6).map((c) => ({ value: c.code, label: c.name }))
  },
  {
    key: 'status',
    label: t('common.gallery.status'),
    type: 'select',
    options: LEAD_STATUS_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) }))
  }
])
const filters = ref<FilterValues>({})
const mode = ref<'data' | 'empty' | 'error'>('data')

const columns = computed<TableColumn[]>(() => [
  { key: 'name', label: t('menu.page.companies'), sortable: true },
  { key: 'country', label: t('common.gallery.country'), sortable: true, nowrap: true },
  { key: 'grade', label: t('common.gallery.grade') },
  { key: 'status', label: t('common.gallery.status') },
  { key: 'contacts', label: t('menu.page.contacts'), sortable: true, align: 'right' }
])

function fetchDemo(q: TableQuery): Promise<PageResult<DemoRow>> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (mode.value === 'error') {
        reject(new ApiError({ code: 503, message: 'Mock adapter: simulated 503 Service Unavailable' }))
        return
      }
      let rows = mode.value === 'empty' ? [] : ROWS.slice()
      const kw = typeof q.keyword === 'string' ? q.keyword.toLowerCase() : ''
      if (kw) rows = rows.filter((r) => r.name.toLowerCase().includes(kw))
      if (typeof q.country === 'string') rows = rows.filter((r) => r.country === q.country)
      if (typeof q.status === 'string') rows = rows.filter((r) => r.status === q.status)
      if (q.sort) {
        const [key, dir] = q.sort.split(',')
        const sign = dir === 'desc' ? -1 : 1
        rows.sort((a, b) => {
          const x = (a as unknown as Record<string, unknown>)[key]
          const y = (b as unknown as Record<string, unknown>)[key]
          return String(x ?? '').localeCompare(String(y ?? ''), 'en', { numeric: true }) * sign
        })
      }
      resolve({ records: rows.slice((q.page - 1) * q.size, q.page * q.size), total: rows.length, page: q.page, size: q.size })
    }, 300)
  })
}

const table = useTable<DemoRow>(fetchDemo)

function onSearch(values: FilterValues): void {
  void table.query({ ...values })
}

const range = ref<DateRangeValue>({ preset: '30' })
const range2 = ref<DateRangeValue>({ preset: 'all' })
</script>

<style scoped src="./gallery.css"></style>
<style scoped>
.gsec__spaced {
  margin-top: 8px;
}
</style>
