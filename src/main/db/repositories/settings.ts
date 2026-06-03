import type { Db } from '../connection'
import type { AppSettings } from '@shared/types'

/**
 * Settings are stored as key/value text rows and projected into a typed
 * AppSettings object. Unknown/missing keys fall back to safe defaults so the
 * app never crashes on a partially-populated store.
 */
const DEFAULTS: AppSettings = {
  businessName: 'My Shop',
  currencyCode: 'GBP',
  locale: 'en-GB',
  timezone: 'Europe/London',
  dateStyle: 'medium',
  timeStyle: 'short',
  language: 'en',
  theme: 'dark',
  autoLogoutMinutes: 10,
  taxInclusiveDefault: true,
  receiptHeader: 'My Shop',
  receiptFooter: '',
  printerType: 'none',
  printerTarget: '',
  printerWidth: 42
}

function coerce(raw: Record<string, string>): AppSettings {
  return {
    businessName: raw.businessName ?? DEFAULTS.businessName,
    currencyCode: raw.currencyCode ?? DEFAULTS.currencyCode,
    locale: raw.locale ?? DEFAULTS.locale,
    timezone: raw.timezone ?? DEFAULTS.timezone,
    dateStyle: (raw.dateStyle as AppSettings['dateStyle']) ?? DEFAULTS.dateStyle,
    timeStyle: (raw.timeStyle as AppSettings['timeStyle']) ?? DEFAULTS.timeStyle,
    language: raw.language ?? DEFAULTS.language,
    theme: raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : DEFAULTS.theme,
    autoLogoutMinutes: raw.autoLogoutMinutes != null ? Number(raw.autoLogoutMinutes) : DEFAULTS.autoLogoutMinutes,
    taxInclusiveDefault: raw.taxInclusiveDefault != null ? raw.taxInclusiveDefault === 'true' : DEFAULTS.taxInclusiveDefault,
    receiptHeader: raw.receiptHeader ?? DEFAULTS.receiptHeader,
    receiptFooter: raw.receiptFooter ?? DEFAULTS.receiptFooter,
    printerType: (raw.printerType as AppSettings['printerType']) ?? DEFAULTS.printerType,
    printerTarget: raw.printerTarget ?? DEFAULTS.printerTarget,
    printerWidth: raw.printerWidth != null ? Number(raw.printerWidth) : DEFAULTS.printerWidth
  }
}

export function createSettingsRepo(db: Db) {
  const selectAll = db.prepare('SELECT key, value FROM settings')
  const upsert = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  )

  return {
    get(): AppSettings {
      const rows = selectAll.all() as { key: string; value: string }[]
      const raw: Record<string, string> = {}
      for (const r of rows) raw[r.key] = r.value
      return coerce(raw)
    },

    update(patch: Partial<AppSettings>): AppSettings {
      const tx = db.transaction(() => {
        for (const [key, value] of Object.entries(patch)) {
          if (value === undefined) continue
          upsert.run(key, String(value))
        }
      })
      tx()
      return this.get()
    }
  }
}

export type SettingsRepo = ReturnType<typeof createSettingsRepo>
