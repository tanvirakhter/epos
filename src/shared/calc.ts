import { roundHalfUp } from './money'

/**
 * Expected cash in the drawer for an open shift:
 *   opening float + cash sales − cash refunds + cash paid-in − cash paid-out.
 * Pure so it can be unit-tested independently of the database.
 */
export function expectedCashMinor(parts: {
  openingFloatMinor: number
  cashSalesMinor: number
  cashRefundsMinor: number
  cashInMinor: number
  cashOutMinor: number
}): number {
  return (
    parts.openingFloatMinor +
    parts.cashSalesMinor -
    parts.cashRefundsMinor +
    parts.cashInMinor -
    parts.cashOutMinor
  )
}

/**
 * Prorate a refund of `refundQty` units against an original sale line, returning
 * negative net/tax/gross amounts in minor units (net + tax === gross).
 */
export function proratedRefund(
  lineNetMinor: number,
  lineTaxMinor: number,
  lineQuantity: number,
  refundQty: number
): { netMinor: number; taxMinor: number; grossMinor: number } {
  const factor = refundQty / lineQuantity
  const netMinor = -roundHalfUp(lineNetMinor * factor)
  const taxMinor = -roundHalfUp(lineTaxMinor * factor)
  return { netMinor, taxMinor, grossMinor: netMinor + taxMinor }
}
