<template>
  <div class="datatable">
    <div v-if="selectable && table.selected.length" class="bulkbar" role="region" :aria-label="t('common.ui.selectedCount', { count: table.selected.length })">
      <b>{{ t('common.ui.selectedCount', { count: table.selected.length }) }}</b>
      <span class="bulkbar__sp" />
      <slot name="bulk" :selected="table.selected" :clear="table.clearSelection" />
      <el-button text size="small" @click="table.clearSelection()">{{ t('common.ui.clearSelection') }}</el-button>
    </div>

    <div v-if="table.stale && table.rows.length" class="stale" role="alert">
      <TriangleAlert :size="14" aria-hidden="true" />
      <span class="stale__text">{{ t('common.ui.stale', { message: errorText(table.stale) }) }}</span>
      <el-button size="small" @click="table.load()">{{ t('common.ui.retry') }}</el-button>
    </div>

    <LoadingState v-if="table.loading" :rows="6" />
    <ErrorState v-else-if="table.error" :error="table.error" @retry="table.load()" />
    <template v-else-if="!table.rows.length">
      <EmptyState :title="emptyText ?? t('common.ui.emptyFiltered')" :description="emptyHint ?? t('common.ui.emptyHint')" />
    </template>
    <div v-else class="table-wrap" tabindex="0" :aria-label="caption ?? t('common.ui.tableRegion')">
      <table class="dt" :aria-busy="table.refreshing">
        <caption v-if="caption" class="sr-only">{{ caption }}</caption>
        <thead>
          <tr>
            <th v-if="selectable" class="dt__check" scope="col">
              <input
                type="checkbox"
                :checked="allOnPage"
                :indeterminate="someOnPage && !allOnPage"
                :aria-label="t('common.ui.selectPage')"
                @change="onTogglePage"
              />
            </th>
            <th
              v-for="c in columns"
              :key="c.key"
              scope="col"
              :style="{ width: c.width, textAlign: c.align }"
              :aria-sort="c.sortable ? ariaSort(c.key) : undefined"
            >
              <button
                v-if="c.sortable"
                type="button"
                class="dt__sort"
                :aria-label="t('common.ui.sortBy', { column: c.label })"
                @click="table.toggleSort(c.key)"
              >
                {{ c.label }}
                <ChevronUp v-if="table.sortOf(c.key) === 'asc'" :size="12" aria-hidden="true" />
                <ChevronDown v-else-if="table.sortOf(c.key) === 'desc'" :size="12" aria-hidden="true" />
                <ChevronsUpDown v-else :size="12" aria-hidden="true" class="dt__sort-idle" />
              </button>
              <template v-else>{{ c.label }}</template>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in table.rows" :key="keyOf(row)" :class="{ 'dt__row--selected': table.isSelected(keyOf(row)) }">
            <td v-if="selectable" class="dt__check">
              <input
                type="checkbox"
                :checked="table.isSelected(keyOf(row))"
                :aria-label="t('common.ui.selectRow', { key: keyOf(row) })"
                @change="table.toggleRow(keyOf(row))"
              />
            </td>
            <td v-for="c in columns" :key="c.key" :class="{ 'dt__nowrap': c.nowrap }" :style="{ textAlign: c.align }">
              <slot :name="`cell-${c.key}`" :row="row" :value="valueOf(row, c.key)">{{ display(valueOf(row, c.key)) }}</slot>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppPagination
      v-if="!table.loading && !table.error && table.total > 0"
      :total="table.total"
      :page="table.page"
      :size="table.size"
      :sizes="pageSizes"
      @change="onPageChange"
    />
  </div>
</template>

<script setup lang="ts" generic="T extends object">
/**
 * Data table over a useTable() state (prototype `UI.dataTable`): server-side paging / sorting,
 * multi-select with a bulk bar, Loading / Empty / Error (Retry) states, stale-data warning after a
 * failed silent refresh. Sortable headers are buttons (Tab + Enter / Space) with aria-sort.
 * Cells render text by default ("—" for empty); use the `cell-<key>` slot for custom content.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, ChevronUp, ChevronsUpDown, TriangleAlert } from 'lucide-vue-next'
import type { ApiError } from '@/api/errors'
import type { RowKey, UseTable } from '@/composables/useTable'
import { DASH } from '@/utils/format'
import AppPagination from './AppPagination.vue'
import EmptyState from './EmptyState.vue'
import ErrorState from './ErrorState.vue'
import LoadingState from './LoadingState.vue'
import type { TableColumn } from './types'

const props = withDefaults(
  defineProps<{
    table: UseTable<T>
    columns: TableColumn[]
    rowKey?: string
    selectable?: boolean
    emptyText?: string
    emptyHint?: string
    /** Accessible table name (screen readers). */
    caption?: string
    pageSizes?: number[]
  }>(),
  { rowKey: 'id', selectable: false, emptyText: undefined, emptyHint: undefined, caption: undefined, pageSizes: () => [10, 20, 50] }
)

const { t } = useI18n()

function valueOf(row: T, key: string): unknown {
  return (row as unknown as Record<string, unknown>)[key]
}

function keyOf(row: T): RowKey {
  const k = valueOf(row, props.rowKey)
  return typeof k === 'number' || typeof k === 'string' ? k : String(k)
}

function display(v: unknown): string {
  if (v === null || v === undefined || v === '') return DASH
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}

function errorText(e: ApiError): string {
  return e.code > 0 ? `[${e.code}] ${e.message}` : e.message
}

function ariaSort(key: string): 'ascending' | 'descending' | 'none' {
  const s = props.table.sortOf(key)
  return s === 'asc' ? 'ascending' : s === 'desc' ? 'descending' : 'none'
}

const pageKeys = computed(() => props.table.rows.map(keyOf))
const allOnPage = computed(() => pageKeys.value.length > 0 && pageKeys.value.every((k) => props.table.isSelected(k)))
const someOnPage = computed(() => pageKeys.value.some((k) => props.table.isSelected(k)))

function onTogglePage(e: Event): void {
  const checked = e.target instanceof HTMLInputElement ? e.target.checked : !allOnPage.value
  props.table.setPageSelection(pageKeys.value, checked)
}

function onPageChange(page: number, size: number): void {
  if (size !== props.table.size) void props.table.setSize(size)
  else void props.table.setPage(page)
}
</script>

<style scoped>
.bulkbar {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  padding: 8px 12px;
  background: var(--pcb-primary-50);
  border: 1px solid #bfdbfe;
  border-radius: var(--radius-sm);
  margin-bottom: 8px;
  font-size: 13px;
}
.bulkbar__sp {
  flex: 1;
}
.stale {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 12px;
  margin-bottom: 8px;
  border-radius: var(--radius-sm);
  background: #fffbeb;
  color: #92400e;
  border: 1px solid #fde68a;
  font-size: 12.5px;
}
.stale__text {
  flex: 1;
  min-width: 0;
}
.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius);
  /* Containing block for absolutely positioned helpers (.sr-only inside cells); without it they
     escape the scroll container and widen the page on narrow screens. */
  position: relative;
}
.dt {
  width: 100%;
  border-collapse: collapse;
  font-size: 13.5px;
  background: #fff;
}
.dt th {
  background: #f9fafb;
  text-align: left;
  font-weight: 500;
  color: var(--pcb-text-secondary);
  font-size: 12.5px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--pcb-border);
  white-space: nowrap;
}
.dt td {
  padding: 10px 12px;
  border-bottom: 1px solid #f3f4f6;
  vertical-align: middle;
}
.dt tbody tr:last-child td {
  border-bottom: 0;
}
.dt tbody tr:hover {
  background: #f9fafb;
}
.dt .dt__row--selected {
  background: var(--pcb-primary-50);
}
.dt__check {
  width: 36px;
}
.dt__nowrap {
  white-space: nowrap;
}
.dt__sort {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.dt__sort:hover {
  color: var(--pcb-text);
}
.dt__sort-idle {
  opacity: 0.45;
}
</style>
