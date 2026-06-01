/**
 * Barcode parsing, including in-store *variable-measure* (scale) barcodes used
 * by supermarket deli/produce counters.
 *
 * EAN-13 codes beginning with `2` are reserved for in-store use. There is no
 * single global standard for the internal layout (retailers configure their
 * scales), so we implement a common, documented convention:
 *
 *   position 0      : '2'            (in-store prefix)
 *   position 1      : mode digit     (0–4 = weight-embedded, 5–9 = price-embedded)
 *   positions 2–6   : item code      (5 digits — matched against an item barcode)
 *   positions 7–11  : value          (5 digits — grams if weight, minor units if price)
 *   position 12     : EAN-13 check digit
 *
 * A weight code yields a quantity in kilograms; a price code yields a
 * unit-price override (with quantity 1).
 */
export type ParsedBarcode =
  | { kind: 'plain'; code: string }
  | { kind: 'weight'; itemCode: string; quantityKg: number }
  | { kind: 'price'; itemCode: string; priceMinor: number }

export function parseBarcode(raw: string): ParsedBarcode {
  const code = raw.trim()

  if (/^\d{13}$/.test(code) && code.startsWith('2')) {
    const mode = Number(code[1])
    const itemCode = code.slice(2, 7)
    const value = Number(code.slice(7, 12))
    if (mode <= 4) {
      return { kind: 'weight', itemCode, quantityKg: value / 1000 }
    }
    return { kind: 'price', itemCode, priceMinor: value }
  }

  return { kind: 'plain', code }
}
