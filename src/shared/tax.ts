/**
 * Pure, dependency-free tax calculation engine.
 *
 * Design goals:
 *  - Region-agnostic: tax rates are arbitrary named percentages supplied by the
 *    caller (UK VAT 20/5/0 is only seed data, never hard-coded here).
 *  - Supports both *inclusive* (price already contains tax, common in the UK/EU)
 *    and *exclusive* (tax added on top, common in the US) modes, per tax rate.
 *  - Per-line tax rate assignment.
 *  - Line-level and cart-level discounts, percentage or fixed.
 *  - All money is in integer minor units; every intermediate is rounded so the
 *    printed numbers always reconcile (net + tax === gross, lines sum to total).
 *
 * This module is unit-tested in tests/tax.test.ts.
 */
import { distributeProportionally, roundHalfUp } from './money'

export type DiscountType = 'percent' | 'fixed'

export interface Discount {
  type: DiscountType
  /** For 'percent': 0–100. For 'fixed': an amount in minor units. */
  value: number
}

export interface TaxRateSpec {
  id: number
  name: string
  /** Percentage, e.g. 20 means 20%. */
  rate: number
  /** true => unitPrice already includes this tax; false => tax added on top. */
  inclusive: boolean
}

export interface TaxLineInput {
  lineId: string
  /** Unit price in minor units (interpreted per the line's tax mode). */
  unitPrice: number
  quantity: number
  taxRate: TaxRateSpec
  /** Optional line-level discount, applied before any cart-level discount. */
  discount?: Discount
}

export interface TaxCalcInput {
  lines: TaxLineInput[]
  /** Optional cart-level discount, distributed proportionally across lines. */
  cartDiscount?: Discount
}

export interface TaxLineResult {
  lineId: string
  grossBeforeDiscount: number
  lineDiscount: number
  cartDiscountShare: number
  net: number
  tax: number
  /** net + tax — what this line contributes to the total. */
  gross: number
  taxRateId: number
}

export interface TaxBreakdownRow {
  taxRateId: number
  name: string
  rate: number
  inclusive: boolean
  net: number
  tax: number
  gross: number
}

export interface TaxCalcResult {
  lines: TaxLineResult[]
  taxBreakdown: TaxBreakdownRow[]
  subtotalNet: number
  taxTotal: number
  total: number
  totalDiscount: number
}

/** Resolve a discount against a base amount, returning the discount in minor units. */
export function applyDiscount(base: number, discount?: Discount): number {
  if (!discount || base <= 0) return 0
  if (discount.type === 'percent') {
    const pct = Math.max(0, Math.min(100, discount.value))
    return Math.min(base, roundHalfUp((base * pct) / 100))
  }
  // fixed
  return Math.min(base, Math.max(0, Math.round(discount.value)))
}

/** Split a gross amount into { net, tax } according to the tax rate's mode. */
export function splitGross(gross: number, rate: TaxRateSpec): { net: number; tax: number } {
  if (rate.rate <= 0) return { net: gross, tax: 0 }
  if (rate.inclusive) {
    const net = roundHalfUp(gross / (1 + rate.rate / 100))
    return { net, tax: gross - net }
  }
  const tax = roundHalfUp((gross * rate.rate) / 100)
  return { net: gross, tax }
}

export function calculateTax(input: TaxCalcInput): TaxCalcResult {
  const lines = input.lines

  // 1. Line gross before discount, then line-level discount.
  const grossBefore = lines.map((l) => roundHalfUp(l.unitPrice * l.quantity))
  const lineDiscounts = lines.map((l, i) => applyDiscount(grossBefore[i]!, l.discount))
  const afterLineDiscount = grossBefore.map((g, i) => g - lineDiscounts[i]!)

  // 2. Cart-level discount, distributed across lines by their post-line-discount weight.
  const preCartTotal = afterLineDiscount.reduce((a, b) => a + b, 0)
  const cartDiscountTotal = applyDiscount(preCartTotal, input.cartDiscount)
  const cartShares = distributeProportionally(cartDiscountTotal, afterLineDiscount)

  // 3. Per-line net/tax from the fully-discounted gross.
  const lineResults: TaxLineResult[] = lines.map((l, i) => {
    const adjustedGross = afterLineDiscount[i]! - cartShares[i]!
    const { net, tax } = splitGross(adjustedGross, l.taxRate)
    return {
      lineId: l.lineId,
      grossBeforeDiscount: grossBefore[i]!,
      lineDiscount: lineDiscounts[i]!,
      cartDiscountShare: cartShares[i]!,
      net,
      tax,
      gross: net + tax,
      taxRateId: l.taxRate.id
    }
  })

  // 4. Group into a tax breakdown by rate.
  const breakdownMap = new Map<number, TaxBreakdownRow>()
  for (let i = 0; i < lines.length; i++) {
    const rate = lines[i]!.taxRate
    const r = lineResults[i]!
    const existing = breakdownMap.get(rate.id)
    if (existing) {
      existing.net += r.net
      existing.tax += r.tax
      existing.gross += r.gross
    } else {
      breakdownMap.set(rate.id, {
        taxRateId: rate.id,
        name: rate.name,
        rate: rate.rate,
        inclusive: rate.inclusive,
        net: r.net,
        tax: r.tax,
        gross: r.gross
      })
    }
  }

  const subtotalNet = lineResults.reduce((a, r) => a + r.net, 0)
  const taxTotal = lineResults.reduce((a, r) => a + r.tax, 0)
  const total = lineResults.reduce((a, r) => a + r.gross, 0)
  const totalDiscount = lineDiscounts.reduce((a, b) => a + b, 0) + cartDiscountTotal

  return {
    lines: lineResults,
    taxBreakdown: [...breakdownMap.values()],
    subtotalNet,
    taxTotal,
    total,
    totalDiscount
  }
}
