import type { Repositories } from '../db/repositories'
import { buildReceipt, EscPosBuilder } from '../printing/escpos'
import { sendToPrinter } from '../printing/printer'

/** Print service: builds a receipt for a stored sale and dispatches it. */
export function createPrintingService(repos: Repositories) {
  async function printReceipt(saleId: number): Promise<void> {
    const sale = repos.sales.getById(saleId)
    if (!sale) throw new Error(`Sale ${saleId} not found`)
    const settings = repos.settings.get()
    const buffer = buildReceipt(sale, settings)
    await sendToPrinter(buffer, settings)
  }

  async function test(): Promise<void> {
    const settings = repos.settings.get()
    const b = new EscPosBuilder(settings.printerWidth)
    b.init().align('center').bold(true).line('*** PRINTER TEST ***').bold(false)
    b.line(settings.businessName).rule().align('left')
    b.line('If you can read this, the printer is configured correctly.')
    b.feed(3).cut()
    await sendToPrinter(b.build(), settings)
  }

  return { printReceipt, test }
}

export type PrintingService = ReturnType<typeof createPrintingService>
