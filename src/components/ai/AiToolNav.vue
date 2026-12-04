<template>
  <nav class="ai-nav" :aria-label="t('ai.nav.label')">
    <div class="ai-nav__tools">
      <RouterLink
        v-for="tool in tools"
        :key="tool.to"
        :to="tool.to"
        class="ai-nav__tool"
        :aria-current="isActive(tool.to) ? 'page' : undefined"
      >
        <component :is="tool.icon" :size="15" aria-hidden="true" />
        <span>{{ tool.label }}</span>
      </RouterLink>
    </div>
    <div class="ai-nav__runs">
      <span class="ai-nav__runs-title">{{ t('ai.nav.recent') }}</span>
      <p v-if="runs.length === 0" class="ai-nav__empty">{{ t('ai.nav.recentEmpty') }}</p>
      <ul v-else class="ai-nav__list">
        <li v-for="r in runs" :key="r.id">
          <span class="ai-nav__type">{{ r.type.toLowerCase().replace(/_/g, ' ') }}</span>
          <RouterLink
            v-if="r.companyId"
            :to="`/crm/companies/${r.companyId}`"
            class="ai-nav__company"
          >{{ r.companyName }}</RouterLink>
          <span v-else class="ai-nav__company">{{ r.companyName }}</span>
        </li>
      </ul>
    </div>
  </nav>
</template>

<script setup lang="ts">
/**
 * T15: shared AI workspace strip (prototype pages-ai.js shell) — the four tools
 * (aria-current on the active one) and the most recent runs. Rendered at the top
 * of every AI page; the routes stay flat (one URL per tool, like the other modules).
 */
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { FileSearch, Gauge, Mail, Inbox } from 'lucide-vue-next'
import { aiApi } from '@/api/modules/ai'
import { toApiError } from '@/api/errors'
import type { AiRun } from '@/types'

const { t } = useI18n()
const route = useRoute()

const tools = [
  { to: '/ai/company-analysis', label: t('ai.nav.companyAnalysis'), icon: FileSearch },
  { to: '/ai/lead-scoring', label: t('ai.nav.leadScoring'), icon: Gauge },
  { to: '/ai/email-generator', label: t('ai.nav.emailGenerator'), icon: Mail },
  { to: '/ai/reply-analysis', label: t('ai.nav.replyAnalysis'), icon: Inbox }
]

const runs = ref<AiRun[]>([])

function isActive(to: string): boolean {
  return route.path === to
}

onMounted(async () => {
  try {
    const page = await aiApi.listRuns({ size: 8 })
    runs.value = page.records
  } catch (e: unknown) {
    // The runs strip is auxiliary — a failure leaves it empty, never blocks the page.
    void toApiError(e)
    runs.value = []
  }
})
</script>

<style scoped>
.ai-nav {
  display: flex;
  gap: 16px;
  align-items: flex-start;
  flex-wrap: wrap;
  margin-bottom: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  padding: 10px 12px;
  background: var(--el-fill-color-lighter);
}
.ai-nav__tools {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.ai-nav__tool {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 6px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  text-decoration: none;
}
.ai-nav__tool:hover {
  background: var(--el-fill-color);
}
.ai-nav__tool[aria-current='page'] {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}
.ai-nav__runs {
  margin-left: auto;
  min-width: 200px;
  max-width: 380px;
  font-size: 12px;
}
.ai-nav__runs-title {
  display: block;
  color: var(--el-text-color-secondary);
  margin-bottom: 4px;
}
.ai-nav__empty {
  margin: 0;
  color: var(--el-text-color-secondary);
}
.ai-nav__list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 2px;
}
.ai-nav__list li {
  display: flex;
  gap: 8px;
  align-items: baseline;
  min-width: 0;
}
.ai-nav__type {
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
}
.ai-nav__company {
  color: var(--el-text-color-regular);
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ai-nav__company:hover {
  color: var(--el-color-primary);
}
@media (max-width: 900px) {
  .ai-nav__runs {
    margin-left: 0;
    max-width: none;
  }
}
</style>
