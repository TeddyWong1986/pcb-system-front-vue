/**
 * Demo sign-in (prototype app.js `LoginPage`). TBD-02: in mock mode any valid email and a password of
 * 8+ characters opens a demo session. The password is only length-checked and never stored or echoed.
 *
 * J05: the mock now mirrors the real auth surface (`API-CONTRACT.md` §2) so the Vue session logic can
 * be exercised without a backend — `GET /auth/csrf`, `POST /auth/login`, `GET /auth/me`,
 * `POST /auth/refresh`, `POST /auth/logout`. The mock has no cookies, so it keeps a demo session flag
 * in `sessionStorage` instead: that is enough to make "reload → refresh → back in" observable in dev.
 */
import type { AuthUser } from '@/api/modules/auth'
import { isValidEmail } from '@/utils/validators'
import type { MockRouter } from '../adapter'
import { fail, ok } from '../util'

export const MIN_PASSWORD_LENGTH = 8

/** Demo session marker; deliberately separate from the store's display cache. */
const MOCK_SESSION_KEY = 'pcb.mock.session'

/** Demo access token; not a JWT and never validated by anything (mock mode only). */
function demoToken(): string {
  return `mock.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 10)}`
}

function readMockUser(): AuthUser | null {
  try {
    const raw = sessionStorage.getItem(MOCK_SESSION_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object') return null
    const u = parsed as Record<string, unknown>
    if (typeof u.email !== 'string' || u.role !== 'OWNER') return null
    return {
      email: u.email,
      displayName: typeof u.displayName === 'string' ? u.displayName : 'Owner',
      role: 'OWNER'
    }
  } catch {
    return null
  }
}

function writeMockUser(user: AuthUser | null): void {
  try {
    if (user) sessionStorage.setItem(MOCK_SESSION_KEY, JSON.stringify(user))
    else sessionStorage.removeItem(MOCK_SESSION_KEY)
  } catch {
    /* storage blocked: the demo session lasts until reload */
  }
}

function unauthorized(): never {
  throw fail(401, 'Authentication required.', { errorKey: 'UNAUTHENTICATED' })
}

/**
 * J02: mock failures now carry the same `details` shape as the Java API — `errorKey` plus
 * `fieldErrors[]` (`M1-CONTRACT-FREEZE.md` D-M1-24). The pre-J02 shape was `{ field: 'email' }`;
 * `VUE-CONTRACT-DIFF.md` D-05 records the change.
 */
export function registerAuthHandlers(router: MockRouter): void {
  // Contract: `data: { csrfToken }`, minLength 16. The real server also sets a cookie; the mock has
  // none, and the HTTP client reads the token from the response instead.
  router.register('GET', '/auth/csrf', () =>
    ok({ csrfToken: `mock-csrf-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}` })
  )

  router.register('POST', '/auth/login', ({ body }) => {
    const b = body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {}
    const email = typeof b.email === 'string' ? b.email.trim() : ''
    const password = typeof b.password === 'string' ? b.password : ''
    const problem = !isValidEmail(email)
      ? { field: 'email', errorKey: 'INVALID_FORMAT', message: 'Enter a valid email address' }
      : password.length < MIN_PASSWORD_LENGTH
        ? { field: 'password', errorKey: 'OUT_OF_RANGE', message: 'At least 8 characters' }
        : null
    if (problem) {
      throw fail(422, 'Request validation failed.', { errorKey: 'VALIDATION_FAILED', fieldErrors: [problem] })
    }
    const user: AuthUser = { email: email.toLowerCase(), displayName: 'Owner', role: 'OWNER' }
    writeMockUser(user)
    // Contract `LoginResult`: the token and its lifetime live beside the profile, not inside it.
    return ok({ user, accessToken: demoToken(), expiresIn: 600 })
  })

  router.register('GET', '/auth/me', () => {
    const user = readMockUser()
    if (!user) unauthorized()
    return ok(user)
  })

  router.register('POST', '/auth/refresh', () => {
    const user = readMockUser()
    if (!user) unauthorized()
    return ok({ accessToken: demoToken(), expiresIn: 600 })
  })

  router.register('POST', '/auth/logout', () => {
    writeMockUser(null)
    return ok(null)
  })
}
