import type { Repositories } from '../db/repositories'
import type { User } from '@shared/types'
import { verifyPin } from '../security/pin'

/**
 * PIN authentication with brute-force protection. After a number of consecutive
 * failed attempts the terminal is locked for a cooldown window. scrypt
 * verification is itself deliberately slow, adding natural rate-limiting.
 */
const MAX_ATTEMPTS = 5
const LOCK_MS = 30_000

export interface LoginOutcome {
  ok: boolean
  user?: User
}

export function createAuthService(repos: Repositories) {
  let failedAttempts = 0
  let lockedUntil = 0

  function login(pin: string): User {
    const now = Date.now()
    if (now < lockedUntil) {
      const secs = Math.ceil((lockedUntil - now) / 1000)
      throw new Error(`Too many incorrect attempts. Try again in ${secs}s.`)
    }

    for (const u of repos.users.listActiveWithHashes()) {
      if (verifyPin(pin, u.pin_hash)) {
        failedAttempts = 0
        return { id: u.id, name: u.name, role: u.role, active: u.active === 1 }
      }
    }

    failedAttempts += 1
    if (failedAttempts >= MAX_ATTEMPTS) {
      lockedUntil = now + LOCK_MS
      failedAttempts = 0
      throw new Error(`Too many incorrect attempts. Locked for ${LOCK_MS / 1000} seconds.`)
    }
    throw new Error(`Incorrect PIN — ${MAX_ATTEMPTS - failedAttempts} attempt(s) left`)
  }

  return { login }
}

export type AuthService = ReturnType<typeof createAuthService>
