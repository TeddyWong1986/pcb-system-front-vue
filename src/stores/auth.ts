/**
 * Owner session (VUE-IMPLEMENTATION-TASKS T04). TBD-02: protocol not defined — the demo session
 * lives in sessionStorage (closing the browser tab ends it). Only the user profile is stored:
 * never the password, never a token.
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { authApi, type AuthUser, type LoginPayload } from '@/api/modules/auth'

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
  const session = ref<StoredSession | null>(readSession())
  const isAuthenticated = computed(() => session.value !== null)
  const user = computed(() => session.value?.user ?? null)

  /** Sign in. Throws ApiError on failure (validation 400, mock failure 503, …). */
  async function login(payload: LoginPayload): Promise<AuthUser> {
    const signedIn = await authApi.login({ email: payload.email.trim(), password: payload.password })
    session.value = { user: signedIn, signedInAt: Date.now() }
    writeSession(session.value)
    return signedIn
  }

  /** Drop the local session (also used when the API answers 401). */
  function clear(): void {
    session.value = null
    writeSession(null)
  }

  /** Sign out: tell the server (best effort), always end the local session. */
  async function logout(): Promise<void> {
    try {
      await authApi.logout()
    } catch {
      /* the local session ends anyway */
    } finally {
      clear()
    }
  }

  return { session, isAuthenticated, user, login, logout, clear }
})
