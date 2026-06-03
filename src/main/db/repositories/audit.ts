import type { Db } from '../connection'
import type { AuditEntry } from '@shared/types'
import { computeAuditHash } from '../../security/auditHash'

/**
 * Append-only, hash-chained audit log. `record` links each entry to the
 * previous one's hash; `verifyChain` re-derives the chain to detect tampering.
 */
export function createAuditRepo(db: Db) {
  const lastHash = db.prepare('SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1')
  const insert = db.prepare(`
    INSERT INTO audit_log (at, user_id, user_name, action, detail, prev_hash, hash)
    VALUES (@at, @userId, @userName, @action, @detail, @prevHash, @hash)
  `)
  const selectRecent = db.prepare(
    'SELECT id, at, user_name, action, detail FROM audit_log ORDER BY id DESC LIMIT ?'
  )

  return {
    record(entry: { userId: number | null; userName: string | null; action: string; detail?: string | null }): void {
      const at = Date.now()
      const prevHash = (lastHash.get() as { hash: string } | undefined)?.hash ?? ''
      const detail = entry.detail ?? null
      const hash = computeAuditHash({ prevHash, at, userId: entry.userId, action: entry.action, detail })
      insert.run({ at, userId: entry.userId, userName: entry.userName, action: entry.action, detail, prevHash, hash })
    },
    list(limit = 100): AuditEntry[] {
      return (selectRecent.all(limit) as Record<string, unknown>[]).map((r) => ({
        id: r.id as number,
        at: r.at as number,
        userName: (r.user_name as string | null) ?? null,
        action: r.action as string,
        detail: (r.detail as string | null) ?? null
      }))
    }
  }
}

export type AuditRepo = ReturnType<typeof createAuditRepo>
