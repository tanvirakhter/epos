import { describe, it, expect } from 'vitest'
import { generateKeyPairSync, sign as edSign } from 'node:crypto'
import { verifyToken } from '../src/main/licensing/verify'
import type { LicensePayload } from '@shared/license'

// Mint a token exactly as the reference server does.
function mint(payload: LicensePayload, privateKey: ReturnType<typeof generateKeyPairSync>['privateKey']): string {
  const bytes = Buffer.from(JSON.stringify(payload), 'utf8')
  const sig = edSign(null, bytes, privateKey)
  return `${bytes.toString('base64url')}.${Buffer.from(sig).toString('base64url')}`
}

describe('verifyToken (Ed25519)', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const pub = publicKey.export({ format: 'der', type: 'spki' }).toString('base64')
  const payload: LicensePayload = { deviceId: 'dev-1', status: 'active', plan: 'monthly', periodEndsAt: 9_999_999_999_999, issuedAt: 1 }

  it('accepts a correctly signed token', () => {
    expect(verifyToken(mint(payload, privateKey), pub)).toMatchObject({ deviceId: 'dev-1', status: 'active' })
  })

  it('rejects a token signed by a different key', () => {
    const other = generateKeyPairSync('ed25519')
    expect(verifyToken(mint(payload, other.privateKey), pub)).toBeNull()
  })

  it('rejects a tampered payload', () => {
    const token = mint(payload, privateKey)
    const [, sig] = token.split('.')
    const forged = Buffer.from(JSON.stringify({ ...payload, status: 'active', periodEndsAt: 0 }), 'utf8').toString('base64url')
    expect(verifyToken(`${forged}.${sig}`, pub)).toBeNull()
  })

  it('rejects malformed tokens', () => {
    expect(verifyToken('garbage', pub)).toBeNull()
    expect(verifyToken('', pub)).toBeNull()
  })
})
