import { createHash } from 'node:crypto'

/**
 * Compute the tamper-evident hash for an audit-log entry. Each entry's hash
 * covers the previous entry's hash, forming a chain: altering or deleting any
 * past row breaks every subsequent hash.
 */
export interface AuditHashInput {
  prevHash: string
  at: number
  userId: number | null
  action: string
  detail: string | null
}

export function computeAuditHash(input: AuditHashInput): string {
  const payload = [input.prevHash, input.at, input.userId ?? '', input.action, input.detail ?? ''].join('|')
  return createHash('sha256').update(payload).digest('hex')
}
