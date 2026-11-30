/**
 * Route meta (VUE-IMPLEMENTATION-TASKS T04: `{ titleKey, group, menu, keepAlive, phase }` +
 * `pageKey`, `task`, `public`).
 */
export {}

declare module 'vue-router' {
  interface RouteMeta {
    /** i18n key of the page title (breadcrumb, document title). */
    titleKey?: string
    /** Menu group key (breadcrumb, parent highlight). */
    group?: string
    /** Shown in the sidebar. */
    menu?: boolean
    /** Cache the page with <keep-alive> (list pages only; detail pages are not cached). */
    keepAlive?: boolean
    /** Prototype UI phase. */
    phase?: number
    /** Page key (prototype PCB_PAGES key; ComingSoonView looks up the spec with it). */
    pageKey?: string
    /** Task that implements the page. */
    task?: string
    /** Development-only route (component gallery). */
    dev?: boolean
    /** Reachable without a session (only /login). */
    public?: boolean
  }
}
