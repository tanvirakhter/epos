import { describe, it, expect } from 'vitest'
import { expectedCashMinor, proratedRefund } from '@shared/calc'

describe('expectedCashMinor', () => {
  it('sums float + sales - refunds + in - out', () => {
    expect(
      expectedCashMinor({
        openingFloatMinor: 10000,
        cashSalesMinor: 5000,
        cashRefundsMinor: 1500,
        cashInMinor: 2000,
        cashOutMinor: 800
      })
    ).toBe(10000 + 5000 - 1500 + 2000 - 800)
  })

  it('is just the float with no activity', () => {
    expect(expectedCashMinor({ openingFloatMinor: 10000, cashSalesMinor: 0, cashRefundsMinor: 0, cashInMinor: 0, cashOutMinor: 0 })).toBe(10000)
  })
})

describe('proratedRefund', () => {
  it('refunds a full line as the negative of the line', () => {
    expect(proratedRefund(1000, 200, 2, 2)).toEqual({ netMinor: -1000, taxMinor: -200, grossMinor: -1200 })
  })

  it('prorates a partial refund and stays reconciled (net + tax === gross)', () => {
    const r = proratedRefund(1000, 200, 4, 1)
    expect(r).toEqual({ netMinor: -250, taxMinor: -50, grossMinor: -300 })
    expect(r.netMinor + r.taxMinor).toBe(r.grossMinor)
  })

  it('rounds half up on awkward fractions', () => {
    // net 999 over 3 units, refund 1 → -333; tax 199/3 → round(66.33)= -66
    const r = proratedRefund(999, 199, 3, 1)
    expect(r.netMinor).toBe(-333)
    expect(r.taxMinor).toBe(-66)
  })
})
