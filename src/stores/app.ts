import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import i18n, { type AppLocale } from '@/i18n'

/** Shell breakpoints (VUE-IMPLEMENTATION-TASKS T03): <1024 auto-collapse, <768 drawer. */
export const BREAKPOINT_TABLET = 1024
export const BREAKPOINT_MOBILE = 768

export type LayoutMode = 'desktop' | 'tablet' | 'mobile'

export function layoutModeFor(width: number): LayoutMode {
  if (width < BREAKPOINT_MOBILE) return 'mobile'
  if (width < BREAKPOINT_TABLET) return 'tablet'
  return 'desktop'
}

const KEY_COLLAPSED = 'pcb.sidebarCollapsed'
const KEY_GROUPS = 'pcb.menuGroups'
const KEY_LANGUAGE = 'pcb.language'

function readGroups(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY_GROUPS) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((g): g is string => typeof g === 'string') : []
  } catch {
    return []
  }
}

function initialWidth(): number {
  return typeof window === 'undefined' ? BREAKPOINT_TABLET : window.innerWidth
}

export const useAppStore = defineStore('app', () => {
  // ----- Viewport -----
  const viewportWidth = ref(initialWidth())
  const layoutMode = computed<LayoutMode>(() => layoutModeFor(viewportWidth.value))

  function setViewportWidth(width: number): void {
    viewportWidth.value = width
    // Returning to the desktop layout closes the tablet overlay / mobile drawer right away.
    if (layoutModeFor(width) === 'desktop') mobileOpen.value = false
  }

  // ----- Sidebar -----
  /** The user's collapse choice on desktop (persisted). */
  const sidebarCollapsed = ref(localStorage.getItem(KEY_COLLAPSED) === '1')
  /** Expanded overlay on tablet / drawer on mobile (never persisted). */
  const mobileOpen = ref(false)
  /** True when the width forces the collapsed rail (<1024). */
  const autoCollapsed = computed(() => layoutMode.value !== 'desktop')

  /** What the sidebar actually shows: the 64px rail or the full 240px menu. */
  const sidebarRail = computed(() =>
    layoutMode.value === 'desktop' ? sidebarCollapsed.value : layoutMode.value === 'tablet' ? !mobileOpen.value : false
  )

  /** Main content offset: 0 on mobile, 64px when the rail is shown (tablet overlay does not push). */
  const contentOffset = computed(() => {
    if (layoutMode.value === 'mobile') return 0
    if (layoutMode.value === 'tablet') return 64
    return sidebarCollapsed.value ? 64 : 240
  })

  function setSidebarCollapsed(value: boolean, persistent = true): void {
    sidebarCollapsed.value = value
    if (persistent) localStorage.setItem(KEY_COLLAPSED, value ? '1' : '0')
  }

  /** Header toggle: desktop → collapse (persisted); tablet / mobile → open or close the overlay. */
  function toggleSidebar(): void {
    if (layoutMode.value === 'desktop') setSidebarCollapsed(!sidebarCollapsed.value)
    else mobileOpen.value = !mobileOpen.value
  }

  function closeMobile(): void {
    mobileOpen.value = false
  }

  // Leaving the small layouts closes the overlay.
  watch(layoutMode, (mode) => {
    if (mode === 'desktop') mobileOpen.value = false
  })

  // ----- Expanded menu groups (persisted) -----
  const openGroups = ref<string[]>(readGroups())

  function persistGroups(): void {
    localStorage.setItem(KEY_GROUPS, JSON.stringify(openGroups.value))
  }

  function isGroupOpen(key: string): boolean {
    return openGroups.value.includes(key)
  }

  function toggleGroup(key: string): void {
    openGroups.value = isGroupOpen(key) ? openGroups.value.filter((g) => g !== key) : [...openGroups.value, key]
    persistGroups()
  }

  function openGroup(key: string): void {
    if (isGroupOpen(key)) return
    openGroups.value = [...openGroups.value, key]
    persistGroups()
  }

  // ----- Language -----
  const language = ref<AppLocale>(localStorage.getItem(KEY_LANGUAGE) === 'zh-CN' ? 'zh-CN' : 'en')

  function setLanguage(locale: AppLocale): void {
    language.value = locale
    localStorage.setItem(KEY_LANGUAGE, locale)
    i18n.global.locale.value = locale
    if (typeof document !== 'undefined') document.documentElement.lang = locale
  }

  return {
    viewportWidth,
    layoutMode,
    setViewportWidth,
    sidebarCollapsed,
    mobileOpen,
    autoCollapsed,
    sidebarRail,
    contentOffset,
    setSidebarCollapsed,
    toggleSidebar,
    closeMobile,
    openGroups,
    isGroupOpen,
    toggleGroup,
    openGroup,
    language,
    setLanguage
  }
})
