import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { evaluateLicense, type LicensePayload } from '@shared/license'
import type { LicenseInfo } from '@shared/types'
import { verifyToken } from './verify'
import type { LicenseConfig } from './config'

interface Cache {
  token: string
  lastValidatedAt: number
}

/**
 * Online-with-offline-grace licensing client. Activates/validates against the
 * vendor's server, caches the signed token, and falls back to the cached token
 * within the grace window when offline. When licensing is disabled (the default
 * OSS build) every call reports an unrestricted "active" status.
 */
export function createLicenseService(config: LicenseConfig, userDataDir: string) {
  const deviceFile = join(userDataDir, 'device.id')
  const cacheFile = join(userDataDir, 'license.token')

  const deviceId = loadOrCreateDeviceId()

  function loadOrCreateDeviceId(): string {
    try {
      if (existsSync(deviceFile)) return readFileSync(deviceFile, 'utf8').trim()
    } catch {
      /* regenerate below */
    }
    const id = randomUUID()
    writeFileSync(deviceFile, id, { mode: 0o600 })
    return id
  }

  function loadCache(): Cache | null {
    try {
      if (!existsSync(cacheFile)) return null
      return JSON.parse(readFileSync(cacheFile, 'utf8')) as Cache
    } catch {
      return null
    }
  }

  function saveCache(token: string): void {
    writeFileSync(cacheFile, JSON.stringify({ token, lastValidatedAt: Date.now() } satisfies Cache), { mode: 0o600 })
  }

  function verifiedPayload(cache: Cache | null): LicensePayload | null {
    if (!cache) return null
    const payload = verifyToken(cache.token, config.publicKey)
    // Reject tokens minted for a different device.
    if (!payload || payload.deviceId !== deviceId) return null
    return payload
  }

  function info(): LicenseInfo {
    if (!config.enabled) {
      return { enabled: false, deviceId, allowed: true, state: 'active', plan: null, daysLeft: null, message: 'Licensing disabled.', lastValidatedAt: null }
    }
    const cache = loadCache()
    const payload = verifiedPayload(cache)
    const decision = evaluateLicense({
      now: Date.now(),
      payload,
      lastValidatedAt: payload ? (cache?.lastValidatedAt ?? null) : null,
      graceMs: config.graceMs
    })
    return {
      enabled: true,
      deviceId,
      allowed: decision.allowed,
      state: decision.state,
      plan: payload?.plan ?? null,
      daysLeft: decision.daysLeft,
      message: decision.message,
      lastValidatedAt: cache?.lastValidatedAt ?? null
    }
  }

  async function callServer(path: string, body: Record<string, unknown>): Promise<void> {
    if (!config.serverUrl) throw new Error('No licence server configured')
    const res = await fetch(`${config.serverUrl.replace(/\/$/, '')}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceId, ...body }),
      signal: AbortSignal.timeout(8000)
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new Error(text || `Licence server error (${res.status})`)
    }
    const data = (await res.json()) as { token?: string }
    if (!data.token || !verifyToken(data.token, config.publicKey)) throw new Error('Invalid licence response')
    saveCache(data.token)
  }

  return {
    deviceId,
    info,
    /** Best-effort refresh; swallows network errors so the cached/grace state stands. */
    async refresh(): Promise<LicenseInfo> {
      if (config.enabled) {
        try {
          await callServer('/validate', {})
        } catch {
          /* offline — rely on cache + grace */
        }
      }
      return info()
    },
    async activate(key: string): Promise<LicenseInfo> {
      if (config.enabled) await callServer('/activate', { key })
      return info()
    }
  }
}

export type LicenseService = ReturnType<typeof createLicenseService>
