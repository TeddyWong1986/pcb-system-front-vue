/**
 * Owner session (VUE-IMPLEMENTATION-TASKS T04, J05 authentication wiring).
 *
 * Contract (`API-CONTRACT.md` §2, `M1-CONTRACT-FREEZE.md` §4.1):
 * - The access JWT is kept **in memory only** (`src/api/session.ts`); it is never persisted.
 * - The refresh token is an `HttpOnly` cookie, invisible to JS. The session therefore survives a
 *   reload through `POST /auth/refresh`, not through storage.
 * - The cached profile in `sessionStorage` is a **display-only** hint used to avoid a flash of the
 *   login page on first paint. It is never trusted for authorisation: `restore()` always confirms
 *   with `GET /auth/me`, and the backend decides ownership from the token, never from this object.
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { authApi, type AuthUser, type LoginPayload } from '@/api/modules/auth'
import {
  clearAccessToken,
  getAccessToken,
  getCsrfToken,
  refreshAccessToken,
  setAccessToken,
  setCsrfToken,
  setRefresher,
  setSessionLostHandler
} from '@/api/session'

export const SESSION_KEY = 'pcb.session'

export interface StoredSession {
  user: AuthUser
  signedInAt: number
}

function isSession(value: unknown): value is StoredSession {
  if (value === null || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  const u = v.user
  if (u === null || typeof u !== 'object') return false
  const user = u as Record<string, unknown>
  return typeof v.signedInAt === 'number' && typeof user.email === 'string' && user.role === 'OWNER'
}

function readSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isSession(parsed) ? parsed : null
  } catch {
    return null
  }
}

function writeSession(session: StoredSession | null): void {
  try {
    if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
    else sessionStorage.removeItem(SESSION_KEY)
  } catch {
    /* storage blocked: the session lasts until reload */
  }
}

export const useAuthStore = defineStore('auth', () => {
  const cached = readSession()
  // Optimistic first paint from the display-only cache; `restore()` confirms or drops it.
  const session = ref<StoredSession | null>(cached)
  const isAuthenticated = computed(() => session.value !== null)
  const user = computed(() => session.value?.user ?? null)

  /** `true` once the session has been confirmed (or denied) against the API this page load. */
  const restored = ref(false)
  let restoring: Promise<boolean> | null = null

  function remember(next: AuthUser): AuthUser {
    session.value = { user: next, signedInAt: Date.now() }
    writeSession(session.value)
    return next
  }

  /** Drop the local session (also used when the API answers 401). */
  function clear(): void {
    session.value = null
    writeSession(null)
    clearAccessToken()
    setCsrfToken(null)
  }

  /**
   * Confirm the session after a page load.
   *
   * Order matters: first try to mint an access token from the refresh cookie, and only then ask who
   * we are. Asking `/auth/me` first would always 401 on a cold load, because the in-memory token is
   * gone by definition.
   */
  async function restore(): Promise<boolean> {
    if (restored.value) return session.value !== null
    if (restoring) return restoring
    restoring = (async () => {
      try {
        if (!getAccessToken()) {
          const token = await refreshAccessToken()
          if (!token) {
            clear()
            return false
          }
        }
        const me = await authApi.me()
        remember(me)
        return true
      } catch {
        clear()
        return false
      } finally {
        restored.value = true
        restoring = null
      }
    })()
    return restoring
  }

  /** Sign in. Throws ApiError on failure (400 invalid credentials, 422 validation, 429 rate limit). */
  async function login(payload: LoginPayload): Promise<AuthUser> {
    // The CSRF cookie must exist before the login POST, otherwise the double-submit check fails.
    const csrf = await authApi.csrf()
    setCsrfToken(csrf.csrfToken)
    const result = await authApi.login({ email: payload.email.trim(), password: payload.password })
    // The access token only ever lives in memory; without this the first API call after signing in
    // would still go out unauthenticated and the page would bounce back to the login form.
    setAccessToken(result.accessToken, result.expiresIn)
    // Rotate the CSRF token: the backend issues a new one on login, and the old value is now stale.
    await refreshCsrfToken()
    const signedIn = remember(result.user)
    restored.value = true
    return signedIn
  }

  /** Read a fresh CSRF token; failures are not fatal (the next login will fetch one again). */
  async function refreshCsrfToken(): Promise<void> {
    try {
      const csrf = await authApi.csrf()
      setCsrfToken(csrf.csrfToken)
    } catch {
      /* keep the previous token; the server decides */
    }
  }

  /** Sign out: tell the server (best effort), always end the local session. */
  async function logout(): Promise<void> {
    try {
      await authApi.logout()
    } catch {
      /* the local session ends anyway; the refresh cookie is cleared by the server when reachable */
    } finally {
      clear()
      restored.value = true
    }
  }

  // The HTTP client refreshes through the API module; register it once per store instance.
  // `POST /auth/refresh` is a browser-cookie write and therefore needs the double-submit token.
  // After a reload the in-memory copy is gone, so fetch one first: `GET /auth/csrf` hands back the
  // token already bound to the cookie, so this is cheap and does not invalidate other tabs.
  setRefresher(async () => {
    if (!getCsrfToken()) await refreshCsrfToken()
    return authApi.refresh()
  })
  // A failed refresh means the session is gone: drop the local copy so the guard redirects.
  setSessionLostHandler(() => {
    session.value = null
    writeSession(null)
    restored.value = true
  })

  return { session, isAuthenticated, user, restored, restore, login, logout, clear, refreshCsrfToken }
})
