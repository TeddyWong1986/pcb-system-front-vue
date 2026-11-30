/**
 * Sidebar menu, generated from the route table (router/routes.ts `PAGES`, i.e. route meta
 * `group` + `menu`) — VUE-IMPLEMENTATION-TASKS T04. Group order and icons follow the prototype
 * `PCB_MENU` (without the prototype-only "Prototype" group): Dashboard + 9 groups.
 */
import type { Component } from 'vue'
import {
  Briefcase,
  CalendarCheck,
  ChartColumn,
  Database,
  LayoutDashboard,
  Mail,
  Search,
  Settings,
  Sparkles,
  Users
} from 'lucide-vue-next'
import { PAGES, type MenuGroupKey, type PageDef } from './routes'

export interface MenuLeaf {
  /** Page key (route name). */
  key: string
  path: string
  /** i18n key of the page title. */
  titleKey: string
}

export interface MenuGroup {
  key: string
  icon: Component
  /** i18n key of the group label (or the page title for a top-level page). */
  titleKey: string
  /** Set for a top-level page without children (Dashboard). */
  path?: string
  children?: MenuLeaf[]
}

/** Group order and icons (prototype PCB_MENU). */
export const MENU_GROUPS: { key: MenuGroupKey; icon: Component }[] = [
  { key: 'leadGen', icon: Search },
  { key: 'dataCenter', icon: Database },
  { key: 'crm', icon: Users },
  { key: 'email', icon: Mail },
  { key: 'followup', icon: CalendarCheck },
  { key: 'ai', icon: Sparkles },
  { key: 'sales', icon: Briefcase },
  { key: 'analytics', icon: ChartColumn },
  { key: 'settings', icon: Settings }
]

/** Icons of top-level pages (no group). */
const TOP_LEVEL_ICONS: Record<string, Component> = { dashboard: LayoutDashboard }

const leafOf = (pg: PageDef): MenuLeaf => ({ key: pg.key, path: pg.path, titleKey: `menu.page.${pg.key}` })

/** Build the sidebar from page definitions (route meta): `menu: true` pages, grouped by `group`. */
export function buildMenu(pages: PageDef[] = PAGES): MenuGroup[] {
  const shown = pages.filter((pg) => pg.menu)
  const top: MenuGroup[] = shown
    .filter((pg) => !pg.group)
    .map((pg) => ({ key: pg.key, icon: TOP_LEVEL_ICONS[pg.key] ?? LayoutDashboard, titleKey: `menu.page.${pg.key}`, path: pg.path }))
  const groups: MenuGroup[] = MENU_GROUPS.map((g) => ({
    key: g.key,
    icon: g.icon,
    titleKey: `menu.group.${g.key}`,
    children: shown.filter((pg) => pg.group === g.key).map(leafOf)
  })).filter((g) => (g.children?.length ?? 0) > 0)
  return [...top, ...groups]
}

export const MENU: MenuGroup[] = buildMenu()

export interface MenuPage extends MenuLeaf {
  /** Group key; undefined for top-level pages. */
  group?: string
}

/** Every page reachable from the sidebar, flattened. */
export function menuPages(menu: MenuGroup[] = MENU): MenuPage[] {
  return menu.flatMap((g): MenuPage[] =>
    g.children
      ? g.children.map((c) => ({ ...c, group: g.key }))
      : g.path
        ? [{ key: g.key, path: g.path, titleKey: g.titleKey }]
        : []
  )
}

/**
 * Pages outside the sidebar that still highlight a menu entry
 * (prototype app.js `updateShell`: companyDetail → companies, replyAnalysis → companyAnalysis).
 */
const ACTIVE_ALIASES: { prefix: string; key: string }[] = [{ prefix: '/ai/reply-analysis', key: 'companyAnalysis' }]

/** Menu key to highlight for a route path; detail pages (`/crm/companies/1042`) match their list page. */
export function activeMenuKey(path: string, menu: MenuGroup[] = MENU): string | null {
  const alias = ACTIVE_ALIASES.find((a) => path === a.prefix || path.startsWith(`${a.prefix}/`))
  if (alias) return alias.key
  const pages = menuPages(menu)
  const exact = pages.find((p) => p.path === path)
  if (exact) return exact.key
  const prefix = pages
    .filter((p) => path.startsWith(`${p.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0]
  return prefix ? prefix.key : null
}

/** Group key that contains the given page key (for parent highlight / auto-expand). */
export function groupOfPage(pageKey: string | null, menu: MenuGroup[] = MENU): string | null {
  if (!pageKey) return null
  return menu.find((g) => g.children?.some((c) => c.key === pageKey))?.key ?? null
}

export interface BreadcrumbItem {
  titleKey: string
  /** Link target; undefined = plain text. */
  to?: string
  /** Extra text after the title (e.g. "#1042" on a detail page). */
  suffix?: string
}

/**
 * Breadcrumb (prototype app.js `updateShell`): Dashboard (icon link) / group / [list page] / current page.
 * `currentTitleKey` overrides the page title (route meta); detail pages add their list page as a link.
 */
export function resolveBreadcrumb(
  path: string,
  currentTitleKey?: string,
  menu: MenuGroup[] = MENU
): BreadcrumbItem[] {
  const pages = menuPages(menu)
  const key = activeMenuKey(path, menu)
  const page = pages.find((p) => p.key === key)
  const items: BreadcrumbItem[] = []
  if (page?.group) items.push({ titleKey: `menu.group.${page.group}` })
  const isDetail = page !== undefined && page.path !== path
  if (page && isDetail && !ACTIVE_ALIASES.some((a) => path.startsWith(a.prefix))) {
    items.push({ titleKey: page.titleKey, to: page.path })
    const id = path.slice(page.path.length + 1).split('/')[0]
    items.push({ titleKey: currentTitleKey ?? page.titleKey, suffix: id ? `#${id}` : undefined })
    return items
  }
  items.push({ titleKey: currentTitleKey ?? page?.titleKey ?? 'menu.page.notFound' })
  return items
}
