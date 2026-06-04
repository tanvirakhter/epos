import { ipcMain, app, dialog } from 'electron'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import log from 'electron-log/main'
import type { AppContext } from '../context'
import { closeDatabase } from '../db/connection'
import { toCsv } from '@shared/csv'
import { CH } from '@shared/ipc-channels'
import type {
  ApiResult,
  AppSettings,
  CartLineInput,
  CashMovementInput,
  CategoryInput,
  CloseSessionInput,
  CreateRefundInput,
  CreateSaleInput,
  CustomerInput,
  DateRange,
  Discount,
  ItemInput,
  OpenSessionInput,
  ParkedSalePayload,
  StockAdjustmentInput,
  TaxRateInput,
  UserInput
} from '@shared/types'
import { hashPin } from '../security/pin'
import { validatePin } from '@shared/validation'

/**
 * Wrap a handler so every IPC call resolves to a discriminated ApiResult.
 * Errors (validation, DB constraint violations, print failures) become
 * { ok: false, error } instead of crashing the renderer or main process.
 */
function handle<T>(channel: string, fn: (...args: unknown[]) => T | Promise<T>): void {
  ipcMain.handle(channel, async (_event, ...args): Promise<ApiResult<T>> => {
    try {
      const data = await fn(...args)
      return { ok: true, data }
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Unexpected error'
      console.error(`[ipc] ${channel} failed:`, err)
      return { ok: false, error }
    }
  })
}

/** Maximum report window a cashier may query: a single day (with slack). */
const CASHIER_RANGE_MAX_MS = 26 * 60 * 60 * 1000

/** Prompt for a save location and write CSV; returns the path or null if cancelled. */
async function saveCsv(csv: string, defaultName: string): Promise<string | null> {
  const res = await dialog.showSaveDialog({
    title: 'Export CSV',
    defaultPath: join(app.getPath('documents'), defaultName),
    filters: [{ name: 'CSV', extensions: ['csv'] }]
  })
  if (res.canceled || !res.filePath) return null
  await writeFile(res.filePath, csv, 'utf8')
  return res.filePath
}

export function registerIpcHandlers(ctx: AppContext): void {
  const { repos } = ctx

  /** Throw unless an admin is logged in. Authoritative role gate. */
  function requireAdmin(): void {
    const role = ctx.session.user?.role
    if (role !== 'admin') throw new Error('Administrator privileges are required for this action')
  }

  /** Throw unless someone is logged in. */
  function requireUser(): void {
    if (!ctx.session.user) throw new Error('You must be signed in')
  }

  /** Append a tamper-evident audit entry attributed to the current user. */
  function audit(action: string, detail?: string): void {
    repos.audit.record({
      userId: ctx.session.user?.id ?? null,
      userName: ctx.session.user?.name ?? null,
      action,
      detail: detail ?? null
    })
  }

  /**
   * Cashiers may only see today's figures. Reject ranges that span more than a
   * day or that don't end at (around) the present moment.
   */
  function guardReportRange(range: DateRange): void {
    if (ctx.session.user?.role === 'admin') return
    const duration = range.to - range.from
    const endsNow = range.to >= Date.now() - 5 * 60 * 1000
    if (duration <= 0 || duration > CASHIER_RANGE_MAX_MS || !endsNow) {
      throw new Error('Cashiers can only view the current day. Ask an administrator for longer periods.')
    }
  }

  // --- Settings ---
  handle(CH.settingsGet, () => repos.settings.get())
  // Cosmetic, per-terminal preferences any signed-in user may change; all other
  // settings require an administrator.
  const COSMETIC_SETTINGS = ['theme']
  handle(CH.settingsUpdate, (patch) => {
    const p = patch as Partial<AppSettings>
    const keys = Object.keys(p)
    const onlyCosmetic = keys.length > 0 && keys.every((k) => COSMETIC_SETTINGS.includes(k))
    if (onlyCosmetic) requireUser()
    else {
      requireAdmin()
      audit('settings.update', keys.join(', '))
    }
    return repos.settings.update(p)
  })

  // --- Tax rates (admin only for changes) ---
  handle(CH.taxRatesList, () => repos.taxRates.list())
  handle(CH.taxRatesCreate, (input) => {
    requireAdmin()
    return repos.taxRates.create(input as TaxRateInput)
  })
  handle(CH.taxRatesUpdate, (id, input) => {
    requireAdmin()
    return repos.taxRates.update(id as number, input as Partial<TaxRateInput>)
  })
  handle(CH.taxRatesRemove, (id) => {
    requireAdmin()
    repos.taxRates.remove(id as number)
    return true as const
  })

  // --- Categories (admin only for changes) ---
  handle(CH.categoriesList, () => repos.categories.list())
  handle(CH.categoriesCreate, (input) => {
    requireAdmin()
    return repos.categories.create(input as CategoryInput)
  })
  handle(CH.categoriesUpdate, (id, input) => {
    requireAdmin()
    return repos.categories.update(id as number, input as Partial<CategoryInput>)
  })
  handle(CH.categoriesRemove, (id) => {
    requireAdmin()
    repos.categories.remove(id as number)
    return true as const
  })

  // --- Items (read for all; changes are admin only) ---
  handle(CH.itemsList, () => repos.items.list())
  handle(CH.itemsFindByBarcode, (barcode) => repos.items.findByBarcode(barcode as string))
  handle(CH.itemsCreate, (input) => {
    requireAdmin()
    return repos.items.create(input as ItemInput)
  })
  handle(CH.itemsUpdate, async (id, input) => {
    requireAdmin()
    const patch = input as Partial<ItemInput>
    const before = repos.items.getById(id as number)
    const updated = repos.items.update(id as number, patch)
    // If the image was replaced or cleared, delete the now-orphaned old file.
    if (before && before.image && before.image !== updated.image) {
      await ctx.images.remove(before.image)
    }
    return updated
  })
  handle(CH.itemsRemove, async (id) => {
    requireAdmin()
    const before = repos.items.getById(id as number)
    repos.items.remove(id as number)
    if (before?.image) await ctx.images.remove(before.image)
    return true as const
  })
  handle(CH.itemsSaveImage, (dataBase64, mime) => {
    requireAdmin()
    return ctx.images.save(dataBase64 as string, mime as string)
  })

  // --- Customers ---
  handle(CH.customersList, () => repos.customers.list())
  handle(CH.customersCreate, (input) => repos.customers.create(input as CustomerInput))
  handle(CH.customersUpdate, (id, input) => repos.customers.update(id as number, input as Partial<CustomerInput>))
  handle(CH.customersRemove, (id) => {
    repos.customers.remove(id as number)
    return true as const
  })

  // --- Users (admin only; PIN validated + hashed here, raw PIN never persisted) ---
  handle(CH.usersList, () => {
    requireAdmin()
    return repos.users.list()
  })
  handle(CH.usersCreate, (input) => {
    requireAdmin()
    const u = input as UserInput
    const pin = validatePin(u.pin)
    if (!pin.ok) throw new Error(pin.error)
    const created = repos.users.create({ name: u.name, role: u.role, active: u.active, pinHash: hashPin(u.pin) })
    audit('user.create', `${created.name} (${created.role})`)
    return created
  })
  handle(CH.usersUpdate, (id, input) => {
    requireAdmin()
    const u = input as Partial<UserInput>
    // Prevent locking everyone out: don't let the last active admin be
    // deactivated or demoted.
    const before = repos.users.getById(id as number)
    if (before?.role === 'admin' && before.active) {
      const stillActiveAdmin = (u.role ?? 'admin') === 'admin' && (u.active ?? true)
      if (!stillActiveAdmin && repos.users.activeAdminCount() <= 1) {
        throw new Error('Cannot deactivate or demote the last administrator')
      }
    }
    let pinHash: string | undefined
    if (u.pin !== undefined && u.pin !== '') {
      const pin = validatePin(u.pin)
      if (!pin.ok) throw new Error(pin.error)
      pinHash = hashPin(u.pin)
    }
    const updated = repos.users.update(id as number, { name: u.name, role: u.role, active: u.active, pinHash })
    audit('user.update', `${updated.name}${pinHash ? ' (PIN changed)' : ''}`)
    return updated
  })
  handle(CH.usersRemove, (id) => {
    requireAdmin()
    const before = repos.users.getById(id as number)
    if (before?.role === 'admin' && before.active && repos.users.activeAdminCount() <= 1) {
      throw new Error('Cannot remove the last administrator')
    }
    repos.users.remove(id as number)
    audit('user.remove', `#${id}`)
    return true as const
  })

  // --- Auth (login establishes the terminal session; logout clears it) ---
  handle(CH.authLogin, (pin) => {
    const v = validatePin(pin as string)
    if (!v.ok) throw new Error(v.error)
    const user = ctx.auth.login(pin as string)
    ctx.session.user = user
    audit('auth.login', user.role)
    return user
  })
  handle(CH.authLogout, () => {
    audit('auth.logout')
    ctx.session.user = null
    return true as const
  })

  // --- Sales ---
  handle(CH.salesQuote, (lines, cartDiscount) =>
    ctx.sales.quote(lines as CartLineInput[], cartDiscount as Discount | undefined)
  )
  handle(CH.salesCreate, (input) => {
    const sale = ctx.sales.create(input as CreateSaleInput)
    audit('sale.create', `#${sale.id} total=${sale.totalMinor}`)
    return sale
  })
  handle(CH.salesGet, (id) => {
    const sale = repos.sales.getById(id as number)
    if (!sale) throw new Error('Sale not found')
    return sale
  })
  handle(CH.salesRefunded, (id) => repos.sales.refundedQuantities(id as number))
  handle(CH.salesHistory, (range) => {
    guardReportRange(range as DateRange)
    return repos.sales.history(range as DateRange)
  })
  handle(CH.salesRefund, (input) => {
    requireUser()
    const sale = ctx.sales.refund(input as CreateRefundInput)
    audit('sale.refund', `#${sale.id} of #${sale.originalSaleId} total=${sale.totalMinor}`)
    return sale
  })

  // --- Stock control (changes & ledger are admin only; low-stock is read) ---
  handle(CH.stockAdjust, (input) => {
    requireAdmin()
    const i = input as StockAdjustmentInput
    const item = ctx.stock.adjust(i, ctx.session.user!.id)
    audit('stock.adjust', `${item.name} ${i.delta > 0 ? '+' : ''}${i.delta} (${i.reason})`)
    return item
  })
  handle(CH.stockMovements, (itemId) => {
    requireAdmin()
    return ctx.stock.movements(itemId as number)
  })
  handle(CH.stockLow, () => ctx.stock.lowStock())

  // --- Cash sessions / shifts ---
  handle(CH.cashCurrent, () => ctx.cash.current())
  handle(CH.cashOpen, (input) => {
    requireUser()
    const s = ctx.cash.open(input as OpenSessionInput)
    audit('cash.open', `float=${s.session.openingFloatMinor}`)
    return s
  })
  handle(CH.cashMovement, (input) => {
    requireUser()
    const i = input as CashMovementInput
    const s = ctx.cash.movement(i)
    audit('cash.movement', `${i.type} ${i.amountMinor} (${i.reason})`)
    return s
  })
  handle(CH.cashClose, (input) => {
    requireUser()
    const s = ctx.cash.close(input as CloseSessionInput)
    audit('cash.close', `#${s.id} variance=${s.varianceMinor}`)
    return s
  })
  handle(CH.cashHistory, (range) => {
    requireAdmin()
    return ctx.cash.history(range as DateRange)
  })

  // --- Parked (held) sales ---
  handle(CH.parkedList, () => repos.parkedSales.list())
  handle(CH.parkedPark, (label, payload, userId) => {
    requireUser()
    return repos.parkedSales.park(label as string, payload as ParkedSalePayload, userId as number, Date.now())
  })
  handle(CH.parkedRemove, (id) => {
    repos.parkedSales.remove(id as number)
    return true as const
  })

  // --- Reports (cashiers limited to the current day) ---
  handle(CH.reportsZ, (range) => {
    guardReportRange(range as DateRange)
    return ctx.reports.zReport(range as DateRange)
  })
  handle(CH.reportsDashboard, (range) => {
    guardReportRange(range as DateRange)
    return ctx.reports.dashboard(range as DateRange)
  })

  // --- Audit log (admin only) ---
  handle(CH.auditList, (limit) => {
    requireAdmin()
    return repos.audit.list((limit as number | undefined) ?? 100)
  })

  // --- Backups (admin only) ---
  handle(CH.backupList, () => {
    requireAdmin()
    return ctx.backup.list()
  })
  handle(CH.backupNow, () => {
    requireAdmin()
    const info = ctx.backup.backupNow()
    audit('backup.create', info.file)
    return info
  })
  handle(CH.backupRestore, async () => {
    requireAdmin()
    const res = await dialog.showOpenDialog({
      title: 'Restore database from backup',
      properties: ['openFile'],
      filters: [{ name: 'Epos backup', extensions: ['sqlite'] }]
    })
    if (res.canceled || !res.filePaths[0]) return false
    audit('backup.restore', res.filePaths[0])
    ctx.backup.restore(res.filePaths[0])
    closeDatabase()
    app.relaunch()
    app.exit(0)
    return true
  })

  // --- Data export (admin only) ---
  handle(CH.dataExportSales, async (range) => {
    requireAdmin()
    const sales = repos.sales.history(range as DateRange)
    const csv = toCsv(
      ['Receipt', 'Type', 'DateTimeISO', 'Cashier', 'Items', 'TotalMinor'],
      sales.map((s) => [s.id, s.type, new Date(s.createdAt).toISOString(), s.userName, s.itemCount, s.totalMinor])
    )
    return saveCsv(csv, 'epos-sales.csv')
  })
  handle(CH.dataExportItems, async () => {
    requireAdmin()
    const items = repos.items.list()
    const cats = new Map(repos.categories.list().map((c) => [c.id, c.name]))
    const rates = new Map(repos.taxRates.list().map((r) => [r.id, r.name]))
    const csv = toCsv(
      ['SKU', 'Name', 'Barcode', 'Category', 'Unit', 'PriceMinor', 'CostMinor', 'Stock', 'LowStock', 'TaxRate', 'Active'],
      items.map((i) => [
        i.sku, i.name, i.barcode ?? '', i.categoryId != null ? cats.get(i.categoryId) ?? '' : '',
        i.unit, i.priceMinor, i.costMinor, i.stock, i.lowStock, rates.get(i.taxRateId) ?? '', i.active ? 'yes' : 'no'
      ])
    )
    return saveCsv(csv, 'epos-items.csv')
  })

  // --- System: forward renderer errors to the central log ---
  handle(CH.systemLogError, (message) => {
    log.error('[renderer]', message)
    return true as const
  })

  // --- Licensing (no auth required; gates the whole app) ---
  handle(CH.licenseStatus, () => ctx.license.info())
  handle(CH.licenseActivate, (key) => ctx.license.activate(key as string))
  handle(CH.licenseRefresh, () => ctx.license.refresh())

  // --- Printer ---
  handle(CH.printerReceipt, async (saleId) => {
    await ctx.printing.printReceipt(saleId as number)
    return true as const
  })
  handle(CH.printerTest, async () => {
    await ctx.printing.test()
    return true as const
  })
}
