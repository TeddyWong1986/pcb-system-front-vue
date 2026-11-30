import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '@/router'
import { APP_TITLE, documentTitle, resolveGuard, safeRedirect } from '@/router/guards'
import { useAuthStore, SESSION_KEY } from '@/stores/auth'

const page = (path: string, isPublic = false) => ({ path, fullPath: path, meta: { public: isPublic } })

beforeEach(() => {
  sessionStorage.clear()
  setActivePinia(createPinia())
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

describe('router/guards — navigation (T04)', () => {
  it('opening /crm/contacts signed out → login → back to /crm/contacts', async () => {
    const router = createAppRouter(createMemoryHistory())
    await router.push('/crm/contacts')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/crm/contacts')

    const auth = useAuthStore()
    auth.session = { user: { email: 'owner@demo.example', displayName: 'Owner', role: 'OWNER' }, signedInAt: 1 }
    await router.replace(safeRedirect(router.currentRoute.value.query.redirect))
    expect(router.currentRoute.value.path).toBe('/crm/contacts')
    expect(document.title).toBe(`Contacts · ${APP_TITLE}`)

    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/dashboard')
  })

  it('a session saved in sessionStorage survives a reload (new store)', () => {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ user: { email: 'owner@demo.example', displayName: 'Owner', role: 'OWNER' }, signedInAt: 1 })
    )
    expect(useAuthStore().isAuthenticated).toBe(true)
    sessionStorage.setItem(SESSION_KEY, '{"broken"')
    setActivePinia(createPinia())
    expect(useAuthStore().isAuthenticated).toBe(false)
  })
})
