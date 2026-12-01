import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, getToken, setToken, setUnauthorizedHandler } from '../api/client'
import type { Role, User } from '../api/types'

interface AuthState {
  user: User | null
  /** true while an existing token is being validated on first load */
  checking: boolean
  /** set when the server rejected our token (logged out elsewhere / access removed) */
  sessionMessage: string | null
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [checking, setChecking] = useState(() => Boolean(getToken()))
  const [sessionMessage, setSessionMessage] = useState<string | null>(null)

  const clearSession = useCallback(
    (message: string | null) => {
      setToken(null)
      setUser(null)
      setSessionMessage(message)
      queryClient.clear()
    },
    [queryClient],
  )

  // Any 401 on an authenticated call means our token is no longer valid.
  useEffect(() => {
    setUnauthorizedHandler(() => clearSession('Your session has ended. Please log in again.'))
  }, [clearSession])

  // Restore a previous session.
  useEffect(() => {
    if (!getToken()) return
    api
      .me()
      .then(setUser)
      .catch(() => clearSession(null))
      .finally(() => setChecking(false))
  }, [clearSession])

  const login = useCallback(async (username: string, password: string) => {
    const result = await api.login(username, password)
    setToken(result.token)
    setSessionMessage(null)
    setUser(result.user)
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      /* token may already be invalid - log out locally regardless */
    }
    clearSession(null)
  }, [clearSession])

  const value = useMemo(
    () => ({ user, checking, sessionMessage, login, logout }),
    [user, checking, sessionMessage, login, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

/** Mirrors the backend permission classes (accounts/permissions.py). */
export const can = {
  operate: (role?: Role | null) => role === 'admin' || role === 'technician',
  viewDashboard: (role?: Role | null) => role === 'admin' || role === 'auditor',
  manageUsers: (role?: Role | null) => role === 'admin',
}
