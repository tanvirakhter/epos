import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

/**
 * PIN hashing using scrypt (built into Node — no native dependency).
 * Stored format: "scrypt$<saltHex>$<hashHex>". PINs are never stored in plain
 * text. Note: short numeric PINs are inherently low-entropy; this protects the
 * at-rest store but is not a substitute for real authentication (see README).
 */
const KEYLEN = 32
const SALT_BYTES = 16

export function hashPin(pin: string): string {
  const salt = randomBytes(SALT_BYTES)
  const derived = scryptSync(pin, salt, KEYLEN)
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`
}

export function verifyPin(pin: string, stored: string): boolean {
  const parts = stored.split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const salt = Buffer.from(parts[1]!, 'hex')
  const expected = Buffer.from(parts[2]!, 'hex')
  const derived = scryptSync(pin, salt, expected.length)
  // Constant-time comparison to avoid timing leaks.
  if (derived.length !== expected.length) return false
  return timingSafeEqual(derived, expected)
}
