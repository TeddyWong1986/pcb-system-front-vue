/**
 * In-memory session state shared by the HTTP client, the store and the router guard.
 *
 * Why this file exists (J05, `API-CONTRACT.md` §2, `M1-CONTRACT-FREEZE.md` D-M1-27):
 * - The access JWT lives **only in memory**. It is never written to localStorage/sessionStorage, so a
 *   XSS payload cannot read a long-lived credential out of storage, and closing the tab ends it.
 * - The refresh token lives in an `HttpOnly` cookie the browser sends to `/api/v1/auth/*` only; JS
 *   cannot read it, which is the point.
 * - Refreshing is single-flight **within a tab** (one shared promise) and serialised **across tabs**
 *   with the Web Locks API when available: two tabs refreshing at once would rotate the cookie twice
 *   and invalidate the winner's token.
 *
 * This module has no imports from `@/api/http` or the store, so both can depend on it without a cycle.
 */
import type { RefreshResult } from '@/api/modules/auth'

let accessToken: string | null = null
let accessTokenExpiresAt = 0
let csrfToken: string | null = null

/** The refresh call is injected by the auth store so this module stays free of API imports. */
let refresher: (() => Promise<RefreshResult>) | null = null

/** Called when a refresh attempt proves the session is gone (expired, revoked, replayed). */
let sessionLostHandler: (() => void) | null = null

let inflightRefresh: Promise<string | null> | null = null

/** Refresh slightly before the token actually expires to avoid a request racing the boundary. */
export const TOKEN_EXPIRY_SKEW_MS = 30_000

const REFRESH_LOCK_NAME = 'pcb-auth-refresh'

export function getAccessToken(): string | null {
  if (accessToken && accessTokenExpiresAt > 0 && Date.now() >= accessTokenExpiresAt - TOKEN_EXPIRY_SKEW_MS) {
    // Expired (or about to): report "no token" so the caller refreshes instead of sending a dead one.
    return null
  }
  return accessToken
}

export function setAccessToken(token: string, expiresInSeconds = 0): void {
  accessToken = token
  accessTokenExpiresAt = expiresInSeconds > 0 ? Date.now() + expiresInSeconds * 1000 : 0
}

export function clearAccessToken(): void {
  accessToken = null
  accessTokenExpiresAt = 0
}

export function getCsrfToken(): string | null {
  return csrfToken
}

export function setCsrfToken(token: string | null): void {
  csrfToken = token
}

export function setRefresher(fn: (() => Promise<RefreshResult>) | null): void {
  refresher = fn
}

export function setSessionLostHandler(fn: (() => void) | null): void {
  sessionLostHandler = fn
}

export function notifySessionLost(): void {
  if (sessionLostHandler) sessionLostHandler()
}

/**
 * Run `task` while holding a cross-tab lock, when the browser supports Web Locks.
 *
 * Falls back to running it directly: an older browser loses cross-tab serialisation but keeps
 * working, and the server still refuses a stale rotation (the loser gets 401 and retries).
 */
async function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = (globalThis as { navigator?: { locks?: { request: unknown } } }).navigator?.locks
  const request = locks?.request as
    | ((name: string, callback: () => Promise<T>) => Promise<T>)
    | undefined
  if (typeof request !== 'function') return task()
  try {
    return await request(REFRESH_LOCK_NAME, task)
  } catch {
    return task()
  }
}

/**
 * Obtain a fresh access token, sharing one in-flight request per tab.
 *
 * Resolves `null` when the session cannot be restored — the caller must treat that as "signed out"
 * rather than retrying, otherwise a revoked session turns into an infinite refresh loop.
 */
export function refreshAccessToken(): Promise<string | null> {
  if (inflightRefresh) return inflightRefresh
  const run = withRefreshLock(async () => {
    if (!refresher) return null
    try {
      const result = await refresher()
      setAccessToken(result.accessToken, result.expiresIn)
      return result.accessToken
    } catch {
      clearAccessToken()
      notifySessionLost()
      return null
    }
  })
  inflightRefresh = run.finally(() => {
    inflightRefresh = null
  })
  return inflightRefresh
}

/** Test hook: forget every piece of state without touching the DOM. */
export function resetSessionState(): void {
  accessToken = null
  accessTokenExpiresAt = 0
  csrfToken = null
  inflightRefresh = null
  refresher = null
  sessionLostHandler = null
}
