<template>
  <section class="page">
    <header class="page__head">
      <div>
        <h1 class="page__title">{{ t('email.inbox.title') }}</h1>
        <p class="page__sub">{{ t('email.inbox.subtitle') }}</p>
      </div>
      <el-button type="primary" :loading="syncing" @click="sync">
        <RefreshCw :size="16" aria-hidden="true" class="btn-icon" />{{ t('email.inbox.sync') }}
      </el-button>
    </header>

    <StatusBar v-model="filter" :items="pills" :label="t('email.inbox.title')" @change="onFilter" />
    <el-input v-model="keyword" :placeholder="t('email.inbox.searchPh')" clearable class="page__search" @keyup.enter="onSearch" @clear="onSearch" />

    <div class="inbox">
      <div class="inbox__list">
        <LoadingState v-if="table.loading" :rows="5" />
        <ErrorState v-else-if="table.error" :error="table.error" @retry="table.load()" />
        <EmptyState v-else-if="!table.rows.length" :title="t('email.inbox.empty')" :description="t('email.inbox.emptyHint')" />
        <ul v-else class="mail">
          <li v-for="m in table.rows" :key="m.id">
            <button
              type="button"
              class="mail__row"
              :class="{ 'mail__row--on': m.id === selectedId, 'mail__row--unread': !m.isRead }"
              @click="select(m.id)"
            >
              <span class="mail__top">
                <b class="mail__from">{{ m.fromName || m.fromEmail }}</b>
                <time class="mail__at">{{ shortDate(m.at) }}</time>
              </span>
              <span class="mail__subject">{{ m.subject }}</span>
              <span class="mail__preview">{{ m.preview }}</span>
              <span class="mail__tags">
                <StatusTag v-if="m.kind !== 'REPLY'" :value="m.kind" />
                <span v-if="m.association === 'UNMATCHED'" class="tag tag--warn">{{ t('email.inbox.filterUnmatched') }}</span>
                <span v-else-if="m.companyName" class="tag">{{ m.companyName }}</span>
                <span v-if="m.kind === 'REPLY' && !m.handled" class="tag tag--warn">{{ t('email.inbox.filterUnhandled') }}</span>
              </span>
            </button>
          </li>
        </ul>
        <AppPagination
          v-if="table.total > 0"
          :total="table.total"
          :page="table.page"
          :size="table.size"
          :sizes="[20, 50]"
          @change="onPage"
        />
      </div>

      <InboxMessagePanel :mail-id="selectedId" @changed="onPanelChanged" />
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * T13 Inbox (prototype pages-email.js `inbox`): IMAP sync + matched replies + manual association.
 * Auto-replies / bounces are visible but never counted as replies. Nothing is auto-answered.
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { RefreshCw } from 'lucide-vue-next'
import StatusBar from '@/components/common/StatusBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import AppPagination from '@/components/common/AppPagination.vue'
import InboxMessagePanel from '@/components/email/InboxMessagePanel.vue'
import { useTable } from '@/composables/useTable'
import { emailApi } from '@/api/modules/email'
import { toApiError } from '@/api/errors'
import { fmtDate } from '@/utils/format'
import type { InboxMessage, InboxStats } from '@/types'
import type { StatusBarItem } from '@/components/common/types'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const stats = ref<InboxStats | null>(null)
const filter = ref('ALL')
const keyword = ref('')
const selectedId = ref<string | null>(null)
const syncing = ref(false)

const table = useTable<InboxMessage>(
  async (q) => {
    const page = await emailApi.listInbox(q)
    stats.value = page.stats
    return page
  },
  { size: 20, sort: 'at,desc' },
)

const pills = computed<StatusBarItem[]>(() => [
  { value: 'ALL', label: t('email.inbox.filterAll'), count: stats.value?.all },
  { value: 'UNHANDLED', label: t('email.inbox.filterUnhandled'), count: stats.value?.unhandled },
  { value: 'UNMATCHED', label: t('email.inbox.filterUnmatched'), count: stats.value?.unmatched },
  { value: 'UNREAD', label: t('email.inbox.filterUnread'), count: stats.value?.unread },
  { value: 'SYSTEM', label: t('email.inbox.filterSystem'), count: stats.value?.system },
])

function shortDate(at: number): string {
  const s = fmtDate(at)
  return s.length > 16 ? s.slice(5, 16) : s
}
function onFilter(v: string): void {
  filter.value = v
  void table.query({ filter: v, keyword: keyword.value })
}
function onSearch(): void {
  void table.query({ filter: filter.value, keyword: keyword.value })
}
function onPage(page: number, size: number): void {
  if (size !== table.size) void table.setSize(size)
  else void table.setPage(page)
}
function select(id: string): void {
  selectedId.value = id
  void router.replace({ query: { ...route.query, message: String(id) } })
  void table.reload({ silent: true })
}
function onPanelChanged(): void {
  void table.reload({ silent: true })
}

async function waitTask(id: number): Promise<{ found: number; new: number; matched: number }> {
  for (let i = 0; i < 40; i += 1) {
    const s = await emailApi.getSyncTask(id)
    if (s.status !== 'RUNNING') return { found: s.found, new: s.new, matched: s.matched }
    await new Promise((r) => setTimeout(r, 250))
  }
  return { found: 0, new: 0, matched: 0 }
}
async function sync(): Promise<void> {
  syncing.value = true
  try {
    const tasks = await emailApi.syncInbox()
    if (!tasks.length) {
      ElMessage.info(t('email.inbox.syncNone'))
      return
    }
    ElMessage.info(t('email.inbox.syncStarted', { n: tasks.length }))
    const results = await Promise.all(tasks.map((x) => waitTask(x.id)))
    const total = results.reduce((a, r) => ({ n: a.n + r.new, m: a.m + r.matched }), { n: 0, m: 0 })
    if (total.n) ElMessage.success(t('email.inbox.syncResult', { n: total.n, matched: total.m }))
    else ElMessage.info(t('email.inbox.syncNone'))
    await table.reload()
    if (!selectedId.value && table.rows.length) await select(table.rows[0].id)
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  } finally {
    syncing.value = false
  }
}

onMounted(async () => {
  await table.load()
  const q = String(route.query.message ?? '')
  if (q) selectedId.value = q
  else if (table.rows.length) selectedId.value = table.rows[0].id
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px 28px;
}
.page__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.page__title {
  margin: 0;
  font-size: 20px;
}
.page__sub {
  margin: 4px 0 0;
  color: var(--text-3);
  font-size: 13px;
  max-width: 900px;
}
.btn-icon {
  margin-right: 4px;
}
.page__search {
  max-width: 360px;
}
.inbox {
  display: grid;
  grid-template-columns: minmax(300px, 380px) minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}
.inbox__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: #fff;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius);
  padding: 8px;
  max-height: calc(100vh - 260px);
  overflow: auto;
}
.mail {
  list-style: none;
  margin: 0;
  padding: 0;
}
.mail__row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  text-align: left;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  padding: 10px;
  background: none;
  cursor: pointer;
  font: inherit;
}
.mail__row:hover {
  background: #f9fafb;
}
.mail__row--on {
  border-color: #bfdbfe;
  background: var(--pcb-primary-50);
}
.mail__row--unread .mail__subject {
  font-weight: 600;
}
.mail__top {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
}
.mail__from {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mail__at {
  color: var(--text-3);
  flex: none;
}
.mail__subject {
  font-size: 13px;
}
.mail__preview {
  font-size: 12px;
  color: var(--text-3);
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.mail__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.tag {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
  background: #f3f4f6;
  color: #4b5563;
}
.tag--warn {
  background: #fffbeb;
  color: #b45309;
}
@media (max-width: 900px) {
  .inbox {
    grid-template-columns: 1fr;
  }
  .inbox__list {
    max-height: 40vh;
  }
}
</style>
