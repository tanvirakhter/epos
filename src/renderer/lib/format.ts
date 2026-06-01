import type { AppSettings } from '@shared/types'

export interface Formatters {
  /** Format an integer minor-unit amount as localized currency. */
  money(minor: number): string
  /** Format an epoch-ms timestamp as localized date + time in the set timezone. */
  dateTime(epochMs: number): string
  /** The number of minor units in one major unit for the active currency. */
  minorPerMajor: number
}

/**
 * Build locale-aware formatters from settings. All currency and date display in
 * the app goes through here, so nothing is hard-coded to GBP/en-GB.
 */
export function makeFormatters(settings: AppSettings): Formatters {
  let fractionDigits = 2
  try {
    const resolved = new Intl.NumberFormat(settings.locale, {
      style: 'currency',
      currency: settings.currencyCode
    }).resolvedOptions()
    fractionDigits = resolved.maximumFractionDigits ?? 2
  } catch {
    fractionDigits = 2
  }
  const minorPerMajor = Math.pow(10, fractionDigits)

  const currencyFmt = safeCurrency(settings)
  const dateFmt = safeDateTime(settings)

  return {
    money: (minor: number) => currencyFmt(minor / minorPerMajor),
    dateTime: (epochMs: number) => dateFmt(new Date(epochMs)),
    minorPerMajor
  }
}

function safeCurrency(settings: AppSettings): (n: number) => string {
  try {
    const fmt = new Intl.NumberFormat(settings.locale, {
      style: 'currency',
      currency: settings.currencyCode
    })
    return (n) => fmt.format(n)
  } catch {
    return (n) => `${settings.currencyCode} ${n.toFixed(2)}`
  }
}

function safeDateTime(settings: AppSettings): (d: Date) => string {
  try {
    const fmt = new Intl.DateTimeFormat(settings.locale, {
      dateStyle: settings.dateStyle,
      timeStyle: settings.timeStyle,
      timeZone: settings.timezone
    })
    return (d) => fmt.format(d)
  } catch {
    return (d) => d.toISOString()
  }
}
