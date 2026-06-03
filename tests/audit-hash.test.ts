import { describe, it, expect } from 'vitest'
import { computeAuditHash } from '../src/main/security/auditHash'

describe('computeAuditHash', () => {
  const base = { prevHash: '', at: 1_700_000_000_000, userId: 1, action: 'sale.create', detail: '#1' }

  it('is deterministic', () => {
    expect(computeAuditHash(base)).toBe(computeAuditHash(base))
  })

  it('changes when any field changes (tamper-evident)', () => {
    const h = computeAuditHash(base)
    expect(computeAuditHash({ ...base, detail: '#2' })).not.toBe(h)
    expect(computeAuditHash({ ...base, action: 'sale.refund' })).not.toBe(h)
    expect(computeAuditHash({ ...base, at: base.at + 1 })).not.toBe(h)
  })

  it('chains: a different previous hash yields a different hash', () => {
    const a = computeAuditHash({ ...base, prevHash: 'aaa' })
    const b = computeAuditHash({ ...base, prevHash: 'bbb' })
    expect(a).not.toBe(b)
  })

  it('produces a 64-char hex sha256 digest', () => {
    expect(computeAuditHash(base)).toMatch(/^[0-9a-f]{64}$/)
  })
})
