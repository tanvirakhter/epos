import type { Db } from '../connection'
import type { StockMovement, StockReason } from '@shared/types'

export interface PersistMovement {
  itemId: number | null
  delta: number
  reason: StockReason
  reference?: string | null
  note?: string | null
  userId?: number | null
  createdAt: number
}

export function createStockMovementsRepo(db: Db) {
  const insert = db.prepare(`
    INSERT INTO stock_movements (item_id, delta, reason, reference, note, user_id, created_at)
    VALUES (@itemId, @delta, @reason, @reference, @note, @userId, @createdAt)
  `)
  const selectByItem = db.prepare(`
    SELECT m.*, i.name AS item_name, u.name AS user_name
    FROM stock_movements m
    LEFT JOIN items i ON i.id = m.item_id
    LEFT JOIN users u ON u.id = m.user_id
    WHERE m.item_id = ?
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT 200
  `)

  return {
    record(m: PersistMovement): void {
      insert.run({
        itemId: m.itemId,
        delta: m.delta,
        reason: m.reason,
        reference: m.reference ?? null,
        note: m.note ?? null,
        userId: m.userId ?? null,
        createdAt: m.createdAt
      })
    },
    listByItem(itemId: number): StockMovement[] {
      return (selectByItem.all(itemId) as Record<string, unknown>[]).map((r) => ({
        id: r.id as number,
        itemId: (r.item_id as number | null) ?? null,
        itemName: (r.item_name as string | null) ?? '—',
        delta: r.delta as number,
        reason: r.reason as StockReason,
        reference: (r.reference as string | null) ?? null,
        note: (r.note as string | null) ?? null,
        userName: (r.user_name as string | null) ?? null,
        createdAt: r.created_at as number
      }))
    }
  }
}

export type StockMovementsRepo = ReturnType<typeof createStockMovementsRepo>
