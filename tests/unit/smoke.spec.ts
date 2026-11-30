import { describe, it, expect, vi, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'
import ElementPlus from 'element-plus'
import i18n from '@/i18n'
import App from '@/App.vue'
import { createAppRouter } from '@/router'
import enCommon from '@/i18n/locales/en/common'
import zhCommon from '@/i18n/locales/zh-CN/common'
import enMenu from '@/i18n/locales/en/menu'
import zhMenu from '@/i18n/locales/zh-CN/menu'

function collectKeys(obj: unknown, prefix = ''): string[] {
  if (obj === null || typeof obj !== 'object') return [prefix]
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    collectKeys(v, prefix ? `${prefix}.${k}` : k)
  )
}

describe('App smoke test (T00, updated T04)', () => {
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

  afterEach(() => {
    errorSpy.mockClear()
    warnSpy.mockClear()
    sessionStorage.clear()
  })

  it('mounts the app and lands on the sign-in page without errors or Vue warnings', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const router = createAppRouter(createMemoryHistory())
    await router.push('/dashboard')
    await router.isReady()

    const wrapper = mount(App, { global: { plugins: [pinia, router, i18n, ElementPlus] } })
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/login')
    expect(wrapper.text()).toContain('PCB Lead Intelligence')
    expect(wrapper.find('h1').text()).toBe('Sign in')
    // DoD guard: 0 console errors / 0 Vue warnings while mounting the app.
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('en and zh-CN locales share the same message keys', () => {
    expect(collectKeys(zhCommon).sort()).toEqual(collectKeys(enCommon).sort())
    expect(collectKeys(zhMenu).sort()).toEqual(collectKeys(enMenu).sort())
  })
})
