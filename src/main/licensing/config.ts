import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Licensing is OFF by default so the open-source build runs unrestricted.
 * Commercial builds enable it via either:
 *   - a `licensing.json` placed in the packaged resources directory, or
 *   - environment variables (handy in dev): EPOS_LICENSING=true,
 *     EPOS_LICENSE_SERVER, EPOS_LICENSE_PUBKEY (base64 SPKI Ed25519),
 *     EPOS_LICENSE_GRACE_DAYS.
 */
export interface LicenseConfig {
  enabled: boolean
  serverUrl: string
  /** Base64 SPKI Ed25519 public key used to verify signed licence tokens. */
  publicKey: string
  graceMs: number
}

const DAY = 24 * 60 * 60 * 1000

export function loadLicenseConfig(resourcesPath: string): LicenseConfig {
  const fromFile = readConfigFile(join(resourcesPath, 'licensing.json'))
  if (fromFile) return fromFile

  const enabled = process.env.EPOS_LICENSING === 'true'
  return {
    enabled,
    serverUrl: process.env.EPOS_LICENSE_SERVER ?? '',
    publicKey: process.env.EPOS_LICENSE_PUBKEY ?? '',
    graceMs: Number(process.env.EPOS_LICENSE_GRACE_DAYS ?? '7') * DAY
  }
}

function readConfigFile(path: string): LicenseConfig | null {
  try {
    if (!existsSync(path)) return null
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Partial<LicenseConfig> & { graceDays?: number }
    if (!raw.enabled) return null
    return {
      enabled: true,
      serverUrl: raw.serverUrl ?? '',
      publicKey: raw.publicKey ?? '',
      graceMs: (raw.graceDays ?? 7) * DAY
    }
  } catch {
    return null
  }
}
