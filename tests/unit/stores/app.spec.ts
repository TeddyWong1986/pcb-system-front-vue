import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { layoutModeFor, useAppStore } from '@/stores/app'
import i18n from '@/i18n'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('stores/app — shell state (T03)', () => {
  it('maps widths to layout modes (<1024 tablet rail, <768 mobile drawer)', () => {
    expect(layoutModeFor(1440)).toBe('desktop')
    expect(layoutModeFor(1024)).toBe('desktop')
    expect(layoutModeFor(1023)).toBe('tablet')
    expect(layoutModeFor(768)).toBe('tablet')
    expect(layoutModeFor(767)).toBe('mobile')
    expect(layoutModeFor(390)).toBe('mobile')
  })

  it('desktop: toggle collapses, persists, and is restored by a new store (refresh)', () => {
    const app = useAppStore()
    app.setViewportWidth(1440)
    expect(app.sidebarRail).toBe(false)
    expect(app.contentOffset).toBe(240)
    app.toggleSidebar()
    expect(app.sidebarRail).toBe(true)
    expect(app.contentOffset).toBe(64)
    expect(localStorage.getItem('pcb.sidebarCollapsed')).toBe('1')

    setActivePinia(createPinia())
    const again = useAppStore()
    again.setViewportWidth(1440)
    expect(again.sidebarCollapsed).toBe(true)
    expect(again.sidebarRail).toBe(true)
  })

  it('tablet: forced rail; the toggle opens an overlay without changing the saved choice', () => {
    const app = useAppStore()
    app.setViewportWidth(900)
    expect(app.autoCollapsed).toBe(true)
    expect(app.sidebarRail).toBe(true)
    app.toggleSidebar()
    expect(app.mobileOpen).toBe(true)
    expect(app.sidebarRail).toBe(false)
    expect(app.contentOffset).toBe(64)
    expect(localStorage.getItem('pcb.sidebarCollapsed')).toBeNull()
  })

  it('mobile: drawer opens and closes; returning to desktop closes it', async () => {
    const app = useAppStore()
    app.setViewportWidth(390)
    expect(app.contentOffset).toBe(0)
    app.toggleSidebar()
    expect(app.mobileOpen).toBe(true)
    app.closeMobile()
    expect(app.mobileOpen).toBe(false)
    app.toggleSidebar()
    app.setViewportWidth(1440)
    await Promise.resolve()
    expect(app.mobileOpen).toBe(false)
  })

  // Regression (self-check 2026-11-30): the drawer state must also be cleared by the resize handler
  // synchronously, not only by the watcher on the next flush.
  it('mobile: the drawer is closed immediately when the width returns to desktop', () => {
    const app = useAppStore()
    app.setViewportWidth(390)
    app.toggleSidebar()
    expect(app.mobileOpen).toBe(true)
    app.setViewportWidth(1440)
    expect(app.mobileOpen).toBe(false)
  })

  it('remembers expanded menu groups', () => {
    const app = useAppStore()
    app.toggleGroup('crm')
    app.openGroup('email')
    app.openGroup('email')
    expect(app.openGroups).toEqual(['crm', 'email'])
    app.toggleGroup('crm')
    expect(JSON.parse(localStorage.getItem('pcb.menuGroups') ?? '[]')).toEqual(['email'])
  })

  it('switches the language for vue-i18n and <html lang>', () => {
    const app = useAppStore()
    app.setLanguage('zh-CN')
    expect(i18n.global.locale.value).toBe('zh-CN')
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(localStorage.getItem('pcb.language')).toBe('zh-CN')
    app.setLanguage('en')
    expect(i18n.global.locale.value).toBe('en')
  })
})
