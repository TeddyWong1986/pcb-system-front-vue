import { describe, it, expect } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import i18n from '@/i18n'
import { routes } from '@/router/routes'
import { ApiError } from '@/api/errors'
import { LEAD_STATUS_OPTIONS } from '@/utils/constants'
import AppBreadcrumb from '@/components/common/AppBreadcrumb.vue'
import AppTimeline from '@/components/common/AppTimeline.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import RawValue from '@/components/common/RawValue.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatusBar from '@/components/common/StatusBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { mountWith } from '../helpers'

describe('PageHeader', () => {
  it('renders the title as h1, the subtitle and the actions slot', () => {
    const w = mountWith(PageHeader, { props: { title: 'Companies', subtitle: '86 records' }, slots: { actions: '<button>Export</button>' } })
    expect(w.find('h1').text()).toBe('Companies')
    expect(w.find('.page-header__sub').text()).toBe('86 records')
    expect(w.find('.page-header__actions button').text()).toBe('Export')
  })
  it('omits the subtitle and actions when not given', () => {
    const w = mountWith(PageHeader, { props: { title: 'X' } })
    expect(w.find('.page-header__sub').exists()).toBe(false)
    expect(w.find('.page-header__actions').exists()).toBe(false)
  })
})

describe('AppBreadcrumb', () => {
  it('renders group / list link / detail #id and the home link', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/login')
    const w = mountWith(AppBreadcrumb, { props: { path: '/crm/companies/1042', titleKey: 'menu.page.companyDetail' }, global: { plugins: [router] } })
    await flushPromises()
    expect(w.text()).toContain('CRM')
    expect(w.find('a[href="/crm/companies"]').text()).toBe('Companies')
    expect(w.find('[aria-current="page"]').text()).toBe('Company Detail #1042')
    expect(w.find('a[href="/dashboard"]').attributes('aria-label')).toBe('Dashboard')
  })
})

describe('StatCard', () => {
  it('formats the value and a positive / negative delta', () => {
    const w = mountWith(StatCard, { props: { label: 'Companies', value: 1234, delta: 4.2 } })
    expect(w.find('.stat__value').text()).toBe('1,234')
    expect(w.find('.stat__delta').text()).toBe('+4.2% vs prev. period')
    const down = mountWith(StatCard, { props: { label: 'X', value: 1, delta: -3 } })
    expect(down.find('.stat__delta--down').text()).toBe('-3% vs prev. period')
  })
  it('delta null → "— vs prev. period"; na → N/A with explanation; null value → —', () => {
    expect(mountWith(StatCard, { props: { label: 'X', value: 0, delta: null } }).find('.stat__delta').text()).toBe('— vs prev. period')
    const na = mountWith(StatCard, { props: { label: 'Delivered', value: 5, na: 'No reliable delivery events' } })
    expect(na.find('.stat__value').text()).toBe('N/A')
    expect(na.text()).toContain('No reliable delivery events')
    expect(na.find('.stat__delta').exists()).toBe(false)
    expect(mountWith(StatCard, { props: { label: 'X', value: null } }).find('.stat__value').text()).toBe('—')
  })
  it('clickable: role=link, focusable, Enter / Space / click emit; otherwise inert', async () => {
    const w = mountWith(StatCard, { props: { label: 'Companies', value: 86, clickable: true } })
    expect(w.attributes('role')).toBe('link')
    expect(w.attributes('tabindex')).toBe('0')
    expect(w.attributes('aria-label')).toBe('Companies: 86')
    await w.trigger('keydown', { key: 'Enter' })
    await w.trigger('keydown', { key: ' ' })
    await w.trigger('click')
    expect(w.emitted('click')).toHaveLength(3)
    const plain = mountWith(StatCard, { props: { label: 'X', value: 1 } })
    expect(plain.attributes('tabindex')).toBeUndefined()
    await plain.trigger('click')
    expect(plain.emitted('click')).toBeUndefined()
  })
})

describe('StatusTag', () => {
  it('uses EnumOption tone and translated label', () => {
    const w = mountWith(StatusTag, { props: { value: 'DO_NOT_CONTACT', options: LEAD_STATUS_OPTIONS } })
    expect(w.text()).toBe('DO NOT CONTACT')
    expect(w.classes()).toContain('pcb-tag--danger')
  })
  it('falls back to the prototype tone map; null → — neutral', () => {
    const w = mountWith(StatusTag, { props: { value: 'PARTIAL_SUCCESS' } })
    expect(w.text()).toBe('PARTIAL SUCCESS')
    expect(w.classes()).toContain('pcb-tag--warning')
    const n = mountWith(StatusTag, { props: { value: null } })
    expect(n.text()).toBe('—')
    expect(n.classes()).toContain('pcb-tag--neutral')
  })
  it('follows the UI language', async () => {
    const w = mountWith(StatusTag, { props: { value: 'WON', options: LEAD_STATUS_OPTIONS } })
    i18n.global.locale.value = 'zh-CN'
    await w.vm.$nextTick()
    expect(w.text()).toBe('赢单')
    i18n.global.locale.value = 'en'
  })
})

describe('GradeTag', () => {
  it('renders A–D with a screen-reader name', () => {
    const w = mountWith(GradeTag, { props: { grade: 'A' } })
    expect(w.classes()).toContain('grade--A')
    expect(w.find('.sr-only').text()).toBe('Grade A')
  })
  it('UNKNOWN and null show the dashed "Unknown" tag', () => {
    expect(mountWith(GradeTag, { props: { grade: 'UNKNOWN' } }).text()).toBe('Unknown')
    expect(mountWith(GradeTag, { props: { grade: null } }).classes()).toContain('grade--unknown')
  })
})

describe('EmptyState / LoadingState / ErrorState', () => {
  it('EmptyState: default title, optional action', async () => {
    const w = mountWith(EmptyState)
    expect(w.find('h4').text()).toBe('No data')
    expect(w.find('button').exists()).toBe(false)
    const a = mountWith(EmptyState, { props: { title: 'Nothing', actionText: 'Reset' } })
    await a.find('button').trigger('click')
    expect(a.emitted('action')).toHaveLength(1)
  })
  it('LoadingState: role=status and rows clamped to 1–20', () => {
    const w = mountWith(LoadingState, { props: { rows: 3 } })
    expect(w.attributes('role')).toBe('status')
    expect(w.findAll('.loading__line')).toHaveLength(3)
    expect(mountWith(LoadingState, { props: { rows: 0 } }).findAll('.loading__line')).toHaveLength(1)
    expect(mountWith(LoadingState, { props: { rows: 99 } }).findAll('.loading__line')).toHaveLength(20)
  })
  it('ErrorState: code + message, "no cached numbers" note, Retry emits', async () => {
    const w = mountWith(ErrorState, { props: { error: new ApiError({ code: 503, message: 'Service Unavailable' }) } })
    expect(w.attributes('role')).toBe('alert')
    expect(w.text()).toContain('[503] Service Unavailable')
    expect(w.text()).toContain('No cached or sample numbers are shown in place of real data.')
    await w.find('button').trigger('click')
    expect(w.emitted('retry')).toHaveLength(1)
    expect(mountWith(ErrorState).text()).toContain('Request failed')
  })
})

describe('RawValue / StatusBar / AppTimeline', () => {
  it('RawValue keeps spaces, shows — for null and JSON for objects', () => {
    expect(mountWith(RawValue, { props: { value: '  Müller  ' } }).element.textContent).toBe('  Müller  ')
    expect(mountWith(RawValue, { props: { value: null } }).text()).toBe('—')
    expect(mountWith(RawValue, { props: { value: { a: 1 } } }).text()).toBe('{"a":1}')
  })
  it('StatusBar shows counts (unknown → —), aria-pressed, emits on change only', async () => {
    const items = [
      { value: '', label: 'All', count: 86 },
      { value: 'RAW', label: 'Not processed', count: null }
    ]
    const w = mountWith(StatusBar, { props: { items, modelValue: '' } })
    const pills = w.findAll('button')
    expect(pills[0].text()).toBe('All86')
    expect(pills[1].text()).toBe('Not processed—')
    expect(pills[0].attributes('aria-pressed')).toBe('true')
    await pills[0].trigger('click')
    expect(w.emitted('update:modelValue')).toBeUndefined()
    await pills[1].trigger('click')
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['RAW'])
  })
  it('AppTimeline renders text safely and an empty state', () => {
    const w = mountWith(AppTimeline, { props: { items: [{ id: 1, text: '<img src=x onerror=alert(1)>', at: '2026-11-25T10:00:00', meta: 'Google' }] } })
    expect(w.find('img').exists()).toBe(false)
    expect(w.text()).toContain('<img src=x onerror=alert(1)>')
    expect(w.text()).toContain('2026-11-25 10:00 · Google')
    expect(mountWith(AppTimeline, { props: { items: [] } }).text()).toContain('No events yet')
  })
})
