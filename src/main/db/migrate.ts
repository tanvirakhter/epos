import type { Db } from './connection'
import { migrations } from './migrations'

/**
 * Minimal forward-only migration runner. Each migration has a numeric version
 * and an `up(db)` function. The current schema version is tracked in
 * `user_version` (a SQLite built-in pragma), so applying migrations is
 * idempotent: re-running only executes versions newer than the recorded one.
 * All pending migrations run inside a single transaction.
 */
export function runMigrations(db: Db): { from: number; to: number; applied: number[] } {
  const current = db.pragma('user_version', { simple: true }) as number
  const pending = migrations
    .filter((m) => m.version > current)
    .sort((a, b) => a.version - b.version)

  if (pending.length === 0) {
    return { from: current, to: current, applied: [] }
  }

  const applied: number[] = []
  const tx = db.transaction(() => {
    for (const m of pending) {
      m.up(db)
      // user_version only accepts a literal integer, not a bound parameter.
      db.pragma(`user_version = ${m.version}`)
      applied.push(m.version)
    }
  })
  tx()

  const to = pending[pending.length - 1]!.version
  return { from: current, to, applied }
}
