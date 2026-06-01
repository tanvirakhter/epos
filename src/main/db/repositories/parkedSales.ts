import type { Db } from '../connection'
import type { ParkedSale, ParkedSalePayload } from '@shared/types'

/**
 * Parked (held) sales. The cart state is stored as a JSON payload — it is
 * transient UI state to be resumed, not financial data, so a serialized blob is
 * appropriate here. Inserts are parameterised.
 */
export function createParkedSalesRepo(db: Db) {
  const insert = db.prepare('INSERT INTO parked_sales (label, payload, user_id, created_at) VALUES (?, ?, ?, ?)')
  const selectAll = db.prepare('SELECT * FROM parked_sales ORDER BY created_at DESC')
  const selectById = db.prepare('SELECT * FROM parked_sales WHERE id = ?')
  const del = db.prepare('DELETE FROM parked_sales WHERE id = ?')

  function row(r: Record<string, unknown>): ParkedSale {
    return {
      id: r.id as number,
      label: r.label as string,
      payload: JSON.parse(r.payload as string) as ParkedSalePayload,
      createdAt: r.created_at as number
    }
  }

  return {
    list(): ParkedSale[] {
      return (selectAll.all() as Record<string, unknown>[]).map(row)
    },
    park(label: string, payload: ParkedSalePayload, userId: number, createdAt: number): ParkedSale {
      const info = insert.run(label, JSON.stringify(payload), userId, createdAt)
      return row(selectById.get(info.lastInsertRowid as number) as Record<string, unknown>)
    },
    remove(id: number): void {
      del.run(id)
    }
  }
}

export type ParkedSalesRepo = ReturnType<typeof createParkedSalesRepo>
