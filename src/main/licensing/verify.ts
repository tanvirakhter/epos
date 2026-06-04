import { createPublicKey, verify } from 'node:crypto'
import type { LicensePayload } from '@shared/license'

/**
 * Verify a signed licence token of the form `<payloadB64url>.<signatureB64url>`,
 * where the signature is Ed25519 over the payload bytes. Returns the parsed
 * payload only if the signature is valid for the configured public key — so a
 * tampered or forged "active" token offline is rejected.
 */
export function verifyToken(token: string, publicKeyBase64: string): LicensePayload | null {
  try {
    const [payloadB64, sigB64] = token.split('.')
    if (!payloadB64 || !sigB64) return null
    const payloadBytes = Buffer.from(payloadB64, 'base64url')
    const signature = Buffer.from(sigB64, 'base64url')
    const key = createPublicKey({ key: Buffer.from(publicKeyBase64, 'base64'), format: 'der', type: 'spki' })
    if (!verify(null, payloadBytes, key, signature)) return null
    return JSON.parse(payloadBytes.toString('utf8')) as LicensePayload
  } catch {
    return null
  }
}
