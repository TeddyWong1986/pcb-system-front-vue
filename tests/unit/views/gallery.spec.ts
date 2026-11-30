import { describe, it, expect, vi, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { DEV_GALLERY_PATH, routes } from '@/router/routes'
import { menuPages } from '@/router/menu'
import ComponentGalleryView from '@/views/dev/ComponentGalleryView.vue'
import { mountWith } from '../helpers'

vi.mock('@/api/modules/companies', () => ({
  companiesApi: {
    list: vi.fn(() => Promise.resolve({ records: [], total: 0, page: 1, size: 10 })),
    listContacts: vi.fn(() => Promise.resolve({ records: [], total: 0, page: 1, size: 100 }))
  }
}))

// ECharts itself is not run in happy-dom (no layout engine); the wrapper is tested in charts/*.spec.ts.
vi.mock('@/components/charts/echarts', () => ({
  createChart: () => ({ setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn(), on: vi.fn(), off: vi.fn(), dispatchAction: vi.fn() })
}))

afterEach(() => {
  document.body.innerHTML = ''
})

describe('dev component gallery (T05)', () => {
  it('is routed at /dev/components in dev builds, outside the sidebar', () => {
    const router = createRouter({ history: createMemoryHistory(), routes })
    const r = router.resolve(DEV_GALLERY_PATH)
    expect(r.name).toBe('componentGallery')
    expect(r.meta.dev).toBe(true)
    expect(r.meta.menu).toBe(false)
    expect(menuPages().some((p) => p.path === DEV_GALLERY_PATH)).toBe(false)
  })

  it('renders every section with 0 console errors and 0 Vue warnings', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.useFakeTimers()
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/login')
    const w = mountWith(ComponentGalleryView, { global: { plugins: [router] }, attachTo: document.body })
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    vi.useRealTimers()
    expect(w.find('h1').text()).toBe('Component Gallery')
    expect(w.findAll('section h2')).toHaveLength(4) // regression update (T06): charts section
    expect(w.findAll('tbody tr').length).toBeGreaterThan(0)
    expect(error).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
    error.mockRestore()
    warn.mockRestore()
    w.unmount()
  })
})
