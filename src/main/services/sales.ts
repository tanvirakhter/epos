import type { Db } from '../db/connection'
import type { Repositories } from '../db/repositories'
import type {
  CartLineInput,
  CartTotals,
  CreateRefundInput,
  CreateSaleInput,
  Discount,
  Sale
} from '@shared/types'
import { calculateTax, type TaxLineInput, type TaxRateSpec } from '@shared/tax'
import { proratedRefund } from '@shared/calc'
import { validateQuantity } from '@shared/validation'
import type { PersistSaleLine } from '../db/repositories/sales'

/**
 * Sales service: turns a cart into tax-calculated totals (quote) and commits a
 * sale atomically — persisting lines/payments, adjusting stock (with a ledger
 * movement), linking the open cash session, and awarding loyalty points, all in
 * one transaction. Also handles refunds (negative sales that restock).
 */
export function createSalesService(db: Db, repos: Repositories) {
  function buildTaxLines(lines: CartLineInput[]): { taxLines: TaxLineInput[]; names: string[] } {
    const taxLines: TaxLineInput[] = []
    const names: string[] = []
    lines.forEach((line, idx) => {
      const item = repos.items.getById(line.itemId)
      if (!item) throw new Error(`Item ${line.itemId} not found`)
      const q = validateQuantity(line.quantity, { allowFractional: item.unit !== 'each' })
      if (!q.ok) throw new Error(`${item.name}: ${q.error}`)
      // Optional price override (scale price-embedded barcode / manual price).
      const unitPrice = line.unitPriceMinor ?? item.priceMinor
      if (!Number.isInteger(unitPrice) || unitPrice < 0) throw new Error(`${item.name}: invalid price`)
      const rate = repos.taxRates.getById(item.taxRateId)
      if (!rate) throw new Error(`Tax rate ${item.taxRateId} not found for item ${item.name}`)
      const spec: TaxRateSpec = { id: rate.id, name: rate.name, rate: rate.rate, inclusive: rate.inclusive }
      taxLines.push({ lineId: String(idx), unitPrice, quantity: line.quantity, taxRate: spec, discount: line.discount })
      names.push(item.name)
    })
    return { taxLines, names }
  }

  function quote(lines: CartLineInput[], cartDiscount?: Discount): CartTotals {
    const { taxLines } = buildTaxLines(lines)
    const result = calculateTax({ lines: taxLines, cartDiscount })
    return { ...result, currencyCode: repos.settings.get().currencyCode }
  }

  function create(input: CreateSaleInput): Sale {
    if (input.lines.length === 0) throw new Error('Cannot complete a sale with an empty cart')

    const { taxLines, names } = buildTaxLines(input.lines)
    const calc = calculateTax({ lines: taxLines, cartDiscount: input.cartDiscount })

    const paid = input.payments.reduce((a, p) => a + p.amountMinor, 0)
    if (input.payments.some((p) => p.amountMinor <= 0)) throw new Error('Payment amounts must be positive')
    if (paid < calc.total) throw new Error('Insufficient payment for the total due')
    const change = paid - calc.total

    const persistLines: PersistSaleLine[] = calc.lines.map((cl) => {
      const idx = Number(cl.lineId)
      const cartLine = input.lines[idx]!
      const taxLine = taxLines[idx]!
      return {
        itemId: cartLine.itemId,
        name: names[idx]!,
        quantity: cartLine.quantity,
        unitPriceMinor: taxLine.unitPrice,
        lineDiscountMinor: cl.lineDiscount + cl.cartDiscountShare,
        taxRateId: cl.taxRateId,
        taxRateName: taxLine.taxRate.name,
        netMinor: cl.net,
        taxMinor: cl.tax,
        grossMinor: cl.gross
      }
    })

    const session = repos.cashSessions.getOpen()
    const createdAt = Date.now()

    const tx = db.transaction(() => {
      const saleId = repos.sales.create({
        type: 'sale',
        sessionId: session?.id ?? null,
        createdAt,
        userId: input.userId,
        customerId: input.customerId ?? null,
        subtotalNetMinor: calc.subtotalNet,
        taxTotalMinor: calc.taxTotal,
        discountTotalMinor: calc.totalDiscount,
        totalMinor: calc.total,
        changeMinor: change,
        lines: persistLines,
        payments: input.payments.map((p) => ({ method: p.method, amountMinor: p.amountMinor }))
      })

      // Reduce stock and record a ledger movement for each line.
      for (const line of input.lines) {
        repos.items.adjustStock(line.itemId, -line.quantity)
        repos.stockMovements.record({
          itemId: line.itemId,
          delta: -line.quantity,
          reason: 'sale',
          reference: `Sale #${saleId}`,
          userId: input.userId,
          createdAt
        })
      }

      if (input.customerId) {
        repos.customers.addPoints(input.customerId, Math.floor(calc.total / 100))
      }
      return saleId
    })

    const sale = repos.sales.getById(tx())
    if (!sale) throw new Error('Failed to load the sale just created')
    return sale
  }

  function refund(input: CreateRefundInput): Sale {
    const original = repos.sales.getById(input.originalSaleId)
    if (!original) throw new Error('Original sale not found')
    if (original.type !== 'sale') throw new Error('Only sales can be refunded')
    if (input.lines.length === 0) throw new Error('Select at least one line to refund')

    const persistLines: PersistSaleLine[] = []
    const restock: { itemId: number; qty: number }[] = []
    const alreadyRefunded = repos.sales.refundedQuantities(original.id)
    let subtotalNet = 0
    let taxTotal = 0
    let total = 0

    for (const rl of input.lines) {
      const ol = original.lines.find((l) => l.id === rl.saleLineId)
      if (!ol) throw new Error('Refund line not found on the original sale')
      const remaining = ol.quantity - (alreadyRefunded[ol.id] ?? 0)
      if (rl.quantity <= 0 || rl.quantity > remaining) {
        throw new Error(`Cannot refund ${rl.quantity} of ${ol.name}; only ${remaining} remain refundable`)
      }
      const { netMinor: net, taxMinor: tax, grossMinor: gross } = proratedRefund(
        ol.netMinor,
        ol.taxMinor,
        ol.quantity,
        rl.quantity
      )
      subtotalNet += net
      taxTotal += tax
      total += gross
      persistLines.push({
        itemId: ol.itemId,
        name: ol.name,
        quantity: -rl.quantity,
        unitPriceMinor: ol.unitPriceMinor,
        lineDiscountMinor: 0,
        taxRateId: ol.taxRateId,
        taxRateName: ol.taxRateName,
        netMinor: net,
        taxMinor: tax,
        grossMinor: gross,
        originalLineId: ol.id
      })
      if (ol.itemId != null) restock.push({ itemId: ol.itemId, qty: rl.quantity })
    }

    const session = repos.cashSessions.getOpen()
    const createdAt = Date.now()

    const tx = db.transaction(() => {
      const saleId = repos.sales.create({
        type: 'refund',
        originalSaleId: original.id,
        sessionId: session?.id ?? null,
        createdAt,
        userId: input.userId,
        customerId: original.customerId,
        subtotalNetMinor: subtotalNet,
        taxTotalMinor: taxTotal,
        discountTotalMinor: 0,
        totalMinor: total,
        changeMinor: 0,
        lines: persistLines,
        payments: [{ method: input.method, amountMinor: total }] // negative — money out
      })
      for (const r of restock) {
        repos.items.adjustStock(r.itemId, r.qty)
        repos.stockMovements.record({
          itemId: r.itemId,
          delta: r.qty,
          reason: 'refund',
          reference: `Refund of Sale #${original.id}`,
          userId: input.userId,
          createdAt
        })
      }
      return saleId
    })

    const sale = repos.sales.getById(tx())
    if (!sale) throw new Error('Failed to load the refund just created')
    return sale
  }

  return { quote, create, refund }
}

export type SalesService = ReturnType<typeof createSalesService>
