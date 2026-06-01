import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { api, call } from '../lib/api'
import type { User } from '@shared/types'

interface AuthContextValue {
  user: User | null
  login: (pin: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [user, setUser] = useState<User | null>(null)

  const login = useCallback(async (pin: string) => {
    const u = await call(api.auth.login(pin))
    setUser(u)
  }, [])

  const logout = useCallback(() => {
    void api.auth.logout()
    setUser(null)
  }, [])

  const value = useMemo<AuthContextValue>(() => ({ user, login, logout }), [user, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
