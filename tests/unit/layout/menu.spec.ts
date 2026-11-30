import { describe, it, expect } from 'vitest'
import { MENU, activeMenuKey, groupOfPage, menuPages, resolveBreadcrumb } from '@/router/menu'
import type { RouteRecordRaw } from 'vue-router'
import { routes } from '@/router'
import { messages } from '@/i18n'

function resolve(tree: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((n, k) => (n !== null && typeof n === 'object' ? (n as Record<string, unknown>)[k] : undefined), tree)
}

describe('router/menu (T03)', () => {
  it('has the 10 prototype menu entries (Dashboard + 9 groups) and 38 sidebar pages', () => {
    expect(MENU.map((g) => g.key)).toEqual([
      'dashboard', 'leadGen', 'dataCenter', 'crm', 'email', 'followup', 'ai', 'sales', 'analytics', 'settings'
    ])
    expect(menuPages()).toHaveLength(38)
    expect(MENU.find((g) => g.key === 'ai')?.children?.map((c) => c.key)).toEqual([
      'companyAnalysis', 'leadScoring', 'emailGenerator'
    ]) // Reply Analysis is not in the sidebar
  })

  it('every menu label exists in en and zh-CN', () => {
    const keys = [...MENU.map((g) => g.titleKey), ...menuPages().map((p) => p.titleKey)]
    for (const k of keys) {
      expect(typeof resolve(messages.en, k), `${k} (en)`).toBe('string')
      expect(typeof resolve(messages['zh-CN'], k), `${k} (zh-CN)`).toBe('string')
    }
  })

  it('highlights list pages for detail paths and aliases Reply Analysis to Company Analysis', () => {
    expect(activeMenuKey('/crm/contacts')).toBe('contacts')
    expect(activeMenuKey('/crm/companies/1042')).toBe('companies')
    expect(activeMenuKey('/ai/reply-analysis')).toBe('companyAnalysis')
    expect(activeMenuKey('/dashboard')).toBe('dashboard')
    expect(activeMenuKey('/nope')).toBeNull()
    expect(groupOfPage('contacts')).toBe('crm')
    expect(groupOfPage('dashboard')).toBeNull()
  })

  it('builds the breadcrumb: group / page, and group / list link / detail #id', () => {
    expect(resolveBreadcrumb('/crm/contacts')).toEqual([{ titleKey: 'menu.group.crm' }, { titleKey: 'menu.page.contacts' }])
    expect(resolveBreadcrumb('/dashboard')).toEqual([{ titleKey: 'menu.page.dashboard' }])
    expect(resolveBreadcrumb('/crm/companies/1042', 'menu.page.companyDetail')).toEqual([
      { titleKey: 'menu.group.crm' },
      { titleKey: 'menu.page.companies', to: '/crm/companies' },
      { titleKey: 'menu.page.companyDetail', suffix: '#1042' }
    ])
    expect(resolveBreadcrumb('/unknown')).toEqual([{ titleKey: 'menu.page.notFound' }])
  })

  it('the shell has the 40 app pages + the 404 (regression update T04: T03 placeholders replaced)', () => {
    const shell = routes.find((r) => r.path === '/') as { path: string; children?: RouteRecordRaw[] }
    // Regression update (T05): the dev-only gallery route is not one of the 41.
    expect(shell.children?.filter((r) => !r.meta?.dev)).toHaveLength(41)
    expect(shell.children?.filter((r) => r.meta?.menu === true)).toHaveLength(38)
  })
})
