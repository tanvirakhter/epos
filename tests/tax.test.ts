import { describe, it, expect } from 'vitest'
import {
  calculateTax,
  applyDiscount,
  splitGross,
  type TaxRateSpec,
  type TaxLineInput
} from '@shared/tax'

const VAT20: TaxRateSpec = { id: 1, name: 'Standard', rate: 20, inclusive: false }
const VAT20_INC: TaxRateSpec = { id: 1, name: 'Standard (inc)', rate: 20, inclusive: true }
const VAT5: TaxRateSpec = { id: 2, name: 'Reduced', rate: 5, inclusive: false }
const VAT0: TaxRateSpec = { id: 3, name: 'Zero', rate: 0, inclusive: false }

const line = (over: Partial<TaxLineInput> & Pick<TaxLineInput, 'unitPrice'>): TaxLineInput => ({
  lineId: 'L',
  quantity: 1,
  taxRate: VAT20,
  ...over
})

describe('splitGross', () => {
  it('adds tax on top in exclusive mode', () => {
    expect(splitGross(1000, VAT20)).toEqual({ net: 1000, tax: 200 })
  })

  it('extracts tax from the gross in inclusive mode', () => {
    // £12.00 inclusive of 20% VAT => net £10.00, tax £2.00
    expect(splitGross(1200, VAT20_INC)).toEqual({ net: 1000, tax: 200 })
  })

  it('treats a zero rate as tax-free', () => {
    expect(splitGross(999, VAT0)).toEqual({ net: 999, tax: 0 })
  })

  it('rounds half up on inclusive extraction', () => {
    // 100 inclusive of 20%: net = round(100/1.2)=round(83.33)=83, tax=17
    expect(splitGross(100, VAT20_INC)).toEqual({ net: 83, tax: 17 })
  })
})

describe('applyDiscount', () => {
  it('returns 0 for no discount', () => {
    expect(applyDiscount(1000, undefined)).toBe(0)
  })
  it('computes a percentage discount, rounded', () => {
    expect(applyDiscount(1000, { type: 'percent', value: 10 })).toBe(100)
    expect(applyDiscount(999, { type: 'percent', value: 10 })).toBe(100) // round(99.9)
  })
  it('clamps a fixed discount to the base', () => {
    expect(applyDiscount(500, { type: 'fixed', value: 800 })).toBe(500)
  })
  it('clamps percentage to 0–100', () => {
    expect(applyDiscount(1000, { type: 'percent', value: 150 })).toBe(1000)
  })
})

describe('calculateTax — exclusive (UK VAT added on top)', () => {
  it('computes a single line', () => {
    const r = calculateTax({ lines: [line({ unitPrice: 1000, quantity: 2 })] })
    expect(r.subtotalNet).toBe(2000)
    expect(r.taxTotal).toBe(400)
    expect(r.total).toBe(2400)
    expect(r.totalDiscount).toBe(0)
  })

  it('mixes multiple rates and produces a per-rate breakdown', () => {
    const r = calculateTax({
      lines: [
        line({ lineId: 'a', unitPrice: 1000, taxRate: VAT20 }),
        line({ lineId: 'b', unitPrice: 1000, taxRate: VAT5 }),
        line({ lineId: 'c', unitPrice: 1000, taxRate: VAT0 })
      ]
    })
    expect(r.subtotalNet).toBe(3000)
    expect(r.taxTotal).toBe(200 + 50 + 0)
    expect(r.total).toBe(3250)
    expect(r.taxBreakdown).toHaveLength(3)
    const std = r.taxBreakdown.find((b) => b.taxRateId === 1)!
    expect(std).toMatchObject({ net: 1000, tax: 200, rate: 20 })
  })
})

describe('calculateTax — inclusive (price already contains tax)', () => {
  it('extracts tax so the total equals the marked price', () => {
    const r = calculateTax({
      lines: [line({ unitPrice: 1200, quantity: 1, taxRate: VAT20_INC })]
    })
    expect(r.total).toBe(1200) // customer pays the marked price
    expect(r.subtotalNet).toBe(1000)
    expect(r.taxTotal).toBe(200)
  })
})

describe('calculateTax — discounts', () => {
  it('applies a line-level percentage discount before tax', () => {
    const r = calculateTax({
      lines: [line({ unitPrice: 1000, quantity: 1, discount: { type: 'percent', value: 10 } })]
    })
    expect(r.lines[0]!.lineDiscount).toBe(100)
    expect(r.subtotalNet).toBe(900)
    expect(r.taxTotal).toBe(180)
    expect(r.total).toBe(1080)
    expect(r.totalDiscount).toBe(100)
  })

  it('distributes a cart-level fixed discount proportionally with no drift', () => {
    const r = calculateTax({
      lines: [
        line({ lineId: 'a', unitPrice: 1000, taxRate: VAT20 }),
        line({ lineId: 'b', unitPrice: 3000, taxRate: VAT20 })
      ],
      cartDiscount: { type: 'fixed', value: 1000 }
    })
    // Discount distributed 250 / 750 across the £10 and £30 lines.
    const shares = r.lines.map((l) => l.cartDiscountShare)
    expect(shares.reduce((a, b) => a + b, 0)).toBe(1000)
    expect(shares).toEqual([250, 750])
    expect(r.totalDiscount).toBe(1000)
    // Net after discount: 750 + 2250 = 3000; tax 20% = 600; total 3600.
    expect(r.subtotalNet).toBe(3000)
    expect(r.taxTotal).toBe(600)
    expect(r.total).toBe(3600)
  })

  it('handles an odd cart discount split without losing a penny', () => {
    const r = calculateTax({
      lines: [
        line({ lineId: 'a', unitPrice: 333, taxRate: VAT0 }),
        line({ lineId: 'b', unitPrice: 333, taxRate: VAT0 }),
        line({ lineId: 'c', unitPrice: 334, taxRate: VAT0 })
      ],
      cartDiscount: { type: 'fixed', value: 100 }
    })
    const shares = r.lines.map((l) => l.cartDiscountShare)
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100)
  })
})

describe('calculateTax — invariants', () => {
  it('always reconciles: net + tax === gross per line and across totals', () => {
    const r = calculateTax({
      lines: [
        line({ lineId: 'a', unitPrice: 199, quantity: 3, taxRate: VAT20 }),
        line({ lineId: 'b', unitPrice: 1250, quantity: 1, taxRate: VAT20_INC, discount: { type: 'percent', value: 15 } }),
        line({ lineId: 'c', unitPrice: 99, quantity: 7, taxRate: VAT5 })
      ],
      cartDiscount: { type: 'percent', value: 5 }
    })
    for (const l of r.lines) {
      expect(l.net + l.tax).toBe(l.gross)
    }
    expect(r.subtotalNet + r.taxTotal).toBe(r.total)
    const breakdownNet = r.taxBreakdown.reduce((a, b) => a + b.net, 0)
    const breakdownTax = r.taxBreakdown.reduce((a, b) => a + b.tax, 0)
    expect(breakdownNet).toBe(r.subtotalNet)
    expect(breakdownTax).toBe(r.taxTotal)
  })

  it('handles an empty cart', () => {
    const r = calculateTax({ lines: [] })
    expect(r).toMatchObject({ subtotalNet: 0, taxTotal: 0, total: 0, totalDiscount: 0 })
    expect(r.taxBreakdown).toEqual([])
  })
})
