/**
 * Navigation guards (VUE-IMPLEMENTATION-TASKS T04, TBD-02):
 * - not signed in → /login?redirect=<full path>
 * - signed in and opening /login → Dashboard
 * - document.title = "<page> · PCB Lead Intelligence" (follows the UI language)
 */
import { watch } from 'vue'
import type { RouteLocationNormalized, RouteLocationRaw, Router } from 'vue-router'
import i18n from '@/i18n'
import { useAuthStore } from '@/stores/auth'
import { HOME_PATH, LOGIN_PATH } from './routes'

export const APP_TITLE = 'PCB Lead Intelligence'

type GuardTarget = Pick<RouteLocationNormalized, 'path' | 'fullPath' | 'meta'>

/** Pure guard decision: `true` = continue, otherwise the location to redirect to. */
export function resolveGuard(to: GuardTarget, signedIn: boolean): true | RouteLocationRaw {
  if (to.meta.public) {
    return signedIn && to.path === LOGIN_PATH ? HOME_PATH : true
  }
  if (!signedIn) return { path: LOGIN_PATH, query: { redirect: to.fullPath } }
  return true
}

/**
 * Only an in-app path is accepted as a post-login redirect (no other origin, no `//host`, not the
 * login page itself); anything else falls back to the Dashboard.
 */
export function safeRedirect(value: unknown): string {
  const raw = Array.isArray(value) ? value[0] : value
  if (typeof raw !== 'string') return HOME_PATH
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return HOME_PATH
  if (raw === LOGIN_PATH || raw.startsWith(`${LOGIN_PATH}?`) || raw.startsWith(`${LOGIN_PATH}/`)) return HOME_PATH
  return raw
}

export function documentTitle(route: Pick<RouteLocationNormalized, 'meta'>, translate: (key: string) => string): string {
  const key = route.meta.titleKey
  return key ? `${translate(key)} · ${APP_TITLE}` : APP_TITLE
}

export function installGuards(router: Router): void {
  router.beforeEach((to) => resolveGuard(to, useAuthStore().isAuthenticated))

  const applyTitle = (): void => {
    document.title = documentTitle(router.currentRoute.value, (k) => i18n.global.t(k))
  }
  router.afterEach(applyTitle)
  watch(i18n.global.locale, applyTitle)
}
