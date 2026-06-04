import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import i18n from '../i18n'
import { api, call } from '../lib/api'
import { makeFormatters, type Formatters } from '../lib/format'
import type { AppSettings } from '@shared/types'

interface SettingsContextValue {
  settings: AppSettings | null
  format: Formatters | null
  reload: () => Promise<void>
  update: (patch: Partial<AppSettings>) => Promise<void>
  toggleTheme: () => Promise<void>
}

function applyTheme(theme: 'light' | 'dark'): void {
  document.documentElement.setAttribute('data-theme', theme)
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [settings, setSettings] = useState<AppSettings | null>(null)

  const applyFromSettings = useCallback((s: AppSettings) => {
    setSettings(s)
    applyTheme(s.theme)
    if (s.language && i18n.language !== s.language) void i18n.changeLanguage(s.language)
  }, [])

  const reload = useCallback(async () => {
    applyFromSettings(await call(api.settings.get()))
  }, [applyFromSettings])

  const update = useCallback(
    async (patch: Partial<AppSettings>) => {
      applyFromSettings(await call(api.settings.update(patch)))
    },
    [applyFromSettings]
  )

  const toggleTheme = useCallback(async () => {
    const prev = settings?.theme ?? 'dark'
    const next = prev === 'dark' ? 'light' : 'dark'
    applyTheme(next) // optimistic — instant feedback
    try {
      await update({ theme: next })
    } catch {
      applyTheme(prev) // revert on failure (e.g. not signed in)
    }
  }, [settings?.theme, update])

  useEffect(() => {
    void reload()
  }, [reload])

  const format = useMemo(() => (settings ? makeFormatters(settings) : null), [settings])

  const value = useMemo<SettingsContextValue>(
    () => ({ settings, format, reload, update, toggleTheme }),
    [settings, format, reload, update, toggleTheme]
  )

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider')
  return ctx
}

/** Convenience hook that asserts settings + formatters are loaded. */
export function useReadySettings(): { settings: AppSettings; format: Formatters } {
  const { settings, format } = useSettings()
  if (!settings || !format) throw new Error('Settings not loaded yet')
  return { settings, format }
}
