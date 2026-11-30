import { describe, it, expect } from 'vitest'
import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router'
import { ALL_PAGE_PATHS, NOT_FOUND_NAME, PAGES, routes } from '@/router/routes'
import { MENU, buildMenu, menuPages } from '@/router/menu'
import { pageSpec } from '@/router/page-specs'
import { messages } from '@/i18n'

/** Paths from the T04 route table in VUE-IMPLEMENTATION-TASKS. */
const TASK_TABLE = [
  '/login', '/dashboard',
  '/lead-generation/search', '/lead-generation/history', '/lead-generation/tasks', '/lead-generation/sources',
  '/data-center/raw', '/data-center/cleaning', '/data-center/duplicates', '/data-center/imports',
  '/crm/companies', '/crm/companies/:id', '/crm/contacts', '/crm/pipeline', '/crm/trade-records', '/crm/timeline',
  '/email/accounts', '/email/templates', '/email/campaigns', '/email/sent', '/email/inbox', '/email/suppressions',
  '/followup/today', '/followup/overdue', '/followup/rules', '/followup/history',
  '/ai/company-analysis', '/ai/lead-scoring', '/ai/email-generator', '/ai/reply-analysis',
  '/sales/opportunities', '/sales/rfq', '/sales/quotation',
  '/analytics/source', '/analytics/email', '/analytics/conversion',
  '/settings/mail', '/settings/ai', '/settings/api-keys', '/settings/followup', '/settings/backup'
]

function resolveKey(tree: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((n, k) => (n !== null && typeof n === 'object' ? (n as Record<string, unknown>)[k] : undefined), tree)
}

describe('router/routes — route table (T04)', () => {
  const router = createRouter({ history: createMemoryHistory(), routes })

  it('has exactly the 41 routes of the task table', () => {
    expect(TASK_TABLE).toHaveLength(41)
    expect([...ALL_PAGE_PATHS].sort()).toEqual([...TASK_TABLE].sort())
  })

  it('every path resolves to its page (not the 404), with full meta', () => {
    for (const path of TASK_TABLE) {
      const r = router.resolve(path.replace(':id', '1042'))
      expect(r.name, path).not.toBe(NOT_FOUND_NAME)
      expect(typeof r.meta.titleKey, path).toBe('string')
      expect(typeof r.meta.menu, path).toBe('boolean')
      expect(typeof r.meta.keepAlive, path).toBe('boolean')
      expect(typeof r.meta.phase, path).toBe('number')
      expect(typeof resolveKey(messages.en, r.meta.titleKey ?? ''), path).toBe('string')
      expect(typeof resolveKey(messages['zh-CN'], r.meta.titleKey ?? ''), path).toBe('string')
      expect(pageSpec(r.meta.pageKey), `spec for ${path}`).toBeDefined()
    }
  })

  it('unknown paths show the 404 page', () => {
    expect(router.resolve('/no/such/page').name).toBe(NOT_FOUND_NAME)
    expect(router.resolve('/crm').name).toBe(NOT_FOUND_NAME)
  })

  it('only the sign-in page is public; detail pages are not cached', () => {
    const publicPaths = TASK_TABLE.filter((p) => router.resolve(p.replace(':id', '1')).meta.public)
    expect(publicPaths).toEqual(['/login'])
    expect(router.resolve('/crm/companies/1042').meta.keepAlive).toBe(false)
    expect(router.resolve('/crm/companies').meta.keepAlive).toBe(true)
  })

  it('page components are lazy-loaded', () => {
    const shell = routes.find((r) => r.path === '/') as RouteRecordRaw & { children: RouteRecordRaw[] }
    expect(shell.children.every((c) => typeof c.component === 'function')).toBe(true)
  })
})

describe('router/menu — generated from route meta (T04)', () => {
  it('sidebar = pages with meta.menu, grouped by meta.group, in route-table order', () => {
    const shown = PAGES.filter((p) => p.menu)
    expect(menuPages().map((p) => p.key)).toEqual(shown.map((p) => p.key))
    expect(menuPages()).toHaveLength(38)
    expect(menuPages().some((p) => p.key === 'companyDetail' || p.key === 'replyAnalysis')).toBe(false)
    expect(MENU.map((g) => g.key)).toEqual([
      'dashboard', 'leadGen', 'dataCenter', 'crm', 'email', 'followup', 'ai', 'sales', 'analytics', 'settings'
    ])
  })

  it('changing route meta changes the menu', () => {
    const pages = PAGES.map((p) => (p.key === 'leadScoring' ? { ...p, menu: false } : p))
    const ai = buildMenu(pages).find((g) => g.key === 'ai')
    expect(ai?.children?.map((c) => c.key)).toEqual(['companyAnalysis', 'emailGenerator'])
    const noSales = buildMenu(PAGES.filter((p) => p.group !== 'sales'))
    expect(noSales.some((g) => g.key === 'sales')).toBe(false)
  })
})
