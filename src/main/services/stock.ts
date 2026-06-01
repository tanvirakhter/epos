import type { Db } from '../db/connection'
import type { Repositories } from '../db/repositories'
import type { Item, StockAdjustmentInput, StockMovement } from '@shared/types'

/**
 * Stock control: applies a signed adjustment to an item's stock and records it
 * in the movement ledger, atomically. Sales/refunds log their own movements via
 * the sales service; this covers manual receive/wastage/correction/stocktake.
 */
export function createStockService(db: Db, repos: Repositories) {
  function adjust(input: StockAdjustmentInput, userId: number): Item {
    const item = repos.items.getById(input.itemId)
    if (!item) throw new Error('Item not found')
    if (!Number.isFinite(input.delta) || input.delta === 0) {
      throw new Error('Adjustment must be a non-zero number')
    }
    const createdAt = Date.now()
    const tx = db.transaction(() => {
      repos.items.adjustStock(input.itemId, input.delta)
      repos.stockMovements.record({
        itemId: input.itemId,
        delta: input.delta,
        reason: input.reason,
        note: input.note ?? null,
        userId,
        createdAt
      })
    })
    tx()
    return repos.items.getById(input.itemId)!
  }

  function movements(itemId: number): StockMovement[] {
    return repos.stockMovements.listByItem(itemId)
  }

  function lowStock(): Item[] {
    return repos.items.lowStock()
  }

  return { adjust, movements, lowStock }
}

export type StockService = ReturnType<typeof createStockService>
