/**
 * Auth API. TBD-02: the authentication protocol (session cookie / token, MFA, recovery) is not
 * defined yet. Both endpoints are candidates; no token or password is ever kept by the front end.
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

export interface AuthApi {
  login(payload: LoginPayload): Promise<AuthUser>
  logout(): Promise<void>
}

export function createAuthApi(client: ApiClient): AuthApi {
  return {
    // candidate endpoint (API-SPEC §11) — TBD-02
    login: (payload) => client.post<AuthUser>('/auth/login', payload),
    // candidate endpoint (API-SPEC §11) — TBD-02
    logout: () => client.post<void>('/auth/logout')
  }
}

export const authApi: AuthApi = createAuthApi(api)
