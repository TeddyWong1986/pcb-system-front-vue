<template>
  <section class="coming-soon" aria-labelledby="coming-soon-title">
    <header class="page-header">
      <h1 id="coming-soon-title" class="page-title">{{ title }}</h1>
      <p class="page-sub">
        <span class="mono">{{ spec?.path ?? route.path }}</span>
        <el-tag type="primary" size="small" effect="light" class="coming-soon__tag">
          {{ t('common.comingSoon.planned', { task: route.meta.task ?? '—' }) }}
        </el-tag>
        <span>{{ t('common.comingSoon.notImplemented') }}</span>
      </p>
    </header>

    <div v-if="spec" class="coming-soon__grid">
      <div class="coming-soon__col">
        <div class="pcb-card coming-soon__card">
          <h2 class="pcb-card-title">{{ t('common.comingSoon.layout') }}</h2>
          <ol class="spec-list">
            <li v-for="(s, i) in spec.sections" :key="i">{{ s }}</li>
          </ol>
        </div>

        <div v-if="spec.tabs?.length" class="pcb-card coming-soon__card">
          <h2 class="pcb-card-title">{{ t('common.comingSoon.tabs') }}</h2>
          <el-tabs v-model="activeTab">
            <el-tab-pane v-for="tab in spec.tabs" :key="tab.name" :label="tab.name" :name="slug(tab.name)">
              <ul class="spec-list">
                <li v-for="(item, i) in tab.items" :key="i">{{ item }}</li>
              </ul>
            </el-tab-pane>
          </el-tabs>
        </div>

        <div v-if="spec.actions.length" class="pcb-card coming-soon__card">
          <h2 class="pcb-card-title">{{ t('common.comingSoon.interactions') }}</h2>
          <ul class="spec-list">
            <li v-for="(a, i) in spec.actions" :key="i">{{ a }}</li>
          </ul>
        </div>
      </div>

      <div class="coming-soon__col">
        <div v-if="spec.api.length" class="pcb-card coming-soon__card">
          <h2 class="pcb-card-title">{{ t('common.comingSoon.api') }}</h2>
          <div class="table-wrap">
            <table class="api-table">
              <caption class="sr-only">{{ t('common.comingSoon.api') }}</caption>
              <thead>
                <tr>
                  <th scope="col">{{ t('common.comingSoon.method') }}</th>
                  <th scope="col">{{ t('common.comingSoon.path') }}</th>
                  <th scope="col">{{ t('common.comingSoon.contract') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(a, i) in spec.api" :key="i">
                  <td class="mono">{{ a.method }}</td>
                  <td class="mono api-table__path">{{ a.path }}</td>
                  <td>
                    <el-tag :type="KIND_TAG[a.kind]" size="small" effect="light">{{ t(`common.comingSoon.kind.${a.kind}`) }}</el-tag>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div v-if="spec.flows.length" class="pcb-card coming-soon__card">
          <h2 class="pcb-card-title">{{ t('common.comingSoon.flows') }}</h2>
          <p class="coming-soon__flows">{{ spec.flows.join(' · ') }}</p>
        </div>

        <div v-if="spec.tbd.length" class="pcb-card coming-soon__card">
          <h2 class="pcb-card-title">{{ t('common.comingSoon.openItems') }}</h2>
          <ul class="spec-list">
            <li v-for="(x, i) in spec.tbd" :key="i">{{ x }}</li>
          </ul>
        </div>

        <div v-if="spec.conflicts.length" class="pcb-card coming-soon__card coming-soon__card--warn">
          <h2 class="pcb-card-title">{{ t('common.comingSoon.conflicts') }}</h2>
          <ul class="spec-list">
            <li v-for="(x, i) in spec.conflicts" :key="i">{{ x }}</li>
          </ul>
        </div>
      </div>
    </div>

    <div v-else class="pcb-card coming-soon__card">{{ t('common.comingSoon.noSpec') }}</div>
  </section>
</template>

<script setup lang="ts">
/**
 * Placeholder for a page that is not implemented yet (VUE-IMPLEMENTATION-TASKS T04; prototype
 * app.js `SpecPage`). Shows the page's spec from UI-PAGE-MAP: layout blocks, tabs (`?tab=` kept in
 * the URL), interactions, API contract, flows, open TBD items and spec conflicts.
 * Each task replaces it with the real view in router/routes.ts.
 */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { pageSpec, type ApiContractKind } from '@/router/page-specs'
import { useQuerySync } from '@/composables/useQuerySync'

const KIND_TAG: Record<ApiContractKind, 'success' | 'warning' | 'danger'> = {
  orig: 'success',
  cand: 'warning',
  tbd: 'danger'
}

const { t } = useI18n()
const route = useRoute()
const spec = computed(() => pageSpec(route.meta.pageKey))
const title = computed(() => (route.meta.titleKey ? t(route.meta.titleKey) : ''))

const slug = (name: string): string => name.toLowerCase().replace(/\s+/g, '-')

const { state } = useQuerySync({ tab: '' })
const activeTab = computed<string>({
  get: () => {
    const tabs = spec.value?.tabs ?? []
    const wanted = tabs.find((x) => slug(x.name) === state.tab)
    return wanted ? slug(wanted.name) : tabs.length ? slug(tabs[0].name) : ''
  },
  set: (value) => {
    const first = spec.value?.tabs?.[0]
    // The first tab is the default: keep the URL clean for it.
    state.tab = first && slug(first.name) === value ? '' : value
  }
})
</script>

<style scoped>
.page-header {
  margin-bottom: var(--sp-4);
}
.page-title {
  font-size: 18px;
  font-weight: 600;
  margin: 0;
}
.page-sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  color: var(--pcb-text-secondary);
  font-size: 13px;
  margin: 4px 0 0;
}
.coming-soon__grid {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  gap: var(--sp-4);
  align-items: start;
}
.coming-soon__col {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  min-width: 0;
}
.coming-soon__card {
  padding: var(--sp-4) var(--sp-5);
  min-width: 0;
}
.coming-soon__card--warn {
  border-color: var(--pcb-dev-border);
}
.coming-soon__card--warn .pcb-card-title {
  color: var(--pcb-dev-text);
}
.coming-soon__card .pcb-card-title {
  margin-bottom: var(--sp-3);
}
.coming-soon__flows {
  margin: 0;
  font-size: 13px;
}
.spec-list {
  margin: 0;
  padding-left: 20px;
  line-height: 1.6;
  font-size: 13.5px;
  overflow-wrap: anywhere;
}
.table-wrap {
  overflow-x: auto;
}
.api-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}
.api-table th,
.api-table td {
  text-align: left;
  padding: 6px 8px;
  border-bottom: 1px solid var(--pcb-border);
  vertical-align: top;
}
.api-table th {
  color: var(--pcb-text-secondary);
  font-weight: 600;
}
.api-table__path {
  overflow-wrap: anywhere;
}

@media (max-width: 1100px) {
  .coming-soon__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
