<template>
  <div class="pager">
    <el-pagination
      :current-page="page"
      :page-size="size"
      :page-sizes="sizes"
      :total="total"
      :layout="layout"
      :pager-count="5"
      background
      size="small"
      @update:current-page="onPage"
      @update:page-size="onSize"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * Pagination (prototype `UI.pagination`): total, page size 10 / 20 / 50, prev / pages / next.
 * Changing the page size goes back to page 1. Narrow screens drop the page-size selector.
 */
import { computed } from 'vue'
import { useAppStore } from '@/stores/app'

const props = withDefaults(
  defineProps<{
    total: number
    page: number
    size: number
    sizes?: number[]
  }>(),
  { sizes: () => [10, 20, 50] }
)
const emit = defineEmits<{ change: [page: number, size: number] }>()
const app = useAppStore()

const layout = computed(() => (app.layoutMode === 'mobile' ? 'total, prev, pager, next' : 'total, sizes, prev, pager, next'))

function onPage(page: number): void {
  if (page !== props.page) emit('change', page, props.size)
}

function onSize(size: number): void {
  if (size !== props.size) emit('change', 1, size)
}
</script>

<style scoped>
.pager {
  display: flex;
  justify-content: flex-end;
  padding-top: 12px;
  min-width: 0;
  overflow-x: auto;
}
</style>
