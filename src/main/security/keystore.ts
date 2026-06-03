import { safeStorage } from 'electron'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Manages the database encryption key. A random 256-bit key is generated once
 * and stored under the user-data directory, encrypted with Electron's
 * `safeStorage` (backed by the OS keychain / DPAPI / libsecret where available).
 *
 * If OS encryption is unavailable (e.g. a Linux box with no keyring), the key
 * falls back to a 0600 plaintext file — the database is still encrypted, but the
 * key is protected only by filesystem permissions. This is logged by the caller.
 */
export interface KeyResult {
  keyHex: string
  /** false when the key had to be stored without OS-level protection. */
  osProtected: boolean
}

export function getOrCreateDbKey(userDataDir: string): KeyResult {
  const keyFile = join(userDataDir, 'epos.key')
  const canEncrypt = safeStorage.isEncryptionAvailable()

  if (existsSync(keyFile)) {
    const raw = readFileSync(keyFile)
    if (canEncrypt) {
      try {
        return { keyHex: safeStorage.decryptString(raw), osProtected: true }
      } catch {
        /* not OS-encrypted, or different keychain — try plaintext below */
      }
    }
    const text = raw.toString('utf8').trim()
    if (/^[0-9a-f]{64}$/i.test(text)) return { keyHex: text, osProtected: false }
  }

  const keyHex = randomBytes(32).toString('hex')
  if (canEncrypt) {
    writeFileSync(keyFile, safeStorage.encryptString(keyHex), { mode: 0o600 })
    return { keyHex, osProtected: true }
  }
  writeFileSync(keyFile, keyHex, { mode: 0o600 })
  return { keyHex, osProtected: false }
}
