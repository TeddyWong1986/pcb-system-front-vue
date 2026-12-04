/**
 * Route table (VUE-IMPLEMENTATION-TASKS T04): 41 routes + 404.
 *
 * Every route carries `meta = { titleKey, group, menu, keepAlive, phase, pageKey, task }`.
 * The sidebar menu is generated from this table (router/menu.ts). Pages are lazy-loaded; a page
 * that is not implemented yet points to ComingSoonView (spec summary from UI-PAGE-MAP) and is
 * swapped for its real view by the task named in `task`.
 */
import type { RouteComponent, RouteRecordRaw } from 'vue-router'

type Lazy = () => Promise<RouteComponent>

const ComingSoon: Lazy = () => import('@/views/error/ComingSoonView.vue')
const NotFound: Lazy = () => import('@/views/error/NotFoundView.vue')
const Login: Lazy = () => import('@/views/auth/LoginView.vue')

export type MenuGroupKey =
  | 'leadGen'
  | 'dataCenter'
  | 'crm'
  | 'email'
  | 'followup'
  | 'ai'
  | 'sales'
  | 'analytics'
  | 'settings'

export interface PageDef {
  /** Page key (prototype PCB_PAGES key) — also the route name. */
  key: string
  path: string
  group?: MenuGroupKey
  /** Shown in the sidebar. */
  menu: boolean
  /** Cached with <keep-alive> (list pages only). */
  keepAlive: boolean
  /** Prototype UI phase. */
  phase: number
  /** Implementation task in VUE-IMPLEMENTATION-TASKS. */
  task: string
  /** Real page; omitted = ComingSoonView. */
  component?: Lazy
}

const p = (
  key: string,
  path: string,
  group: MenuGroupKey | undefined,
  phase: number,
  task: string,
  extra: Partial<Pick<PageDef, 'menu' | 'keepAlive' | 'component'>> = {}
): PageDef => ({ key, path, group, phase, task, menu: true, keepAlive: true, ...extra })

/** The 40 pages inside the app shell (the 41st route is /login). Order = sidebar order. */
export const PAGES: PageDef[] = [
  // T07: Dashboard — real view
  p('dashboard', '/dashboard', undefined, 2, 'T07', {
    component: () => import('@/views/dashboard/DashboardView.vue')
  }),

  // T08: Lead Generation — real views
  p('globalSearch', '/lead-generation/search', 'leadGen', 3, 'T08', {
    component: () => import('@/views/lead-generation/GlobalSearchView.vue')
  }),
  p('searchHistory', '/lead-generation/history', 'leadGen', 3, 'T08', {
    component: () => import('@/views/lead-generation/SearchHistoryView.vue')
  }),
  p('crawlTasks', '/lead-generation/tasks', 'leadGen', 3, 'T08', {
    component: () => import('@/views/lead-generation/CrawlTasksView.vue')
  }),
  p('dataSources', '/lead-generation/sources', 'leadGen', 3, 'T08', {
    component: () => import('@/views/lead-generation/DataSourcesView.vue')
  }),

  // T09: Data Center — real views
  p('rawData', '/data-center/raw', 'dataCenter', 4, 'T09', {
    component: () => import('@/views/data-center/RawDataView.vue')
  }),
  p('dataCleaning', '/data-center/cleaning', 'dataCenter', 4, 'T09', {
    component: () => import('@/views/data-center/DataCleaningView.vue')
  }),
  p('duplicateReview', '/data-center/duplicates', 'dataCenter', 4, 'T09', {
    component: () => import('@/views/data-center/DuplicateReviewView.vue')
  }),
  p('importHistory', '/data-center/imports', 'dataCenter', 4, 'T09', {
    component: () => import('@/views/data-center/ImportHistoryView.vue')
  }),

  // T10: CRM ① Companies + Company Detail — real views
  p('companies', '/crm/companies', 'crm', 5, 'T10', {
    component: () => import('@/views/crm/CompaniesView.vue')
  }),
  // Detail page: not in the sidebar (highlights Companies), not cached.
  p('companyDetail', '/crm/companies/:id', 'crm', 5, 'T10', {
    menu: false,
    keepAlive: false,
    component: () => import('@/views/crm/CompanyDetailView.vue')
  }),
  // T11: CRM ② Contacts + Lead Pipeline + Trade Records + Customer Timeline — real views
  p('contacts', '/crm/contacts', 'crm', 5, 'T11', {
    component: () => import('@/views/crm/ContactsView.vue')
  }),
  p('leadPipeline', '/crm/pipeline', 'crm', 5, 'T11', {
    component: () => import('@/views/crm/LeadPipelineView.vue')
  }),
  p('tradeRecords', '/crm/trade-records', 'crm', 5, 'T11', {
    component: () => import('@/views/crm/TradeRecordsView.vue')
  }),
  // `?company=` switches the customer: not cached so each selection reloads.
  p('customerTimeline', '/crm/timeline', 'crm', 5, 'T11', {
    keepAlive: false,
    component: () => import('@/views/crm/CustomerTimelineView.vue')
  }),

  p('emailAccounts', '/email/accounts', 'email', 6, 'T12', {
    component: () => import('@/views/email/EmailAccountsView.vue')
  }),
  p('emailTemplates', '/email/templates', 'email', 6, 'T12', {
    component: () => import('@/views/email/EmailTemplatesView.vue')
  }),
  p('campaigns', '/email/campaigns', 'email', 6, 'T13', {
    component: () => import('@/views/email/CampaignsView.vue')
  }),
  p('sentEmails', '/email/sent', 'email', 6, 'T13', {
    component: () => import('@/views/email/SentEmailsView.vue')
  }),
  // `?message=` selects a reply: not cached so each selection reloads.
  p('inbox', '/email/inbox', 'email', 6, 'T13', {
    keepAlive: false,
    component: () => import('@/views/email/InboxView.vue')
  }),
  p('suppression', '/email/suppressions', 'email', 6, 'T13', {
    component: () => import('@/views/email/SuppressionListView.vue')
  }),

  // T14: Follow-up — real views
  p('todayTasks', '/followup/today', 'followup', 7, 'T14', {
    component: () => import('@/views/followup/TodayTasksView.vue')
  }),
  p('overdueTasks', '/followup/overdue', 'followup', 7, 'T14', {
    component: () => import('@/views/followup/OverdueTasksView.vue')
  }),
  p('followupRules', '/followup/rules', 'followup', 7, 'T14', {
    component: () => import('@/views/followup/FollowupRulesView.vue')
  }),
  p('activityHistory', '/followup/history', 'followup', 7, 'T14', {
    component: () => import('@/views/followup/ActivityHistoryView.vue')
  }),

  // T15: AI workspace — `?company=` / `?email=` selections: not cached so each selection reloads.
  p('companyAnalysis', '/ai/company-analysis', 'ai', 8, 'T15', {
    keepAlive: false,
    component: () => import('@/views/ai/CompanyAnalysisView.vue')
  }),
  p('leadScoring', '/ai/lead-scoring', 'ai', 8, 'T15', {
    keepAlive: false,
    component: () => import('@/views/ai/LeadScoringView.vue')
  }),
  p('emailGenerator', '/ai/email-generator', 'ai', 8, 'T15', {
    keepAlive: false,
    component: () => import('@/views/ai/EmailGeneratorView.vue')
  }),
  // Not in the sidebar: reached from inside the AI workspace (and Inbox).
  p('replyAnalysis', '/ai/reply-analysis', 'ai', 8, 'T15', {
    menu: false,
    keepAlive: false,
    component: () => import('@/views/ai/ReplyAnalysisView.vue')
  }),

  // T16: Sales — real views
  p('opportunities', '/sales/opportunities', 'sales', 9, 'T16', {
    component: () => import('@/views/sales/OpportunitiesView.vue')
  }),
  p('rfq', '/sales/rfq', 'sales', 9, 'T16', {
    component: () => import('@/views/sales/RfqView.vue')
  }),
  p('quotation', '/sales/quotation', 'sales', 9, 'T16', {
    component: () => import('@/views/sales/QuotationView.vue')
  }),

  // T17: Analytics — real views
  p('sourcePerf', '/analytics/source', 'analytics', 9, 'T17', {
    component: () => import('@/views/analytics/SourcePerformanceView.vue')
  }),
  p('emailPerf', '/analytics/email', 'analytics', 9, 'T17', {
    component: () => import('@/views/analytics/EmailPerformanceView.vue')
  }),
  p('conversion', '/analytics/conversion', 'analytics', 9, 'T17', {
    component: () => import('@/views/analytics/ConversionView.vue')
  }),

  p('smtpImap', '/settings/mail', 'settings', 9, 'T18', {
    component: () => import('@/views/settings/SmtpImapView.vue')
  }),
  p('aiConfig', '/settings/ai', 'settings', 9, 'T18', {
    component: () => import('@/views/settings/AiConfigView.vue')
  }),
  p('apiKeys', '/settings/api-keys', 'settings', 9, 'T18', {
    component: () => import('@/views/settings/ApiKeysView.vue')
  }),
  p('followupSettings', '/settings/followup', 'settings', 9, 'T18', {
    component: () => import('@/views/settings/FollowupSettingsView.vue')
  }),
  p('backup', '/settings/backup', 'settings', 9, 'T18', {
    component: () => import('@/views/settings/BackupView.vue')
  })
]

export const LOGIN_PATH = '/login'
export const HOME_PATH = '/dashboard'
export const NOT_FOUND_NAME = 'notFound'

function pageRoute(page: PageDef): RouteRecordRaw {
  return {
    path: page.path.slice(1), // child of "/"
    name: page.key,
    component: page.component ?? ComingSoon,
    meta: {
      titleKey: `menu.page.${page.key}`,
      group: page.group,
      menu: page.menu,
      keepAlive: page.keepAlive,
      phase: page.phase,
      pageKey: page.key,
      task: page.task
    }
  }
}

/**
 * Development-only pages (T05): component gallery at /dev/components. The branch is a build-time
 * constant, so production builds contain neither the route nor the gallery code.
 * T06: `VITE_ENABLE_GALLERY=true` includes it in a production build on purpose, to inspect the
 * tree-shaken echarts chunk before any real page uses a chart (`npm run check:bundle`).
 */
export const DEV_GALLERY_PATH = '/dev/components'
const DEV_ROUTES: RouteRecordRaw[] = import.meta.env.DEV || import.meta.env.VITE_ENABLE_GALLERY === 'true'
  ? [
      {
        path: DEV_GALLERY_PATH.slice(1),
        name: 'componentGallery',
        component: () => import('@/views/dev/ComponentGalleryView.vue'),
        meta: { titleKey: 'menu.page.componentGallery', menu: false, keepAlive: false, dev: true, pageKey: 'componentGallery', task: 'T05' }
      }
    ]
  : []

export const routes: RouteRecordRaw[] = [
  {
    path: LOGIN_PATH,
    component: () => import('@/layouts/BlankLayout.vue'),
    children: [
      {
        path: '',
        name: 'login',
        component: Login,
        meta: { titleKey: 'menu.page.login', menu: false, keepAlive: false, phase: 1, pageKey: 'login', task: 'T04', public: true }
      }
    ]
  },
  {
    path: '/',
    component: () => import('@/layouts/AppLayout.vue'),
    redirect: HOME_PATH,
    children: [
      ...PAGES.map(pageRoute),
      ...DEV_ROUTES,
      {
        path: ':pathMatch(.*)*',
        name: NOT_FOUND_NAME,
        component: NotFound,
        meta: { titleKey: 'menu.page.notFound', menu: false, keepAlive: false }
      }
    ]
  }
]

/** Every routable page path (41: /login + 40 shell pages) — used by tests and the route smoke test. */
export const ALL_PAGE_PATHS: string[] = [LOGIN_PATH, ...PAGES.map((pg) => pg.path)]
