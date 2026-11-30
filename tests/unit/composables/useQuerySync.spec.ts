import { describe, it, expect } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView, type Router } from 'vue-router'
import { parseQueryValue, readQuery, useQuerySync, writeQuery, type QuerySync } from '@/composables/useQuerySync'

const DEFAULTS = { keyword: '', country: '', page: 1, archived: false, grades: [] as string[] }
type Shape = typeof DEFAULTS

describe('useQuerySync — pure helpers (T04)', () => {
  it('parses each type from its default; invalid values fall back', () => {
    expect(parseQueryValue('DE', '')).toBe('DE')
    expect(parseQueryValue('3', 1)).toBe(3)
    expect(parseQueryValue('abc', 1)).toBe(1)
    expect(parseQueryValue('', 1)).toBe(1)
    expect(parseQueryValue('true', false)).toBe(true)
    expect(parseQueryValue('0', true)).toBe(false)
    expect(parseQueryValue('maybe', false)).toBe(false)
    expect(parseQueryValue(['A', 'B'], [] as string[])).toEqual(['A', 'B'])
    expect(parseQueryValue('A', [] as string[])).toEqual(['A'])
    expect(parseQueryValue(undefined, 'x')).toBe('x')
  })

  it('reads a whole shape and writes back without defaults, keeping foreign keys', () => {
    const state = readQuery({ country: 'DE', page: '2', other: 'keep' }, DEFAULTS)
    expect(state).toEqual({ keyword: '', country: 'DE', page: 2, archived: false, grades: [] })
    expect(writeQuery({ ...state, grades: ['A'] }, DEFAULTS, { other: 'keep', keyword: 'old' })).toEqual({
      other: 'keep',
      country: 'DE',
      page: '2',
      grades: ['A']
    })
    expect(writeQuery(DEFAULTS, DEFAULTS, { page: '5' })).toEqual({})
  })
})

describe('useQuerySync — with the router (T04)', () => {
  let sync: QuerySync<Shape> | null = null

  const Page = defineComponent({
    setup() {
      sync = useQuerySync(DEFAULTS)
      return () => h('div', JSON.stringify(sync?.state))
    }
  })
  const Other = defineComponent({ render: () => h('div', 'other') })

  async function setup(start: string): Promise<Router> {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/crm/companies', component: Page },
        { path: '/other', component: Other }
      ]
    })
    await router.push(start)
    await router.isReady()
    mount(defineComponent({ render: () => h(RouterView) }), { global: { plugins: [router] } })
    await flushPromises()
    return router
  }

  it('reads the URL on load (refresh / deep link)', async () => {
    await setup('/crm/companies?country=DE&page=3&grades=A&grades=B')
    expect(sync?.state).toEqual({ keyword: '', country: 'DE', page: 3, archived: false, grades: ['A', 'B'] })
  })

  it('writes state changes to the URL with replace and drops defaults', async () => {
    const router = await setup('/crm/companies?x=1')
    const before = router.currentRoute.value.fullPath
    if (!sync) throw new Error('not mounted')
    sync.state.country = 'GB'
    sync.state.archived = true
    await nextTick()
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ x: '1', country: 'GB', archived: 'true' })
    sync.state.country = ''
    await nextTick()
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ x: '1', archived: 'true' })
    expect(before).toBe('/crm/companies?x=1')
  })

  it('follows back / forward navigation', async () => {
    const router = await setup('/crm/companies')
    await router.push('/crm/companies?country=FR')
    await flushPromises()
    expect(sync?.state.country).toBe('FR')
    router.back()
    await flushPromises()
    await new Promise((r) => setTimeout(r, 0))
    await flushPromises()
    expect(sync?.state.country).toBe('')
  })

  it('reset() restores the defaults and cleans the URL', async () => {
    const router = await setup('/crm/companies?keyword=pcb&page=4')
    sync?.reset()
    await nextTick()
    await flushPromises()
    expect(sync?.state).toEqual(DEFAULTS)
    expect(router.currentRoute.value.query).toEqual({})
  })
})
