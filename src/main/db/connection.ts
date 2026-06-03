import Database from 'better-sqlite3-multiple-ciphers'
import { existsSync, mkdirSync, copyFileSync } from 'node:fs'
import { dirname } from 'node:path'

/**
 * Opens (and configures) the encrypted SQLite database. A single connection is
 * shared across the main process. better-sqlite3-multiple-ciphers provides
 * SQLCipher-compatible encryption at rest via `PRAGMA key`.
 *
 * If a legacy *plaintext* database is found (from before encryption was added),
 * it is transparently migrated to an encrypted copy on first open, keeping a
 * one-time `.plaintext-backup` alongside it.
 */
export type Db = Database.Database

let instance: Db | null = null

function applyKey(db: Db, keyHex: string): void {
  // Hex key form avoids passphrase key-derivation ambiguity.
  db.pragma(`key = "x'${keyHex}'"`)
}

function isReadable(db: Db): boolean {
  try {
    db.prepare('SELECT count(*) FROM sqlite_master').get()
    return true
  } catch {
    return false
  }
}

export function openDatabase(filePath: string, keyHex: string): Db {
  if (instance) return instance

  const dir = dirname(filePath)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })

  const fileExisted = existsSync(filePath)
  let db = new Database(filePath)
  applyKey(db, keyHex)

  if (fileExisted && !isReadable(db)) {
    // The file exists but cannot be read with our key — it is a legacy
    // plaintext database. Encrypt it in place, then reopen.
    db.close()
    migratePlaintextToEncrypted(filePath, keyHex)
    db = new Database(filePath)
    applyKey(db, keyHex)
    if (!isReadable(db)) throw new Error('Failed to open the database after encryption migration')
  }

  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 5000')

  instance = db
  return db
}

function migratePlaintextToEncrypted(filePath: string, keyHex: string): void {
  // Keep a one-time plaintext safety copy, then encrypt the database in place.
  // SQLite3MultipleCiphers' `rekey` encrypts an unencrypted database directly,
  // preserving all data and the schema version.
  copyFileSync(filePath, `${filePath}.plaintext-backup`)

  const plain = new Database(filePath)
  plain.pragma(`rekey = "x'${keyHex}'"`)
  plain.close()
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
