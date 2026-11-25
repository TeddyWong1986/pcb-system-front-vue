import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { h } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import ElementPlus from 'element-plus'
import i18n from '@/i18n'
import App from '@/App.vue'
import HomeView from '@/views/HomeView.vue'
import enCommon from '@/i18n/locales/en/common'
import zhCommon from '@/i18n/locales/zh-CN/common'

function collectKeys(obj: unknown, prefix = ''): string[] {
  if (obj === null || typeof obj !== 'object') return [prefix]
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    collectKeys(v, prefix ? `${prefix}.${k}` : k)
  )
}

describe('App smoke test (T00)', () => {
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

  afterEach(() => {
    errorSpy.mockClear()
    warnSpy.mockClear()
  })

  it('mounts without throwing', () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:pathMatch(.*)*',
          name: 'any',
          component: { render: () => h('div') }
        }
      ]
    })

    const wrapper = mount(App, {
      global: {
        plugins: [createPinia(), router, i18n, ElementPlus]
      }
    })

    expect(wrapper.exists()).toBe(true)
    wrapper.unmount()
  })

  it('renders the app name from i18n on the placeholder page', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', name: 'home', component: HomeView }]
    })
    void router.push('/')
    await router.isReady()

    const wrapper = mount(App, {
      global: {
        plugins: [createPinia(), router, i18n, ElementPlus]
      }
    })
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('PCB Lead Intelligence')
    // DoD guard: 0 console errors / 0 Vue warnings while mounting the app.
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('en and zh-CN locales share the same message keys', () => {
    const enKeys = collectKeys(enCommon).sort()
    const zhKeys = collectKeys(zhCommon).sort()
    expect(zhKeys).toEqual(enKeys)
  })
})
