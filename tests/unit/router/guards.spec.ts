import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '@/router'
import { APP_TITLE, documentTitle, resolveGuard, safeRedirect } from '@/router/guards'
import { useAuthStore, SESSION_KEY } from '@/stores/auth'

/**
 * J05: the guard now confirms the session against the API on a cold load (the access token only
 * lives in memory, so a reload must call `POST /auth/refresh`). These tests stub the API module so
 * navigation never touches the network; `restore()` is exercised through the stub.
 */
const me = vi.fn()
const refresh = vi.fn()
vi.mock('@/api/modules/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/modules/auth')>()
  return {
    ...actual,
    authApi: {
      csrf: () => Promise.resolve({ csrfToken: 'csrf-0123456789abcdef' }),
      login: (p: { email: string }) => Promise.resolve({ user: { email: p.email, displayName: 'Owner', role: 'OWNER' }, accessToken: 'a.b.c', expiresIn: 600 }),
      me: () => me(),
      refresh: () => refresh(),
      logout: () => Promise.resolve(undefined)
    }
  }
})

const OWNER = { email: 'owner@demo.example', displayName: 'Owner', role: 'OWNER' as const }

const page = (path: string, isPublic = false) => ({ path, fullPath: path, meta: { public: isPublic } })

beforeEach(async () => {
  sessionStorage.clear()
  setActivePinia(createPinia())
  me.mockReset()
  refresh.mockReset()
  const { resetSessionState } = await import('@/api/session')
  resetSessionState()
})

describe('router/guards — decisions (T04)', () => {
  it('case 1: not signed in → /login?redirect=<full path>', () => {
    expect(resolveGuard({ path: '/crm/contacts', fullPath: '/crm/contacts?country=DE', meta: {} }, false)).toEqual({
      path: '/login',
      query: { redirect: '/crm/contacts?country=DE' }
    })
    expect(resolveGuard(page('/login', true), false)).toBe(true)
  })

  it('case 2: signed in and opening /login → Dashboard', () => {
    expect(resolveGuard(page('/login', true), true)).toBe('/dashboard')
  })

  it('case 3: signed in → the page opens', () => {
    expect(resolveGuard(page('/crm/contacts'), true)).toBe(true)
    expect(resolveGuard(page('/no/such/page'), true)).toBe(true) // 404 inside the shell
  })

  it('only accepts in-app redirect targets', () => {
    expect(safeRedirect('/crm/contacts?country=DE')).toBe('/crm/contacts?country=DE')
    expect(safeRedirect(['/email/inbox'])).toBe('/email/inbox')
    expect(safeRedirect('https://evil.example')).toBe('/dashboard')
    expect(safeRedirect('//evil.example/x')).toBe('/dashboard')
    expect(safeRedirect('/\\evil.example')).toBe('/dashboard')
    expect(safeRedirect('/login?redirect=/x')).toBe('/dashboard')
    expect(safeRedirect(undefined)).toBe('/dashboard')
  })

  it('document title = "<page> · PCB Lead Intelligence"', () => {
    const tr = (k: string) => (k === 'menu.page.contacts' ? 'Contacts' : k)
    expect(documentTitle({ meta: { titleKey: 'menu.page.contacts' } }, tr)).toBe(`Contacts · ${APP_TITLE}`)
    expect(documentTitle({ meta: {} }, tr)).toBe(APP_TITLE)
  })
})

describe('router/guards — navigation (T04, J05 session restore)', () => {
  it('opening /crm/contacts signed out → login → back to /crm/contacts', async () => {
    refresh.mockRejectedValue(new Error('401'))
    const router = createAppRouter(createMemoryHistory())
    await router.push('/crm/contacts')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/crm/contacts')
    // A cold load must have asked the server once before giving up on the session.
    expect(refresh).toHaveBeenCalledTimes(1)

    const auth = useAuthStore()
    auth.session = { user: OWNER, signedInAt: 1 }
    await router.replace(safeRedirect(router.currentRoute.value.query.redirect))
    expect(router.currentRoute.value.path).toBe('/crm/contacts')
    expect(document.title).toBe(`Contacts · ${APP_TITLE}`)

    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/dashboard')
  })

  it('reload with a valid refresh cookie restores the session and keeps the deep link', async () => {
    refresh.mockResolvedValue({ accessToken: 'fresh.jwt.token', expiresIn: 600 })
    me.mockResolvedValue(OWNER)
    const router = createAppRouter(createMemoryHistory())
    await router.push('/crm/contacts?country=DE')
    expect(router.currentRoute.value.path).toBe('/crm/contacts')
    expect(router.currentRoute.value.query.country).toBe('DE')
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(useAuthStore().user).toEqual(OWNER)
  })

  it('restores only once per page load, however many pages are opened', async () => {
    refresh.mockResolvedValue({ accessToken: 'fresh.jwt.token', expiresIn: 600 })
    me.mockResolvedValue(OWNER)
    const router = createAppRouter(createMemoryHistory())
    await router.push('/crm/contacts')
    await router.push('/dashboard')
    await router.push('/crm/contacts')
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(me).toHaveBeenCalledTimes(1)
  })

  it('a revoked session drops the display cache instead of bouncing around', async () => {
    refresh.mockRejectedValue(new Error('401'))
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ user: OWNER, signedInAt: 1 }))
    const router = createAppRouter(createMemoryHistory())
    await router.push('/dashboard')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull()
    // /login is reached once: the stale cache did not cause a Dashboard → login → Dashboard loop.
    expect(router.currentRoute.value.query.redirect).toBe('/dashboard')
  })

  it('the display cache alone never authorises a protected page', () => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ user: OWNER, signedInAt: 1 }))
    const auth = useAuthStore()
    // Optimistic first paint only; `restored` stays false until the API confirms.
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.restored).toBe(false)
    sessionStorage.setItem(SESSION_KEY, '{"broken"')
    setActivePinia(createPinia())
    expect(useAuthStore().isAuthenticated).toBe(false)
  })
})
