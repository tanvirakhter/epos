import { ipcMain } from 'electron'
import type { AppContext } from '../context'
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
  handle(CH.settingsUpdate, (patch) => {
    requireAdmin()
    return repos.settings.update(patch as Partial<AppSettings>)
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
    return repos.users.create({ name: u.name, role: u.role, active: u.active, pinHash: hashPin(u.pin) })
  })
  handle(CH.usersUpdate, (id, input) => {
    requireAdmin()
    const u = input as Partial<UserInput>
    let pinHash: string | undefined
    if (u.pin !== undefined && u.pin !== '') {
      const pin = validatePin(u.pin)
      if (!pin.ok) throw new Error(pin.error)
      pinHash = hashPin(u.pin)
    }
    return repos.users.update(id as number, { name: u.name, role: u.role, active: u.active, pinHash })
  })
  handle(CH.usersRemove, (id) => {
    requireAdmin()
    repos.users.remove(id as number)
    return true as const
  })

  // --- Auth (login establishes the terminal session; logout clears it) ---
  handle(CH.authLogin, (pin) => {
    const v = validatePin(pin as string)
    if (!v.ok) throw new Error(v.error)
    const user = ctx.auth.login(pin as string)
    ctx.session.user = user
    return user
  })
  handle(CH.authLogout, () => {
    ctx.session.user = null
    return true as const
  })

  // --- Sales ---
  handle(CH.salesQuote, (lines, cartDiscount) =>
    ctx.sales.quote(lines as CartLineInput[], cartDiscount as Discount | undefined)
  )
  handle(CH.salesCreate, (input) => ctx.sales.create(input as CreateSaleInput))
  handle(CH.salesGet, (id) => {
    const sale = repos.sales.getById(id as number)
    if (!sale) throw new Error('Sale not found')
    return sale
  })
  handle(CH.salesHistory, (range) => {
    guardReportRange(range as DateRange)
    return repos.sales.history(range as DateRange)
  })
  handle(CH.salesRefund, (input) => {
    requireUser()
    return ctx.sales.refund(input as CreateRefundInput)
  })

  // --- Stock control (changes & ledger are admin only; low-stock is read) ---
  handle(CH.stockAdjust, (input) => {
    requireAdmin()
    return ctx.stock.adjust(input as StockAdjustmentInput, ctx.session.user!.id)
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
    return ctx.cash.open(input as OpenSessionInput)
  })
  handle(CH.cashMovement, (input) => {
    requireUser()
    return ctx.cash.movement(input as CashMovementInput)
  })
  handle(CH.cashClose, (input) => {
    requireUser()
    return ctx.cash.close(input as CloseSessionInput)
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
