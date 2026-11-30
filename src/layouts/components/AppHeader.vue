<template>
  <header class="header">
    <button
      type="button"
      class="icon-btn"
      :aria-label="toggleLabel"
      :title="toggleLabel"
      :aria-expanded="app.layoutMode === 'desktop' ? !app.sidebarCollapsed : app.mobileOpen"
      @click="app.toggleSidebar()"
    >
      <PanelLeft :size="18" aria-hidden="true" />
    </button>

    <AppBreadcrumb class="header__crumbs" />

    <GlobalSearch />

    <el-dropdown trigger="click" placement="bottom-end" @command="onQuick">
      <button type="button" class="icon-btn" :aria-label="t('common.layout.quick')" :title="t('common.layout.quick')">
        <Zap :size="18" aria-hidden="true" />
      </button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item v-for="q in QUICK" :key="q.command" :command="q.command" :disabled="!!q.task">
            <component :is="q.icon" :size="14" aria-hidden="true" />
            <span>
              {{ t(q.labelKey) }}
              <small v-if="q.task" class="soon">{{ t('common.layout.availableIn', { task: q.task }) }}</small>
            </span>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>

    <HeaderNotifications />

    <el-dropdown trigger="click" placement="bottom-end" @command="onLanguage">
      <button type="button" class="icon-btn" :aria-label="t('common.layout.language')" :title="t('common.layout.language')">
        <Languages :size="18" aria-hidden="true" />
      </button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item v-for="l in SUPPORTED_LOCALES" :key="l.value" :command="l.value">
            <Check v-if="app.language === l.value" :size="14" aria-hidden="true" />
            <span v-else class="check-space" aria-hidden="true" />
            <span :lang="l.value">{{ l.label }}</span>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>

    <HeaderUserMenu />
  </header>
</template>

<script setup lang="ts">
/**
 * Header (prototype app.js `mountShell` / `updateShell` / `bindDropdowns`): sidebar toggle,
 * breadcrumb, global search, quick actions, notifications, language, user menu.
 */
import { computed, type Component } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Building2, Check, Languages, Mail, PanelLeft, Search, Upload, Zap } from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import { SUPPORTED_LOCALES, type AppLocale } from '@/i18n'
import AppBreadcrumb from '@/components/common/AppBreadcrumb.vue'
import GlobalSearch from './GlobalSearch.vue'
import HeaderNotifications from './HeaderNotifications.vue'
import HeaderUserMenu from './HeaderUserMenu.vue'

const { t } = useI18n()
const app = useAppStore()
const router = useRouter()

const toggleLabel = computed(() => {
  if (app.layoutMode === 'desktop') {
    return t(app.sidebarCollapsed ? 'common.layout.expandSidebar' : 'common.layout.collapseSidebar')
  }
  return t(app.mobileOpen ? 'common.layout.closeMenu' : 'common.layout.openMenu')
})

interface QuickAction {
  command: string
  labelKey: string
  icon: Component
  /** Task that implements the action; set = disabled with a note until then (no fake buttons). */
  task?: string
}

/** Prototype quick actions; the company form / composer / import dialog arrive in later tasks. */
const QUICK: QuickAction[] = [
  { command: 'company', labelKey: 'common.layout.quickAddCompany', icon: Building2, task: 'T10' },
  { command: 'search', labelKey: 'common.layout.quickGlobalSearch', icon: Search },
  { command: 'email', labelKey: 'common.layout.quickCompose', icon: Mail, task: 'T12' },
  { command: 'import', labelKey: 'common.layout.quickImport', icon: Upload, task: 'T10' }
]

function onQuick(command: string | number | object): void {
  if (command === 'search') void router.push('/lead-generation/search')
}

function isLocale(value: unknown): value is AppLocale {
  return SUPPORTED_LOCALES.some((l) => l.value === value)
}

function onLanguage(command: string | number | object): void {
  if (isLocale(command)) app.setLanguage(command)
}
</script>

<style scoped>
.header {
  position: sticky;
  top: 0;
  z-index: var(--z-header);
  height: var(--header-h);
  background: #fff;
  border-bottom: 1px solid var(--pcb-border);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px 0 16px;
  min-width: 0;
}
.header__crumbs {
  flex: 1;
}
.soon {
  display: block;
  font-size: 11.5px;
  color: var(--pcb-text-secondary);
}
.check-space {
  display: inline-block;
  width: 14px;
}

@media (max-width: 767px) {
  .header {
    padding: 0 8px;
    gap: 4px;
  }
}
</style>
