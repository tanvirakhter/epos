import { existsSync, mkdirSync, readdirSync, statSync, rmSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Db } from '../db/connection'
import type { BackupInfo } from '@shared/types'

/**
 * Local database backups. Uses better-sqlite3's online `backup()` (which
 * checkpoints WAL and copies the encrypted pages, so backups stay encrypted),
 * keeps a rotating window of the most recent copies, and can make a daily
 * backup automatically at startup. Restore replaces the live DB file — the
 * caller must close the connection and relaunch the app afterwards.
 */
const KEEP = 14
const DAILY_MS = 20 * 60 * 60 * 1000

export function createBackupService(db: Db, dbPath: string, backupsDir: string) {
  if (!existsSync(backupsDir)) mkdirSync(backupsDir, { recursive: true })

  function list(): BackupInfo[] {
    return readdirSync(backupsDir)
      .filter((f) => f.startsWith('epos-') && f.endsWith('.sqlite'))
      .map((f) => {
        const path = join(backupsDir, f)
        return { file: f, path, at: statSync(path).mtimeMs }
      })
      .sort((a, b) => b.at - a.at)
  }

  function rotate(): void {
    for (const b of list().slice(KEEP)) {
      try {
        rmSync(b.path)
      } catch {
        /* best effort */
      }
    }
  }

  function backupNow(): BackupInfo {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const file = `epos-${stamp}.sqlite`
    const path = join(backupsDir, file)
    // Flush the WAL into the main file, then copy it. Because the database is
    // encrypted at rest, the copied file is an encrypted backup using the same
    // key (the online backup() API can't copy across encrypted/plaintext).
    db.pragma('wal_checkpoint(TRUNCATE)')
    copyFileSync(dbPath, path)
    rotate()
    return { file, path, at: Date.now() }
  }

  function autoDaily(): void {
    const latest = list()[0]
    if (!latest || Date.now() - latest.at > DAILY_MS) backupNow()
  }

  /** Overwrite the live DB file with a backup. Caller closes + relaunches. */
  function restore(fromPath: string): void {
    if (!existsSync(fromPath)) throw new Error('Backup file not found')
    for (const ext of ['-wal', '-shm']) {
      const p = dbPath + ext
      if (existsSync(p)) rmSync(p)
    }
    copyFileSync(fromPath, dbPath)
  }

  return { list, backupNow, autoDaily, restore }
}

export type BackupService = ReturnType<typeof createBackupService>
