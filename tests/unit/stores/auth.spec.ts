import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createApiClient, createHttp } from '@/api/http'
import { isApiError } from '@/api/errors'
import { MockRouter, createMockAdapter } from '@/mock/adapter'
import { createMockControls } from '@/mock/state'
import { registerAuthHandlers } from '@/mock/handlers/auth'
import { createAuthApi } from '@/api/modules/auth'
import { SESSION_KEY, useAuthStore } from '@/stores/auth'
import { getAccessToken, resetSessionState } from '@/api/session'

/**
 * J05: the store keeps the access token in memory (via `@/api/session`) and the profile in
 * `sessionStorage` as a display-only cache. The API module is stubbed here so the store's own rules
 * (what it stores, what it clears, how it restores) are tested without the mock adapter; the mock
 * handler itself is covered by the `createAuthApi` cases below.
 */
const OWNER = { email: 'owner@demo.example', displayName: 'Owner', role: 'OWNER' as const }
const login = vi.fn((p: { email: string }) => Promise.resolve({ user: { ...OWNER, email: p.email }, accessToken: 'access.jwt.token', expiresIn: 600 }))
const logout = vi.fn(() => Promise.reject(new Error('offline')))
const me = vi.fn(() => Promise.resolve(OWNER))
const refresh = vi.fn(() => Promise.resolve({ accessToken: 'refreshed.jwt.token', expiresIn: 600 }))
const csrf = vi.fn(() => Promise.resolve({ csrfToken: 'csrf-token-0123456789' }))

vi.mock('@/api/modules/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/modules/auth')>()
  return {
    ...actual,
    authApi: {
      csrf: () => csrf(),
      login: (p: { email: string }) => login(p),
      me: () => me(),
      refresh: () => refresh(),
      logout: () => logout()
    }
  }
})

function authApi() {
  const router = new MockRouter()
  registerAuthHandlers(router)
  const adapter = createMockAdapter({ router, controls: createMockControls({ latency: 0 }), sleep: () => Promise.resolve() })
  return createAuthApi(createApiClient(createHttp({ baseURL: '/api/v1', adapter })))
}

async function errorOf(p: Promise<unknown>): Promise<{ code: number; message: string; errorKey?: string }> {
  try {
    await p
  } catch (e: unknown) {
    if (isApiError(e)) return { code: e.code, message: e.message, errorKey: e.errorKey }
  }
  throw new Error('expected an ApiError')
}

beforeEach(() => {
  sessionStorage.clear()
  setActivePinia(createPinia())
  resetSessionState()
  login.mockClear()
  logout.mockClear()
  me.mockClear()
  refresh.mockClear()
  csrf.mockClear()
})

describe('mock auth endpoints — demo rule TBD-02 (T04, J05 surface)', () => {
  it('accepts any valid email with a password of 8+ characters', async () => {
    await expect(authApi().login({ email: ' Owner@Demo.example ', password: '12345678' })).resolves.toEqual({
      user: { email: 'owner@demo.example', displayName: 'Owner', role: 'OWNER' },
      accessToken: expect.any(String),
      expiresIn: 600
    })
  })

  it('rejects an invalid email and a short password with 422 VALIDATION_FAILED', async () => {
    expect(await errorOf(authApi().login({ email: 'not-an-email', password: '12345678' }))).toMatchObject({ code: 422 })
    // J02: field-level detail uses the contract shape `{ errorKey, fieldErrors[] }` (D-M1-24).
    expect(await errorOf(authApi().login({ email: 'owner@demo.example', password: '1234567' }))).toEqual({
      code: 422,
      message: 'Request validation failed.',
      errorKey: 'VALIDATION_FAILED'
    })
  })

  it('exposes csrf / me / refresh, and refresh needs a signed-in demo session', async () => {
    const api = authApi()
    const token = await api.csrf()
    expect(token.csrfToken.length).toBeGreaterThanOrEqual(16)
    expect(await errorOf(api.me())).toMatchObject({ code: 401, errorKey: 'UNAUTHENTICATED' })
    await api.login({ email: 'owner@demo.example', password: '12345678' })
    expect(await api.me()).toEqual(OWNER)
    await expect(api.refresh()).resolves.toMatchObject({ expiresIn: 600 })
    await api.logout()
    expect(await errorOf(api.refresh())).toMatchObject({ code: 401 })
  })
})

describe('stores/auth (T04, J05)', () => {
  it('is signed out without a stored session', () => {
    expect(useAuthStore().isAuthenticated).toBe(false)
    expect(useAuthStore().restored).toBe(false)
  })

  it('logout clears the session from memory, the token and sessionStorage', async () => {
    const auth = useAuthStore()
    auth.session = { user: OWNER, signedInAt: 1 }
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(auth.session))
    await auth.logout() // the (stubbed) API call fails; the local session ends anyway
    expect(auth.isAuthenticated).toBe(false)
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull()
    expect(getAccessToken()).toBeNull()
  })

  it('login keeps only the profile in sessionStorage — never the password or the token', async () => {
    const auth = useAuthStore()
    await auth.login({ email: ' owner@demo.example ', password: 'S3cret-pass-XYZ' })
    expect(login).toHaveBeenCalledWith({ email: 'owner@demo.example', password: 'S3cret-pass-XYZ' })
    expect(auth.isAuthenticated).toBe(true)
    const stored = sessionStorage.getItem(SESSION_KEY) ?? ''
    expect(stored).toContain('owner@demo.example')
    expect(stored).not.toContain('S3cret-pass-XYZ')
    expect(stored).not.toMatch(/password|token/i)
    // J05: the CSRF token is fetched before the POST and rotated after it.
    expect(csrf).toHaveBeenCalledTimes(2)
  })

  it('restore() refreshes first, then confirms the profile', async () => {
    const auth = useAuthStore()
    await expect(auth.restore()).resolves.toBe(true)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(me).toHaveBeenCalledTimes(1)
    expect(auth.user).toEqual(OWNER)
    expect(auth.restored).toBe(true)
  })

  it('restore() reports a dead session without keeping the stale cache', async () => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ user: OWNER, signedInAt: 1 }))
    refresh.mockRejectedValueOnce(new Error('401'))
    const auth = useAuthStore()
    await expect(auth.restore()).resolves.toBe(false)
    expect(auth.isAuthenticated).toBe(false)
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull()
  })
})
