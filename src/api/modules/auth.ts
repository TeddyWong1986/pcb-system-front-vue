/**
 * Auth API (`API-CONTRACT.md` §2, J05).
 *
 * Five endpoints, all envelope-wrapped by the backend:
 * - `GET  /auth/csrf`    → `{ csrfToken }` and a `pcb_csrf` cookie (double submit).
 * - `POST /auth/login`   → `{ user, accessToken, expiresIn }` + `HttpOnly` refresh cookie.
 * - `GET  /auth/me`      → `{ user }` (Bearer).
 * - `POST /auth/refresh` → `{ accessToken, expiresIn }` (refresh cookie + `X-CSRF-Token`).
 * - `POST /auth/logout`  → `null` (revokes the session, clears the cookies).
 *
 * The access token is returned to the caller but never stored here — `src/api/session.ts` owns the
 * in-memory copy, and nothing is persisted to browser storage.
 */
import { api, type ApiClient } from '@/api/http'

export interface LoginPayload {
  email: string
  password: string
}

export interface AuthUser {
  email: string
  displayName: string
  /** V1 has a single role (SECURITY.md §2). */
  role: 'OWNER'
}

export interface LoginResult {
  user: AuthUser
  accessToken: string
  /** Access token lifetime in seconds (contract example: 600). */
  expiresIn: number
}

export interface CsrfResult {
  csrfToken: string
}

export interface RefreshResult {
  accessToken: string
  expiresIn: number
}

export interface AuthApi {
  /** Fetch (or reuse) the CSRF token; also sets the binding cookie. */
  csrf(): Promise<CsrfResult>
  login(payload: LoginPayload): Promise<LoginResult>
  me(): Promise<AuthUser>
  refresh(): Promise<RefreshResult>
  logout(): Promise<void>
}

/** Header the backend expects for cookie-authenticated writes (contract `CsrfHeader`). */
export const CSRF_HEADER = 'X-CSRF-Token'

export function createAuthApi(client: ApiClient): AuthApi {
  return {
    csrf: () => client.get<CsrfResult>('/auth/csrf'),
    // The CSRF header is attached by the http client from the in-memory token; the login call is the
    // first one after `csrf()`, so the token is always available by then.
    login: (payload) => client.post<LoginResult>('/auth/login', payload),
    me: () => client.get<AuthUser>('/auth/me'),
    refresh: () => client.post<RefreshResult>('/auth/refresh'),
    logout: () => client.post<void>('/auth/logout')
  }
}

export const authApi: AuthApi = createAuthApi(api)
