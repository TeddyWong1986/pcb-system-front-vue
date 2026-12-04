<template>
  <nav class="settings-nav" :aria-label="t('settings.nav.label')">
    <RouterLink
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      class="settings-nav__item"
      :aria-current="isActive(item.to) ? 'page' : undefined"
    >
      <component :is="item.icon" :size="15" aria-hidden="true" />
      <span>{{ t(item.labelKey) }}</span>
    </RouterLink>
  </nav>
</template>

<script setup lang="ts">
/**
 * T18: shared settings strip (prototype pages-settings.js `settingsNav`) — the five sections
 * with `aria-current="page"` on the active one. Rendered at the top of every settings page.
 */
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { Mail, Sparkles, KeyRound, CalendarClock, DatabaseBackup } from 'lucide-vue-next'

const { t } = useI18n()
const route = useRoute()

const items = [
  { to: '/settings/mail', labelKey: 'settings.nav.smtpImap', icon: Mail },
  { to: '/settings/ai', labelKey: 'settings.nav.aiConfig', icon: Sparkles },
  { to: '/settings/api-keys', labelKey: 'settings.nav.apiKeys', icon: KeyRound },
  { to: '/settings/followup', labelKey: 'settings.nav.followupSettings', icon: CalendarClock },
  { to: '/settings/backup', labelKey: 'settings.nav.backup', icon: DatabaseBackup }
]

function isActive(to: string): boolean {
  return route.path === to
}
</script>

<style scoped>
.settings-nav {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  padding: 8px 10px;
  background: var(--el-fill-color-lighter);
}
.settings-nav__item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 6px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  text-decoration: none;
}
.settings-nav__item:hover {
  background: var(--el-fill-color);
}
.settings-nav__item[aria-current='page'] {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}
</style>
