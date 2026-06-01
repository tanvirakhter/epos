import Database from 'better-sqlite3'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

/**
 * Opens (and configures) the SQLite database. A single connection is shared
 * across the main process. better-sqlite3 is synchronous, which suits an
 * offline single-user-per-terminal POS and keeps transactions simple.
 */
export type Db = Database.Database

let instance: Db | null = null

export function openDatabase(filePath: string): Db {
  if (instance) return instance

  const dir = dirname(filePath)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })

  const db = new Database(filePath)
  // Durability + concurrency pragmas suited to a local desktop app.
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 5000')

  instance = db
  return db
}

export function getDatabase(): Db {
  if (!instance) throw new Error('Database has not been opened yet')
  return instance
}

export function closeDatabase(): void {
  if (instance) {
    instance.close()
    instance = null
  }
}
