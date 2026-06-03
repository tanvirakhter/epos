import type { Db } from '../connection'
import type {
  Sale,
  SaleLine,
  SalePayment,
  SaleSummary,
  SaleType,
  DateRange,
  ZReport,
  PaymentMethod
} from '@shared/types'

export interface PersistSaleLine {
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
  /** For refund lines: the original sale line being reversed. */
  originalLineId?: number | null
}

export interface PersistSale {
  type?: SaleType
  originalSaleId?: number | null
  sessionId?: number | null
  createdAt: number
  userId: number
  customerId: number | null
  subtotalNetMinor: number
  taxTotalMinor: number
  discountTotalMinor: number
  totalMinor: number
  changeMinor: number
  lines: PersistSaleLine[]
  payments: { method: PaymentMethod; amountMinor: number }[]
}

interface SaleRow {
  id: number
  type: SaleType
  original_sale_id: number | null
  session_id: number | null
  created_at: number
  user_id: number
  user_name: string
  customer_id: number | null
  customer_name: string | null
  subtotal_net_minor: number
  tax_total_minor: number
  discount_total_minor: number
  total_minor: number
  change_minor: number
}

export function createSalesRepo(db: Db) {
  const insertSale = db.prepare(`
    INSERT INTO sales (type, original_sale_id, session_id, created_at, user_id, customer_id, subtotal_net_minor,
      tax_total_minor, discount_total_minor, total_minor, change_minor)
    VALUES (@type, @originalSaleId, @sessionId, @createdAt, @userId, @customerId, @subtotalNetMinor,
      @taxTotalMinor, @discountTotalMinor, @totalMinor, @changeMinor)
  `)
  const insertLine = db.prepare(`
    INSERT INTO sale_lines (sale_id, item_id, name, quantity, unit_price_minor, line_discount_minor,
      tax_rate_id, tax_rate_name, net_minor, tax_minor, gross_minor, original_line_id)
    VALUES (@saleId, @itemId, @name, @quantity, @unitPriceMinor, @lineDiscountMinor,
      @taxRateId, @taxRateName, @netMinor, @taxMinor, @grossMinor, @originalLineId)
  `)
  const insertPayment = db.prepare(
    'INSERT INTO sale_payments (sale_id, method, amount_minor) VALUES (@saleId, @method, @amountMinor)'
  )

  const selectSale = db.prepare(`
    SELECT s.*, u.name AS user_name, c.name AS customer_name
    FROM sales s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN customers c ON c.id = s.customer_id
    WHERE s.id = ?
  `)
  const selectLines = db.prepare('SELECT * FROM sale_lines WHERE sale_id = ? ORDER BY id')
  const selectPayments = db.prepare('SELECT * FROM sale_payments WHERE sale_id = ? ORDER BY id')

  function getById(id: number): Sale | null {
    const s = selectSale.get(id) as SaleRow | undefined
    if (!s) return null
    const lines = (selectLines.all(id) as Record<string, unknown>[]).map(
      (r): SaleLine => ({
        id: r.id as number,
        itemId: (r.item_id as number | null) ?? null,
        name: r.name as string,
        quantity: r.quantity as number,
        unitPriceMinor: r.unit_price_minor as number,
        lineDiscountMinor: r.line_discount_minor as number,
        taxRateId: (r.tax_rate_id as number | null) ?? null,
        taxRateName: r.tax_rate_name as string,
        netMinor: r.net_minor as number,
        taxMinor: r.tax_minor as number,
        grossMinor: r.gross_minor as number
      })
    )
    const payments = (selectPayments.all(id) as Record<string, unknown>[]).map(
      (r): SalePayment => ({
        id: r.id as number,
        method: r.method as PaymentMethod,
        amountMinor: r.amount_minor as number
      })
    )
    return {
      id: s.id,
      type: s.type,
      originalSaleId: s.original_sale_id,
      sessionId: s.session_id,
      createdAt: s.created_at,
      userId: s.user_id,
      userName: s.user_name,
      customerId: s.customer_id,
      customerName: s.customer_name,
      subtotalNetMinor: s.subtotal_net_minor,
      taxTotalMinor: s.tax_total_minor,
      discountTotalMinor: s.discount_total_minor,
      totalMinor: s.total_minor,
      changeMinor: s.change_minor,
      lines,
      payments
    }
  }

  return {
    getById,

    /** Persist a fully-computed sale (lines + payments) in one transaction. */
    create(sale: PersistSale): number {
      const tx = db.transaction(() => {
        const info = insertSale.run({
          type: sale.type ?? 'sale',
          originalSaleId: sale.originalSaleId ?? null,
          sessionId: sale.sessionId ?? null,
          createdAt: sale.createdAt,
          userId: sale.userId,
          customerId: sale.customerId,
          subtotalNetMinor: sale.subtotalNetMinor,
          taxTotalMinor: sale.taxTotalMinor,
          discountTotalMinor: sale.discountTotalMinor,
          totalMinor: sale.totalMinor,
          changeMinor: sale.changeMinor
        })
        const saleId = info.lastInsertRowid as number
        for (const l of sale.lines) insertLine.run({ saleId, ...l, originalLineId: l.originalLineId ?? null })
        for (const p of sale.payments) insertPayment.run({ saleId, method: p.method, amountMinor: p.amountMinor })
        return saleId
      })
      return tx()
    },

    /** Map of original sale-line id -> quantity already refunded (positive). */
    refundedQuantities(originalSaleId: number): Record<number, number> {
      const rows = db
        .prepare(`
          SELECT l.original_line_id AS lid, COALESCE(SUM(-l.quantity), 0) AS refunded
          FROM sale_lines l
          JOIN sales s ON s.id = l.sale_id
          WHERE s.type = 'refund' AND s.original_sale_id = ? AND l.original_line_id IS NOT NULL
          GROUP BY l.original_line_id
        `)
        .all(originalSaleId) as { lid: number; refunded: number }[]
      const map: Record<number, number> = {}
      for (const r of rows) map[r.lid] = r.refunded
      return map
    },

    history(range: DateRange): SaleSummary[] {
      const rows = db
        .prepare(`
          SELECT s.id, s.type, s.created_at, u.name AS user_name, s.total_minor,
            COALESCE(SUM(l.quantity), 0) AS item_count
          FROM sales s
          JOIN users u ON u.id = s.user_id
          LEFT JOIN sale_lines l ON l.sale_id = s.id
          WHERE s.created_at >= ? AND s.created_at < ?
          GROUP BY s.id
          ORDER BY s.created_at DESC
        `)
        .all(range.from, range.to) as Record<string, unknown>[]
      return rows.map((r) => ({
        id: r.id as number,
        type: r.type as SaleType,
        createdAt: r.created_at as number,
        userName: r.user_name as string,
        totalMinor: r.total_minor as number,
        itemCount: r.item_count as number
      }))
    },

    /** Top-selling items (by quantity) over a range — for the dashboard. */
    topItems(range: DateRange, limit = 5): { name: string; quantity: number; revenueMinor: number }[] {
      return db
        .prepare(`
          SELECT l.name AS name, COALESCE(SUM(l.quantity),0) AS qty, COALESCE(SUM(l.gross_minor),0) AS revenue
          FROM sale_lines l
          JOIN sales s ON s.id = l.sale_id
          WHERE s.type = 'sale' AND s.created_at >= ? AND s.created_at < ?
          GROUP BY l.name
          ORDER BY qty DESC
          LIMIT ?
        `)
        .all(range.from, range.to, limit)
        .map((r) => {
          const row = r as { name: string; qty: number; revenue: number }
          return { name: row.name, quantity: row.qty, revenueMinor: row.revenue }
        })
    },

    /** Headline figures over a range (sales only, excludes refunds). */
    summary(range: DateRange): { count: number; takingsMinor: number; itemsSold: number } {
      const r = db
        .prepare(`
          SELECT COUNT(*) AS count, COALESCE(SUM(total_minor),0) AS takings,
            COALESCE((SELECT SUM(l.quantity) FROM sale_lines l JOIN sales s2 ON s2.id = l.sale_id
              WHERE s2.type = 'sale' AND s2.created_at >= ? AND s2.created_at < ?), 0) AS items
          FROM sales WHERE type = 'sale' AND created_at >= ? AND created_at < ?
        `)
        .get(range.from, range.to, range.from, range.to) as { count: number; takings: number; items: number }
      return { count: r.count, takingsMinor: r.takings, itemsSold: r.items }
    },

    zReport(range: DateRange): ZReport {
      const totals = db
        .prepare(`
          SELECT COUNT(*) AS sale_count,
            COALESCE(SUM(total_minor), 0) AS gross,
            COALESCE(SUM(subtotal_net_minor), 0) AS net,
            COALESCE(SUM(tax_total_minor), 0) AS tax,
            COALESCE(SUM(discount_total_minor), 0) AS discount
          FROM sales WHERE created_at >= ? AND created_at < ?
        `)
        .get(range.from, range.to) as Record<string, number>

      const byPayment = db
        .prepare(`
          SELECT p.method, COUNT(*) AS count, COALESCE(SUM(p.amount_minor), 0) AS amount
          FROM sale_payments p
          JOIN sales s ON s.id = p.sale_id
          WHERE s.created_at >= ? AND s.created_at < ?
          GROUP BY p.method
        `)
        .all(range.from, range.to) as { method: PaymentMethod; count: number; amount: number }[]

      const byTax = db
        .prepare(`
          SELECT l.tax_rate_id, l.tax_rate_name AS name,
            COALESCE(SUM(l.net_minor), 0) AS net, COALESCE(SUM(l.tax_minor), 0) AS tax
          FROM sale_lines l
          JOIN sales s ON s.id = l.sale_id
          WHERE s.created_at >= ? AND s.created_at < ?
          GROUP BY l.tax_rate_id, l.tax_rate_name
        `)
        .all(range.from, range.to) as { tax_rate_id: number; name: string; net: number; tax: number }[]

      return {
        range,
        saleCount: totals.sale_count ?? 0,
        grossTotalMinor: totals.gross ?? 0,
        netTotalMinor: totals.net ?? 0,
        taxTotalMinor: totals.tax ?? 0,
        discountTotalMinor: totals.discount ?? 0,
        byPaymentMethod: byPayment.map((r) => ({ method: r.method, count: r.count, amountMinor: r.amount })),
        byTaxRate: byTax.map((r) => ({ taxRateId: r.tax_rate_id, name: r.name, rate: 0, netMinor: r.net, taxMinor: r.tax }))
      }
    }
  }
}

export type SalesRepo = ReturnType<typeof createSalesRepo>
