import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createApiClient, createHttp } from '@/api/http'
import { isApiError } from '@/api/errors'
import { MockRouter, createMockAdapter } from '@/mock/adapter'
import { createMockControls } from '@/mock/state'
import { registerAuthHandlers } from '@/mock/handlers/auth'
import { createAuthApi } from '@/api/modules/auth'
import { SESSION_KEY, useAuthStore } from '@/stores/auth'

// The store's API is stubbed; the mock handler itself is tested through createAuthApi above.
const login = vi.fn((p: { email: string }) => Promise.resolve({ email: p.email, displayName: 'Owner', role: 'OWNER' as const }))
const logout = vi.fn(() => Promise.reject(new Error('offline')))
vi.mock('@/api/modules/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/modules/auth')>()
  return { ...actual, authApi: { login: (p: { email: string }) => login(p), logout: () => logout() } }
})

function authApi() {
  const router = new MockRouter()
  registerAuthHandlers(router)
  const adapter = createMockAdapter({ router, controls: createMockControls({ latency: 0 }), sleep: () => Promise.resolve() })
  return createAuthApi(createApiClient(createHttp({ baseURL: '/api/v1', adapter })))
}

async function errorOf(p: Promise<unknown>): Promise<{ code: number; message: string }> {
  try {
    await p
  } catch (e: unknown) {
    if (isApiError(e)) return { code: e.code, message: e.message }
  }
  throw new Error('expected an ApiError')
}

beforeEach(() => {
  sessionStorage.clear()
  setActivePinia(createPinia())
})

describe('mock POST /auth/login — demo rule TBD-02 (T04)', () => {
  it('accepts any valid email with a password of 8+ characters', async () => {
    await expect(authApi().login({ email: ' Owner@Demo.example ', password: '12345678' })).resolves.toEqual({
      email: 'owner@demo.example',
      displayName: 'Owner',
      role: 'OWNER'
    })
  })

  it('rejects an invalid email and a short password with 400', async () => {
    expect(await errorOf(authApi().login({ email: 'not-an-email', password: '12345678' }))).toMatchObject({ code: 400 })
    expect(await errorOf(authApi().login({ email: 'owner@demo.example', password: '1234567' }))).toEqual({
      code: 400,
      message: 'At least 8 characters'
    })
  })
})

describe('stores/auth (T04)', () => {
  it('is signed out without a stored session', () => {
    expect(useAuthStore().isAuthenticated).toBe(false)
  })

  it('logout clears the session from memory and sessionStorage', async () => {
    const auth = useAuthStore()
    auth.session = { user: { email: 'owner@demo.example', displayName: 'Owner', role: 'OWNER' }, signedInAt: 1 }
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(auth.session))
    await auth.logout() // the (stubbed) API call fails; the local session ends anyway
    expect(auth.isAuthenticated).toBe(false)
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull()
  })

  it('login keeps only the profile in sessionStorage — never the password', async () => {
    const auth = useAuthStore()
    await auth.login({ email: ' owner@demo.example ', password: 'S3cret-pass-XYZ' })
    expect(login).toHaveBeenCalledWith({ email: 'owner@demo.example', password: 'S3cret-pass-XYZ' })
    expect(auth.isAuthenticated).toBe(true)
    const stored = sessionStorage.getItem(SESSION_KEY) ?? ''
    expect(stored).toContain('owner@demo.example')
    expect(stored).not.toContain('S3cret-pass-XYZ')
    expect(stored).not.toMatch(/password|token/i)
  })
})
