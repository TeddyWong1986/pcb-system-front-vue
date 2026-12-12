/**
 * Navigation guards (VUE-IMPLEMENTATION-TASKS T04, J05 authentication wiring):
 * - Session is confirmed against the API before the first protected page renders: the access token
 *   lives in memory, so after a reload the guard must call `POST /auth/refresh` once. Only when that
 *   fails does the user land on `/login?redirect=<full path>`.
 * - not signed in → /login?redirect=<full path>
 * - signed in and opening /login → Dashboard
 * - document.title = "<page> · PCB Lead Intelligence" (follows the UI language)
 *
 * The decision itself stays a pure function (`resolveGuard`) so it can be unit-tested without a
 * router, a network or a store.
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

/**
 * Confirm the session before the first navigation that needs it.
 *
 * Runs at most once per page load (`restore()` memoises itself): navigating between protected pages
 * must not refresh the token again.
 */
async function ensureSession(): Promise<boolean> {
  const auth = useAuthStore()
  if (auth.restored) return auth.isAuthenticated
  return auth.restore()
}

export function installGuards(router: Router): void {
  router.beforeEach(async (to) => {
    const auth = useAuthStore()
    if (to.meta.public) {
      // Only pay for a session check when the display cache claims a session: without it /login
      // would bounce to the Dashboard on a stale cache and come straight back.
      const signedIn = auth.isAuthenticated && !auth.restored ? await ensureSession() : auth.isAuthenticated
      return resolveGuard(to, signedIn)
    }
    return resolveGuard(to, await ensureSession())
  })

  const applyTitle = (): void => {
    document.title = documentTitle(router.currentRoute.value, (k) => i18n.global.t(k))
  }
  router.afterEach(applyTitle)
  watch(i18n.global.locale, applyTitle)
}
