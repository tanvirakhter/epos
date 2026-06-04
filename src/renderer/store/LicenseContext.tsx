import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, call } from '../lib/api'
import type { LicenseInfo } from '@shared/types'

interface LicenseContextValue {
  info: LicenseInfo | null
  loading: boolean
  activate: (key: string) => Promise<void>
  refresh: () => Promise<void>
}

const LicenseContext = createContext<LicenseContextValue | null>(null)

export function LicenseProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [info, setInfo] = useState<LicenseInfo | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      setInfo(await call(api.license.status()))
    } finally {
      setLoading(false)
    }
  }, [])

  const refresh = useCallback(async () => {
    setInfo(await call(api.license.refresh()))
  }, [])

  const activate = useCallback(async (key: string) => {
    setInfo(await call(api.license.activate(key)))
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const value = useMemo<LicenseContextValue>(() => ({ info, loading, activate, refresh }), [info, loading, activate, refresh])
  return <LicenseContext.Provider value={value}>{children}</LicenseContext.Provider>
}

export function useLicense(): LicenseContextValue {
  const ctx = useContext(LicenseContext)
  if (!ctx) throw new Error('useLicense must be used within LicenseProvider')
  return ctx
}
