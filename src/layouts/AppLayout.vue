<template>
  <div
    class="app-shell"
    :class="[`app-shell--${app.layoutMode}`, { 'app-shell--rail': app.sidebarRail, 'app-shell--open': app.mobileOpen }]"
    :style="{ '--content-offset': `${app.contentOffset}px` }"
  >
    <a class="skip-link" href="#main-content">{{ t('common.layout.skipToContent') }}</a>
    <AppSidebar />
    <div
      v-if="app.mobileOpen && app.layoutMode !== 'desktop'"
      class="app-shell__backdrop"
      aria-hidden="true"
      @click="app.closeMobile()"
    />
    <div class="app-shell__main">
      <AppHeader />
      <DevBanner />
      <main id="main-content" class="app-shell__content" tabindex="-1">
        <router-view v-slot="{ Component, route }">
          <keep-alive :max="10">
            <component :is="Component" v-if="Component && route.meta.keepAlive" :key="String(route.name ?? route.path)" />
          </keep-alive>
          <component :is="Component" v-if="Component && !route.meta.keepAlive" :key="route.fullPath" />
        </router-view>
      </main>
      <EmailComposer />
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * App shell (prototype app.js `mountShell`): sidebar + header + dev banner + content.
 * <keep-alive :max="10"> caches list pages only (`meta.keepAlive`); detail pages re-mount per URL.
 */
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAppStore } from '@/stores/app'
import AppSidebar from './components/AppSidebar.vue'
import AppHeader from './components/AppHeader.vue'
import DevBanner from './components/DevBanner.vue'
import EmailComposer from '@/components/email/EmailComposer.vue'

const { t } = useI18n()
const app = useAppStore()
const route = useRoute()

function onResize(): void {
  app.setViewportWidth(window.innerWidth)
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && app.mobileOpen) app.closeMobile()
}

// Navigating closes the tablet overlay / mobile drawer.
watch(
  () => route.fullPath,
  () => app.closeMobile()
)

onMounted(() => {
  onResize()
  window.addEventListener('resize', onResize)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.app-shell {
  min-height: 100vh;
  display: flex;
}

.app-shell__main {
  flex: 1;
  min-width: 0;
  margin-left: var(--content-offset);
  transition: margin-left 0.2s;
  display: flex;
  flex-direction: column;
}

.app-shell__content {
  padding: var(--sp-4);
  min-width: 0;
  outline: none;
}

.app-shell__backdrop {
  position: fixed;
  inset: 0;
  background: rgba(17, 24, 39, 0.45);
  z-index: var(--z-backdrop);
}

.app-shell--tablet .app-shell__backdrop {
  background: transparent;
}

.skip-link {
  position: absolute;
  left: 8px;
  top: -40px;
  z-index: 100;
  padding: 6px 12px;
  background: var(--pcb-primary);
  color: #fff;
  border-radius: var(--radius-sm);
}

.skip-link:focus {
  top: 8px;
}
</style>
