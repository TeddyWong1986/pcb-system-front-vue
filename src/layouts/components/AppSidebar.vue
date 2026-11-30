<template>
  <aside
    class="sidebar"
    :class="{ 'sidebar--rail': app.sidebarRail, 'sidebar--mobile': app.layoutMode === 'mobile', 'sidebar--open': app.mobileOpen }"
    :aria-label="t('common.layout.mainNav')"
  >
    <div class="sidebar__logo">
      <span class="sidebar__mark" aria-hidden="true"><Workflow :size="18" /></span>
      <span class="sidebar__brand">
        {{ t('common.appName') }}
        <small>{{ t('common.layout.brandTag') }}</small>
      </span>
    </div>

    <nav class="sidebar__menu">
      <template v-for="g in MENU" :key="g.key">
        <RouterLink
          v-if="g.path"
          :to="g.path"
          class="menu-item"
          :class="{ active: activeKey === g.key }"
          :aria-current="activeKey === g.key ? 'page' : undefined"
          :aria-label="app.sidebarRail ? t(g.titleKey) : undefined"
          :title="app.sidebarRail ? t(g.titleKey) : undefined"
        >
          <component :is="g.icon" :size="18" aria-hidden="true" />
          <span class="menu-item__label">{{ t(g.titleKey) }}</span>
        </RouterLink>

        <template v-else>
          <button
            :id="`menu-group-${g.key}`"
            type="button"
            class="menu-item"
            :class="{ 'parent-active': activeGroup === g.key, open: !app.sidebarRail && app.isGroupOpen(g.key) }"
            :aria-expanded="app.sidebarRail ? flyout?.key === g.key : app.isGroupOpen(g.key)"
            :aria-controls="app.sidebarRail ? `menu-flyout-${g.key}` : `menu-sub-${g.key}`"
            :aria-label="app.sidebarRail ? t(g.titleKey) : undefined"
            :title="app.sidebarRail ? t(g.titleKey) : undefined"
            @click="onGroupClick(g, $event)"
            @mouseenter="onGroupEnter(g, $event)"
            @mouseleave="scheduleFlyoutClose"
          >
            <component :is="g.icon" :size="18" aria-hidden="true" />
            <span class="menu-item__label">{{ t(g.titleKey) }}</span>
            <ChevronRight class="menu-item__chev" :size="14" aria-hidden="true" />
          </button>
          <ul v-show="!app.sidebarRail && app.isGroupOpen(g.key)" :id="`menu-sub-${g.key}`" class="submenu">
            <li v-for="c in g.children" :key="c.key">
              <RouterLink
                :to="c.path"
                class="menu-item"
                :class="{ active: activeKey === c.key }"
                :aria-current="activeKey === c.key ? 'page' : undefined"
              >
                <span class="menu-item__label">{{ t(c.titleKey) }}</span>
              </RouterLink>
            </li>
          </ul>
        </template>
      </template>
    </nav>

    <div class="sidebar__foot">{{ t('common.layout.sidebarFoot') }}</div>

    <div
      v-if="flyout && app.sidebarRail"
      :id="`menu-flyout-${flyout.key}`"
      ref="flyoutEl"
      class="flyout"
      role="group"
      :aria-labelledby="`menu-group-${flyout.key}`"
      :style="{ top: `${flyout.top}px` }"
      @mouseenter="cancelFlyoutClose"
      @mouseleave="scheduleFlyoutClose"
      @keydown.esc.stop="closeFlyout(true)"
    >
      <div class="flyout__label">{{ t(flyout.titleKey) }}</div>
      <RouterLink
        v-for="c in flyout.children"
        :key="c.key"
        :to="c.path"
        class="menu-item"
        :class="{ active: activeKey === c.key }"
        :aria-current="activeKey === c.key ? 'page' : undefined"
        @click="closeFlyout(false)"
      >
        <span class="menu-item__label">{{ t(c.titleKey) }}</span>
      </RouterLink>
    </div>
  </aside>
</template>

<script setup lang="ts">
/**
 * Sidebar (prototype app.js `buildMenu` / `showFlyout` / `updateShell`): 10 entries, two levels,
 * active highlight, parent auto-expand, expanded groups and collapse state persisted (app store).
 * Rail mode (collapsed, or forced below 1024px): hovering / clicking a group opens a flyout.
 * Below 768px the sidebar is an off-canvas drawer (backdrop + Esc handled by AppLayout).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Workflow } from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import { MENU, activeMenuKey, groupOfPage, type MenuGroup, type MenuLeaf } from '@/router/menu'

const { t } = useI18n()
const app = useAppStore()
const route = useRoute()

const activeKey = computed(() => activeMenuKey(route.path))
const activeGroup = computed(() => groupOfPage(activeKey.value))

// Parent of the current page opens automatically (prototype updateShell).
watch(
  activeGroup,
  (g) => {
    if (g) app.openGroup(g)
  },
  { immediate: true }
)

// ---------- Flyout (rail mode) ----------
interface FlyoutState {
  key: string
  titleKey: string
  top: number
  children: MenuLeaf[]
  trigger: HTMLElement
}

const flyout = ref<FlyoutState | null>(null)
const flyoutEl = ref<HTMLElement | null>(null)
let closeTimer: ReturnType<typeof setTimeout> | null = null

function openFlyout(g: MenuGroup, trigger: HTMLElement): void {
  cancelFlyoutClose()
  flyout.value = {
    key: g.key,
    titleKey: g.titleKey,
    top: trigger.getBoundingClientRect().top,
    children: g.children ?? [],
    trigger
  }
}

function closeFlyout(returnFocus: boolean): void {
  cancelFlyoutClose()
  const trigger = flyout.value?.trigger
  flyout.value = null
  if (returnFocus && trigger) trigger.focus()
}

function cancelFlyoutClose(): void {
  if (closeTimer !== null) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
}

function scheduleFlyoutClose(): void {
  cancelFlyoutClose()
  closeTimer = setTimeout(() => {
    closeTimer = null
    flyout.value = null
  }, 150)
}

function onGroupEnter(g: MenuGroup, e: MouseEvent): void {
  if (app.sidebarRail && e.currentTarget instanceof HTMLElement) openFlyout(g, e.currentTarget)
}

async function onGroupClick(g: MenuGroup, e: MouseEvent): Promise<void> {
  if (!app.sidebarRail) {
    app.toggleGroup(g.key)
    return
  }
  if (!(e.currentTarget instanceof HTMLElement)) return
  if (flyout.value?.key === g.key && e.detail !== 0) {
    closeFlyout(false)
    return
  }
  openFlyout(g, e.currentTarget)
  // Opened from the keyboard (Enter / Space → click with detail 0): move focus into the flyout.
  if (e.detail === 0) {
    await nextTick()
    flyoutEl.value?.querySelector<HTMLElement>('a')?.focus()
  }
}

function onDocumentMousedown(e: MouseEvent): void {
  if (!flyout.value) return
  const target = e.target
  if (target instanceof Node && (flyoutEl.value?.contains(target) || flyout.value.trigger.contains(target))) return
  closeFlyout(false)
}

watch(
  () => route.fullPath,
  () => closeFlyout(false)
)
watch(
  () => app.sidebarRail,
  (rail) => {
    if (!rail) closeFlyout(false)
  }
)

onMounted(() => document.addEventListener('mousedown', onDocumentMousedown))
onBeforeUnmount(() => {
  cancelFlyoutClose()
  document.removeEventListener('mousedown', onDocumentMousedown)
})
</script>

<style scoped>
.sidebar {
  position: fixed;
  inset: 0 auto 0 0;
  width: var(--sidebar-w);
  background: var(--pcb-sidebar-bg);
  color: #e5e7eb;
  display: flex;
  flex-direction: column;
  z-index: var(--z-sidebar);
  transition: width 0.2s, transform 0.2s;
}
.sidebar--rail {
  width: var(--sidebar-w-collapsed);
}
/* <768px: off-canvas drawer; hidden (and out of the tab order) until opened */
.sidebar--mobile {
  transform: translateX(-100%);
  visibility: hidden;
  box-shadow: none;
}
.sidebar--mobile.sidebar--open,
.sidebar--open {
  transform: none;
  visibility: visible;
  box-shadow: var(--shadow-lg);
}

.sidebar__logo {
  height: var(--header-h);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 18px;
  border-bottom: 1px solid var(--pcb-sidebar-border);
  white-space: nowrap;
  overflow: hidden;
  flex: none;
}
.sidebar__mark {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  background: var(--pcb-primary);
  color: #fff;
  display: grid;
  place-items: center;
  flex: none;
}
.sidebar__brand {
  font-weight: 600;
  font-size: 14px;
  line-height: 1.15;
}
.sidebar__brand small {
  display: block;
  color: var(--pcb-sidebar-text);
  font-weight: 400;
  font-size: 11px;
}

.sidebar__menu {
  flex: 1;
  overflow-y: auto;
  padding: 8px 8px 16px;
}
.submenu {
  list-style: none;
  margin: 0;
  padding: 0 0 0 28px;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 12px;
  border: 0;
  background: none;
  color: var(--pcb-sidebar-text);
  border-radius: var(--radius-sm);
  cursor: pointer;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  font-size: 14px;
  text-decoration: none;
}
.menu-item:hover {
  background: var(--pcb-sidebar-hover);
  color: #fff;
  text-decoration: none;
}
.menu-item.active {
  background: var(--pcb-primary);
  color: #fff;
}
.menu-item.parent-active {
  color: #fff;
}
.menu-item__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.menu-item__chev {
  margin-left: auto;
  flex: none;
  transition: transform 0.15s;
}
.menu-item.open .menu-item__chev {
  transform: rotate(90deg);
}
.submenu .menu-item {
  padding: 7px 12px;
  font-size: 13.5px;
}

.sidebar--rail .sidebar__brand,
.sidebar--rail .sidebar__foot,
.sidebar--rail .sidebar__menu .menu-item__label,
.sidebar--rail .sidebar__menu .menu-item__chev {
  display: none;
}
.sidebar--rail .sidebar__menu .menu-item {
  justify-content: center;
  padding: 10px 0;
}

.sidebar__foot {
  padding: 10px 14px;
  border-top: 1px solid var(--pcb-sidebar-border);
  font-size: 11px;
  color: var(--pcb-sidebar-label);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: none;
}

.flyout {
  position: fixed;
  left: var(--sidebar-w-collapsed);
  background: var(--pcb-sidebar-bg);
  border-radius: 0 8px 8px 0;
  padding: 6px;
  box-shadow: var(--shadow-lg);
  z-index: var(--z-flyout);
  min-width: 200px;
}
.flyout__label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--pcb-sidebar-text);
  padding: 8px 12px 6px;
}
.flyout .menu-item {
  padding: 8px 12px;
}
</style>
