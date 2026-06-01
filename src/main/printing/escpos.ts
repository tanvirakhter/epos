import type { AppSettings, Sale } from '@shared/types'

/**
 * Minimal ESC/POS command encoder. Builds a raw byte buffer that can be sent
 * to most thermal receipt printers. No external dependency — the relevant
 * commands are a tiny, stable subset of the ESC/POS standard.
 */
const ESC = 0x1b
const GS = 0x1d
const LF = 0x0a

export class EscPosBuilder {
  private chunks: number[] = []
  constructor(private readonly width: number) {}

  raw(...bytes: number[]): this {
    this.chunks.push(...bytes)
    return this
  }

  init(): this {
    return this.raw(ESC, 0x40)
  }

  text(value: string): this {
    for (const byte of Buffer.from(value, 'utf8')) this.chunks.push(byte)
    return this
  }

  line(value = ''): this {
    return this.text(value).raw(LF)
  }

  align(mode: 'left' | 'center' | 'right'): this {
    return this.raw(ESC, 0x61, mode === 'center' ? 1 : mode === 'right' ? 2 : 0)
  }

  bold(on: boolean): this {
    return this.raw(ESC, 0x45, on ? 1 : 0)
  }

  /** Double height/width via GS ! n. */
  size(double: boolean): this {
    return this.raw(GS, 0x21, double ? 0x11 : 0x00)
  }

  rule(char = '-'): this {
    return this.line(char.repeat(this.width))
  }

  /** Left text + right text padded to the configured width. */
  columns(left: string, right: string): this {
    const space = Math.max(1, this.width - left.length - right.length)
    if (left.length + right.length >= this.width) {
      // Too long: wrap the right value onto its own right-aligned line.
      return this.line(left).line(right.padStart(this.width))
    }
    return this.line(left + ' '.repeat(space) + right)
  }

  feed(lines = 3): this {
    for (let i = 0; i < lines; i++) this.raw(LF)
    return this
  }

  cut(): this {
    // GS V 66 0 — partial cut with feed.
    return this.raw(GS, 0x56, 66, 0)
  }

  build(): Buffer {
    return Buffer.from(this.chunks)
  }
}

function formatMoney(minor: number, settings: AppSettings): string {
  try {
    return new Intl.NumberFormat(settings.locale, {
      style: 'currency',
      currency: settings.currencyCode
    }).format(minor / 100)
  } catch {
    return (minor / 100).toFixed(2)
  }
}

function formatDateTime(epochMs: number, settings: AppSettings): string {
  try {
    return new Intl.DateTimeFormat(settings.locale, {
      dateStyle: settings.dateStyle,
      timeStyle: settings.timeStyle,
      timeZone: settings.timezone
    }).format(new Date(epochMs))
  } catch {
    return new Date(epochMs).toISOString()
  }
}

/**
 * Build a complete receipt buffer for a sale. Layout (header, footer, width) is
 * driven by settings, so region-specific content like a VAT number is never
 * hard-coded.
 */
export function buildReceipt(sale: Sale, settings: AppSettings): Buffer {
  const b = new EscPosBuilder(settings.printerWidth)
  b.init().align('center').bold(true).size(true)
  b.line(settings.receiptHeader || settings.businessName)
  b.size(false).bold(false)

  if (settings.receiptHeader && settings.businessName && settings.receiptHeader !== settings.businessName) {
    b.line(settings.businessName)
  }
  b.line(formatDateTime(sale.createdAt, settings))
  b.line(`Receipt #${sale.id}  •  ${sale.userName}`)
  if (sale.customerName) b.line(`Customer: ${sale.customerName}`)
  b.align('left').rule()

  // Line items.
  for (const l of sale.lines) {
    const qtyPrefix = l.quantity !== 1 ? `${l.quantity} x ` : ''
    b.columns(`${qtyPrefix}${l.name}`, formatMoney(l.grossMinor, settings))
    if (l.lineDiscountMinor > 0) {
      b.line(`  discount -${formatMoney(l.lineDiscountMinor, settings)}`)
    }
  }
  b.rule()

  // Totals.
  if (sale.discountTotalMinor > 0) {
    b.columns('Discounts', `-${formatMoney(sale.discountTotalMinor, settings)}`)
  }
  b.columns('Subtotal (net)', formatMoney(sale.subtotalNetMinor, settings))

  // Tax breakdown per rate.
  const taxByRate = new Map<string, number>()
  for (const l of sale.lines) {
    if (l.taxMinor > 0) taxByRate.set(l.taxRateName, (taxByRate.get(l.taxRateName) ?? 0) + l.taxMinor)
  }
  for (const [name, amount] of taxByRate) {
    b.columns(`Tax (${name})`, formatMoney(amount, settings))
  }

  b.bold(true).size(true)
  b.columns('TOTAL', formatMoney(sale.totalMinor, settings))
  b.size(false).bold(false)

  // Payments + change.
  for (const p of sale.payments) {
    b.columns(p.method === 'cash' ? 'Cash' : 'Card', formatMoney(p.amountMinor, settings))
  }
  if (sale.changeMinor > 0) b.columns('Change', formatMoney(sale.changeMinor, settings))

  b.rule()
  // Footer (e.g. VAT number) — multi-line supported.
  if (settings.receiptFooter) {
    b.align('center')
    for (const fl of settings.receiptFooter.split('\n')) b.line(fl)
  }
  b.feed(3).cut()
  return b.build()
}
