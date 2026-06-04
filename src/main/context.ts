import { openDatabase, type Db } from './db/connection'
import { runMigrations } from './db/migrate'
import { createRepositories, type Repositories } from './db/repositories'
import { createSalesService, type SalesService } from './services/sales'
import { createAuthService, type AuthService } from './services/auth'
import { createReportsService, type ReportsService } from './services/reports'
import { createPrintingService, type PrintingService } from './services/printing'
import { createImagesService, type ImagesService } from './services/images'
import { createStockService, type StockService } from './services/stock'
import { createCashService, type CashService } from './services/cash'
import { createBackupService, type BackupService } from './services/backup'
import type { LicenseService } from './licensing/service'
import { dirname, join } from 'node:path'
import type { User } from '@shared/types'

/**
 * The authenticated session for this terminal. Set on a successful PIN login
 * and cleared on logout. Role checks in the IPC layer read from here so they
 * cannot be bypassed by calling window.api directly from the renderer.
 */
export interface Session {
  user: User | null
}

export interface AppContext {
  db: Db
  repos: Repositories
  sales: SalesService
  auth: AuthService
  reports: ReportsService
  printing: PrintingService
  images: ImagesService
  stock: StockService
  cash: CashService
  backup: BackupService
  license: LicenseService
  dbPath: string
  session: Session
}

/**
 * Opens the database, applies migrations (which also seed first-run data),
 * and wires the repositories and services together.
 */
export function createAppContext(dbPath: string, imagesDir: string, dbKeyHex: string, license: LicenseService): AppContext {
  const db = openDatabase(dbPath, dbKeyHex)
  const migration = runMigrations(db)
  if (migration.applied.length > 0) {
    console.log(`[db] migrated ${migration.from} -> ${migration.to} (${migration.applied.join(', ')})`)
  }

  const repos = createRepositories(db)
  return {
    db,
    repos,
    sales: createSalesService(db, repos),
    auth: createAuthService(repos),
    reports: createReportsService(repos),
    printing: createPrintingService(repos),
    images: createImagesService(imagesDir),
    stock: createStockService(db, repos),
    cash: createCashService(repos),
    backup: createBackupService(db, dbPath, join(dirname(dbPath), 'backups')),
    license,
    dbPath,
    session: { user: null }
  }
}
