import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory, RouterView } from 'vue-router'
import { defineComponent, h } from 'vue'
import ElementPlus from 'element-plus'
import i18n from '@/i18n'
import { routes } from '@/router'
import { useAppStore } from '@/stores/app'
import { useMockStore } from '@/stores/mock'

// The shell's API calls are stubbed: this spec checks the layout, not the endpoints.
vi.mock('@/api/modules/dashboard', () => ({
  dashboardApi: { listNotifications: vi.fn(() => Promise.resolve([])) }
}))
vi.mock('@/api/modules/companies', () => ({
  companiesApi: { list: vi.fn(() => Promise.resolve({ records: [], total: 0, page: 1, size: 5 })) }
}))

let cleanup: (() => void) | null = null

async function mountAt(path: string, width = 1440) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAppStore().setViewportWidth(width)
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
  // Regression fix (T04): mount a root <router-view>; mounting AppLayout itself rendered the shell twice.
  const Root = defineComponent({ render: () => h(RouterView) })
  const wrapper = mount(Root, { attachTo: document.body, global: { plugins: [pinia, router, i18n, ElementPlus] } })
  cleanup = () => wrapper.unmount()
  await flushPromises()
  return wrapper
}

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup?.()
  cleanup = null
})

describe('AppLayout shell (T03, updated T04)', () => {
  it('highlights the current page, marks its group and auto-expands it', async () => {
    const w = await mountAt('/crm/contacts')
    const active = w.find('.sidebar .menu-item.active')
    expect(active.text()).toBe('Contacts')
    expect(active.attributes('aria-current')).toBe('page')
    expect(w.find('#menu-group-crm').classes()).toContain('parent-active')
    expect(w.find('#menu-group-crm').attributes('aria-expanded')).toBe('true')
    expect(w.find('.crumbs').text()).toContain('CRM')
    expect(w.find('.crumbs__cur').text()).toBe('Contacts')
  })

  it('every button and link in the sidebar and header has an accessible name', async () => {
    const w = await mountAt('/dashboard')
    const check = (): void => {
      for (const el of w.findAll('.sidebar button, .sidebar a, .header button, .header a, .header input')) {
        const name = (el.attributes('aria-label') ?? '').trim() || el.text().trim()
        expect(name, el.html().slice(0, 120)).not.toBe('')
      }
    }
    check()
    // Collapsed rail: icon-only entries still have names.
    await w.find('.header .icon-btn').trigger('click')
    expect(useAppStore().sidebarRail).toBe(true)
    check()
  })

  it('the collapse state is persisted', async () => {
    const w = await mountAt('/dashboard')
    await w.find('.header .icon-btn').trigger('click')
    expect(localStorage.getItem('pcb.sidebarCollapsed')).toBe('1')
    expect(w.find('.sidebar').classes()).toContain('sidebar--rail')
  })

  it('Ctrl+K focuses the global search', async () => {
    const w = await mountAt('/dashboard')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))
    expect(document.activeElement).toBe(w.find('.gsearch__input').element)
  })

  it('mobile (<768): the drawer opens from the header and Esc closes it', async () => {
    const w = await mountAt('/dashboard', 390)
    const app = useAppStore()
    expect(w.find('.sidebar').classes()).toContain('sidebar--mobile')
    await w.find('.header .icon-btn').trigger('click')
    expect(app.mobileOpen).toBe(true)
    expect(w.find('.app-shell__backdrop').exists()).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    expect(app.mobileOpen).toBe(false)
    expect(w.find('.app-shell__backdrop').exists()).toBe(false)
  })

  it('shows the development banner only in mock mode', async () => {
    const w = await mountAt('/dashboard')
    const mock = useMockStore()
    mock.enabled = false
    await flushPromises()
    expect(w.find('.dev-banner').exists()).toBe(false)
    mock.enabled = true
    await flushPromises()
    expect(w.find('.dev-banner').text()).toContain('Development Mode')
    expect(w.find('.dev-banner button').text()).toContain('Mock controls')
  })
})
