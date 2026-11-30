/**
 * Demo sign-in (prototype app.js `LoginPage`). TBD-02: in mock mode any valid email and a password of
 * 8+ characters opens a demo session. The password is only length-checked and never stored or echoed.
 */
import type { AuthUser } from '@/api/modules/auth'
import { isValidEmail } from '@/utils/validators'
import type { MockRouter } from '../adapter'
import { fail, ok } from '../util'

export const MIN_PASSWORD_LENGTH = 8

export function registerAuthHandlers(router: MockRouter): void {
  router.register('POST', '/auth/login', ({ body }) => {
    const b = body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {}
    const email = typeof b.email === 'string' ? b.email.trim() : ''
    const password = typeof b.password === 'string' ? b.password : ''
    if (!isValidEmail(email)) throw fail(400, 'Enter a valid email address', { field: 'email' })
    if (password.length < MIN_PASSWORD_LENGTH) throw fail(400, 'At least 8 characters', { field: 'password' })
    const user: AuthUser = { email: email.toLowerCase(), displayName: 'Owner', role: 'OWNER' }
    return ok(user)
  })

  router.register('POST', '/auth/logout', () => ok(null))
}
