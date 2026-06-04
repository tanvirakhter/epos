/**
 * Domain types and the typed IPC contract shared by the main process,
 * the preload bridge, and the renderer. There is a single source of truth
 * for the shape of `window.api` here.
 */
import type { Discount, TaxCalcResult } from './tax'
import type { LicenseState } from './license'

export type { Discount, DiscountType, TaxCalcResult, TaxBreakdownRow } from './tax'
export type { LicenseState } from './license'

/** Licence status surfaced to the renderer gate / settings. */
export interface LicenseInfo {
  enabled: boolean
  deviceId: string
  allowed: boolean
  state: LicenseState
  plan: string | null
  daysLeft: number | null
  message: string
  lastValidatedAt: number | null
}

export type UserRole = 'admin' | 'cashier'
export type PaymentMethod = 'cash' | 'card'
/** Unit of measure. 'each' is sold in whole/integer units; the rest are weighed/measured. */
export type UnitOfMeasure = 'each' | 'kg' | 'g' | 'litre' | 'ml'
export type SaleType = 'sale' | 'refund'
export type StockReason = 'sale' | 'refund' | 'adjustment' | 'receive' | 'wastage' | 'correction' | 'stocktake'

/** Application settings, persisted as key/value rows but exposed as one object. */
export interface AppSettings {
  businessName: string
  /** ISO 4217 currency code, e.g. "GBP". Drives Intl.NumberFormat. */
  currencyCode: string
  /** BCP-47 locale, e.g. "en-GB". Drives number/date formatting. */
  locale: string
  /** IANA timezone, e.g. "Europe/London". */
  timezone: string
  /** Intl.DateTimeFormat date style. */
  dateStyle: 'short' | 'medium' | 'long' | 'full'
  /** Intl.DateTimeFormat time style. */
  timeStyle: 'short' | 'medium' | 'long' | 'full'
  /** i18next language code, e.g. "en". */
  language: string
  /** UI colour theme. */
  theme: 'light' | 'dark'
  /** Auto-logout after this many minutes of inactivity (0 disables). */
  autoLogoutMinutes: number
  /** Default tax mode for newly created tax rates. */
  taxInclusiveDefault: boolean
  receiptHeader: string
  /** Region-specific footer, e.g. a VAT registration number. */
  receiptFooter: string
  printerType: 'network' | 'file' | 'none'
  /** "host:port" for network printers, or an absolute path for file output. */
  printerTarget: string
  /** Characters per line for the thermal printer (commonly 32, 42, or 48). */
  printerWidth: number
}

export interface TaxRate {
  id: number
  name: string
  /** Percentage, e.g. 20 for 20%. */
  rate: number
  inclusive: boolean
  /** Free-form region tag, e.g. "UK", "DE". Lets one DB hold multiple regions. */
  region: string
  isDefault: boolean
}

export interface Category {
  id: number
  name: string
}

export interface Item {
  id: number
  sku: string
  name: string
  barcode: string | null
  categoryId: number | null
  /** Selling price in minor units (per unit, i.e. per each or per kg/litre). */
  priceMinor: number
  taxRateId: number
  stock: number
  active: boolean
  /** Filename of an uploaded product image (served via epos-img://), or null. */
  image: string | null
  /** Unit of measure. Weighed/measured units allow fractional quantities. */
  unit: UnitOfMeasure
  /** Cost (buy) price in minor units, for margin reporting. */
  costMinor: number
  /** Low-stock alert threshold; 0 disables the alert. */
  lowStock: number
}

export interface Customer {
  id: number
  name: string
  email: string | null
  phone: string | null
  loyaltyPoints: number
}

export interface User {
  id: number
  name: string
  role: UserRole
  active: boolean
}

export interface CartLineInput {
  itemId: number
  quantity: number
  /** Optional per-line discount. */
  discount?: Discount
  /**
   * Optional unit-price override in minor units. Used for weighed items priced
   * from a scale price-embedded barcode, or a manual price entry. When omitted,
   * the item's configured price is used.
   */
  unitPriceMinor?: number
}

export interface SalePaymentInput {
  method: PaymentMethod
  /** Amount tendered for this payment, in minor units. */
  amountMinor: number
}

export interface CreateSaleInput {
  lines: CartLineInput[]
  cartDiscount?: Discount
  payments: SalePaymentInput[]
  customerId?: number | null
  userId: number
}

export interface SaleLine {
  id: number
  itemId: number | null
  name: string
  quantity: number
  unitPriceMinor: number
  lineDiscountMinor: number
  taxRateId: number | null
  taxRateName: string
  netMinor: number
  taxMinor: number
  grossMinor: number
}

export interface SalePayment {
  id: number
  method: PaymentMethod
  amountMinor: number
}

export interface Sale {
  id: number
  /** 'sale' for normal transactions, 'refund' for returns (negative amounts). */
  type: SaleType
  /** For refunds, the id of the original sale being refunded. */
  originalSaleId: number | null
  /** Cash session/shift this sale belongs to, if a till was open. */
  sessionId: number | null
  /** Unix epoch milliseconds (UTC). Display formatting uses settings timezone. */
  createdAt: number
  userId: number
  userName: string
  customerId: number | null
  customerName: string | null
  subtotalNetMinor: number
  taxTotalMinor: number
  discountTotalMinor: number
  totalMinor: number
  changeMinor: number
  lines: SaleLine[]
  payments: SalePayment[]
}

export interface SaleSummary {
  id: number
  type: SaleType
  createdAt: number
  userName: string
  totalMinor: number
  itemCount: number
}

/* ---------- Stock control ---------- */

export interface StockMovement {
  id: number
  itemId: number | null
  itemName: string
  delta: number
  reason: StockReason
  reference: string | null
  note: string | null
  userName: string | null
  createdAt: number
}

export interface StockAdjustmentInput {
  itemId: number
  /** Signed change to stock (positive adds, negative removes). */
  delta: number
  reason: StockReason
  note?: string
}

export interface LowStockRow {
  item: Item
}

/* ---------- Cash sessions / shifts ---------- */

export interface CashSession {
  id: number
  openedAt: number
  openedByName: string
  openingFloatMinor: number
  closedAt: number | null
  closedByName: string | null
  countedCashMinor: number | null
  expectedCashMinor: number | null
  varianceMinor: number | null
  status: 'open' | 'closed'
  note: string | null
}

export interface CashMovement {
  id: number
  type: 'in' | 'out'
  amountMinor: number
  reason: string | null
  createdAt: number
}

/** Live tally for an open session: float + cash sales + cash in − cash out. */
export interface CashSessionSummary {
  session: CashSession
  cashSalesMinor: number
  cashRefundsMinor: number
  cashInMinor: number
  cashOutMinor: number
  expectedCashMinor: number
  movements: CashMovement[]
}

export interface OpenSessionInput {
  openingFloatMinor: number
  userId: number
}
export interface CashMovementInput {
  type: 'in' | 'out'
  amountMinor: number
  reason: string
  userId: number
}
export interface CloseSessionInput {
  countedCashMinor: number
  userId: number
  note?: string
}

/* ---------- Parked (held) sales ---------- */

export interface ParkedSalePayload {
  lines: CartLineInput[]
  cartDiscount?: Discount
  customerId?: number | null
}

export interface ParkedSale {
  id: number
  label: string
  payload: ParkedSalePayload
  createdAt: number
}

/* ---------- Refunds ---------- */

export interface RefundLineInput {
  /** A line id from the original sale. */
  saleLineId: number
  /** Quantity to refund (≤ originally sold). */
  quantity: number
}
export interface CreateRefundInput {
  originalSaleId: number
  lines: RefundLineInput[]
  method: PaymentMethod
  userId: number
}

/* ---------- Backups ---------- */

export interface BackupInfo {
  file: string
  path: string
  at: number
}

/* ---------- Audit log ---------- */

export interface AuditEntry {
  id: number
  at: number
  userName: string | null
  action: string
  detail: string | null
}

/* ---------- Dashboard ---------- */

export interface DashboardData {
  takingsMinor: number
  transactionCount: number
  avgBasketMinor: number
  itemsSold: number
  topItems: { name: string; quantity: number; revenueMinor: number }[]
  lowStock: Item[]
  hasOpenSession: boolean
}

export interface DateRange {
  /** Inclusive start, Unix epoch ms. */
  from: number
  /** Exclusive end, Unix epoch ms. */
  to: number
}

export interface ZReport {
  range: DateRange
  saleCount: number
  grossTotalMinor: number
  netTotalMinor: number
  taxTotalMinor: number
  discountTotalMinor: number
  byPaymentMethod: { method: PaymentMethod; count: number; amountMinor: number }[]
  byTaxRate: { taxRateId: number; name: string; rate: number; netMinor: number; taxMinor: number }[]
}

/** A computed cart total (preview before committing a sale). */
export interface CartTotals extends TaxCalcResult {
  /** Echo of the resolved currency for convenience. */
  currencyCode: string
}

/** Discriminated result wrapper for all IPC calls. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string }

/** Input DTOs for create/update operations. */
export type ItemInput = Omit<Item, 'id'>
export type CategoryInput = Omit<Category, 'id'>
export type TaxRateInput = Omit<TaxRate, 'id'>
export type CustomerInput = Omit<Customer, 'id' | 'loyaltyPoints'> & { loyaltyPoints?: number }
export interface UserInput {
  name: string
  role: UserRole
  active: boolean
  /** Plaintext PIN (validated + hashed in the main process; never stored raw). */
  pin: string
}

/**
 * The complete IPC surface. The preload script implements this against
 * ipcRenderer.invoke and exposes it as `window.api`.
 */
export interface EposApi {
  settings: {
    get(): Promise<ApiResult<AppSettings>>
    update(patch: Partial<AppSettings>): Promise<ApiResult<AppSettings>>
  }
  taxRates: {
    list(): Promise<ApiResult<TaxRate[]>>
    create(input: TaxRateInput): Promise<ApiResult<TaxRate>>
    update(id: number, input: Partial<TaxRateInput>): Promise<ApiResult<TaxRate>>
    remove(id: number): Promise<ApiResult<true>>
  }
  categories: {
    list(): Promise<ApiResult<Category[]>>
    create(input: CategoryInput): Promise<ApiResult<Category>>
    update(id: number, input: Partial<CategoryInput>): Promise<ApiResult<Category>>
    remove(id: number): Promise<ApiResult<true>>
  }
  items: {
    list(): Promise<ApiResult<Item[]>>
    findByBarcode(barcode: string): Promise<ApiResult<Item | null>>
    create(input: ItemInput): Promise<ApiResult<Item>>
    update(id: number, input: Partial<ItemInput>): Promise<ApiResult<Item>>
    remove(id: number): Promise<ApiResult<true>>
    /** Upload an image (base64 + MIME); resolves to the stored filename. */
    saveImage(dataBase64: string, mime: string): Promise<ApiResult<string>>
  }
  customers: {
    list(): Promise<ApiResult<Customer[]>>
    create(input: CustomerInput): Promise<ApiResult<Customer>>
    update(id: number, input: Partial<CustomerInput>): Promise<ApiResult<Customer>>
    remove(id: number): Promise<ApiResult<true>>
  }
  users: {
    list(): Promise<ApiResult<User[]>>
    create(input: UserInput): Promise<ApiResult<User>>
    update(id: number, input: Partial<UserInput>): Promise<ApiResult<User>>
    remove(id: number): Promise<ApiResult<true>>
  }
  auth: {
    login(pin: string): Promise<ApiResult<User>>
    logout(): Promise<ApiResult<true>>
  }
  sales: {
    quote(lines: CartLineInput[], cartDiscount?: Discount): Promise<ApiResult<CartTotals>>
    create(input: CreateSaleInput): Promise<ApiResult<Sale>>
    get(id: number): Promise<ApiResult<Sale>>
    history(range: DateRange): Promise<ApiResult<SaleSummary[]>>
    refund(input: CreateRefundInput): Promise<ApiResult<Sale>>
    /** Quantity already refunded per original sale-line id. */
    refunded(saleId: number): Promise<ApiResult<Record<number, number>>>
  }
  stock: {
    adjust(input: StockAdjustmentInput): Promise<ApiResult<Item>>
    movements(itemId: number): Promise<ApiResult<StockMovement[]>>
    lowStock(): Promise<ApiResult<Item[]>>
  }
  cash: {
    current(): Promise<ApiResult<CashSessionSummary | null>>
    open(input: OpenSessionInput): Promise<ApiResult<CashSessionSummary>>
    movement(input: CashMovementInput): Promise<ApiResult<CashSessionSummary>>
    close(input: CloseSessionInput): Promise<ApiResult<CashSession>>
    history(range: DateRange): Promise<ApiResult<CashSession[]>>
  }
  parked: {
    list(): Promise<ApiResult<ParkedSale[]>>
    park(label: string, payload: ParkedSalePayload, userId: number): Promise<ApiResult<ParkedSale>>
    remove(id: number): Promise<ApiResult<true>>
  }
  reports: {
    zReport(range: DateRange): Promise<ApiResult<ZReport>>
    dashboard(range: DateRange): Promise<ApiResult<DashboardData>>
  }
  audit: {
    list(limit?: number): Promise<ApiResult<AuditEntry[]>>
  }
  backup: {
    list(): Promise<ApiResult<BackupInfo[]>>
    now(): Promise<ApiResult<BackupInfo>>
    /** Opens a file picker and restores the chosen backup; relaunches on success. */
    chooseAndRestore(): Promise<ApiResult<boolean>>
  }
  data: {
    /** Export to a user-chosen CSV file; resolves to the path, or null if cancelled. */
    exportSalesCsv(range: DateRange): Promise<ApiResult<string | null>>
    exportItemsCsv(): Promise<ApiResult<string | null>>
  }
  system: {
    logError(message: string): Promise<ApiResult<true>>
  }
  license: {
    status(): Promise<ApiResult<LicenseInfo>>
    activate(key: string): Promise<ApiResult<LicenseInfo>>
    refresh(): Promise<ApiResult<LicenseInfo>>
  }
  printer: {
    printReceipt(saleId: number): Promise<ApiResult<true>>
    test(): Promise<ApiResult<true>>
  }
}
