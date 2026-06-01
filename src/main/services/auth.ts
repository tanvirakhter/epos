import type { Repositories } from '../db/repositories'
import type { User } from '@shared/types'
import { verifyPin } from '../security/pin'

/**
 * PIN authentication. Iterates active users and verifies the PIN against each
 * stored hash with a constant-time comparison. Returns the matched user (without
 * the hash) or throws on no match.
 */
export function createAuthService(repos: Repositories) {
  function login(pin: string): User {
    const candidates = repos.users.listActiveWithHashes()
    for (const u of candidates) {
      if (verifyPin(pin, u.pin_hash)) {
        return { id: u.id, name: u.name, role: u.role, active: u.active === 1 }
      }
    }
    throw new Error('Incorrect PIN')
  }

  return { login }
}

export type AuthService = ReturnType<typeof createAuthService>
