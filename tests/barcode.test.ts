import { describe, it, expect } from 'vitest'
import { parseBarcode } from '@shared/barcode'

describe('parseBarcode', () => {
  it('treats a normal product barcode as plain', () => {
    expect(parseBarcode('5012345000019')).toEqual({ kind: 'plain', code: '5012345000019' })
  })

  it('treats a short code as plain', () => {
    expect(parseBarcode('00005')).toEqual({ kind: 'plain', code: '00005' })
  })

  it('parses a weight-embedded scale barcode (prefix 2, mode 0)', () => {
    // 2 | 0 | 00005 | 01500 | 9  → item 00005, 1500 g = 1.5 kg
    const r = parseBarcode('2000005015009')
    expect(r).toEqual({ kind: 'weight', itemCode: '00005', quantityKg: 1.5 })
  })

  it('parses a price-embedded scale barcode (prefix 2, mode 7)', () => {
    // 2 | 7 | 00005 | 00250 | 1  → item 00005, price 250 minor units
    const r = parseBarcode('2700005002501')
    expect(r).toEqual({ kind: 'price', itemCode: '00005', priceMinor: 250 })
  })

  it('trims whitespace', () => {
    expect(parseBarcode('  5012345000019  ')).toEqual({ kind: 'plain', code: '5012345000019' })
  })
})
