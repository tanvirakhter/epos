import type { Db } from '../connection'
import type { Item, ItemInput } from '@shared/types'

interface ItemRow {
  id: number
  sku: string
  name: string
  barcode: string | null
  category_id: number | null
  price_minor: number
  tax_rate_id: number
  stock: number
  active: number
  image: string | null
  unit: Item['unit']
  cost_minor: number
  low_stock: number
}

const toItem = (r: ItemRow): Item => ({
  id: r.id,
  sku: r.sku,
  name: r.name,
  barcode: r.barcode,
  categoryId: r.category_id,
  priceMinor: r.price_minor,
  taxRateId: r.tax_rate_id,
  stock: r.stock,
  active: r.active === 1,
  image: r.image,
  unit: r.unit,
  costMinor: r.cost_minor,
  lowStock: r.low_stock
})

export function createItemsRepo(db: Db) {
  const selectAll = db.prepare('SELECT * FROM items ORDER BY name')
  const selectById = db.prepare('SELECT * FROM items WHERE id = ?')
  const selectByBarcode = db.prepare('SELECT * FROM items WHERE barcode = ? AND active = 1')
  const insert = db.prepare(`
    INSERT INTO items (sku, name, barcode, category_id, price_minor, tax_rate_id, stock, active, image, unit, cost_minor, low_stock)
    VALUES (@sku, @name, @barcode, @categoryId, @priceMinor, @taxRateId, @stock, @active, @image, @unit, @costMinor, @lowStock)
  `)
  const del = db.prepare('DELETE FROM items WHERE id = ?')
  const adjustStock = db.prepare('UPDATE items SET stock = stock + ? WHERE id = ?')
  const selectLowStock = db.prepare('SELECT * FROM items WHERE active = 1 AND low_stock > 0 AND stock <= low_stock ORDER BY (stock - low_stock), name')

  function getById(id: number): Item | null {
    const row = selectById.get(id) as ItemRow | undefined
    return row ? toItem(row) : null
  }

  /** Next sequential auto SKU, e.g. "SKU-0006", based on existing SKU-#### codes. */
  function nextSku(): string {
    const rows = db.prepare("SELECT sku FROM items WHERE sku LIKE 'SKU-%'").all() as { sku: string }[]
    let max = 0
    for (const r of rows) {
      const m = /^SKU-(\d+)$/.exec(r.sku)
      if (m) max = Math.max(max, Number(m[1]))
    }
    return `SKU-${String(max + 1).padStart(4, '0')}`
  }

  return {
    list(): Item[] {
      return (selectAll.all() as ItemRow[]).map(toItem)
    },
    getById,
    findByBarcode(barcode: string): Item | null {
      const row = selectByBarcode.get(barcode) as ItemRow | undefined
      return row ? toItem(row) : null
    },
    nextSku,
    lowStock(): Item[] {
      return (selectLowStock.all() as ItemRow[]).map(toItem)
    },
    create(input: ItemInput): Item {
      const info = insert.run({
        sku: input.sku?.trim() ? input.sku.trim() : nextSku(),
        name: input.name,
        barcode: input.barcode ?? null,
        categoryId: input.categoryId ?? null,
        priceMinor: input.priceMinor,
        taxRateId: input.taxRateId,
        stock: input.stock,
        active: input.active ? 1 : 0,
        image: input.image ?? null,
        unit: input.unit,
        costMinor: input.costMinor,
        lowStock: input.lowStock
      })
      return getById(info.lastInsertRowid as number)!
    },
    update(id: number, input: Partial<ItemInput>): Item {
      const current = getById(id)
      if (!current) throw new Error('Item not found')
      const next = { ...current, ...input }
      db.prepare(`
        UPDATE items SET sku = @sku, name = @name, barcode = @barcode, category_id = @categoryId,
          price_minor = @priceMinor, tax_rate_id = @taxRateId, stock = @stock, active = @active, image = @image,
          unit = @unit, cost_minor = @costMinor, low_stock = @lowStock
        WHERE id = @id
      `).run({
        id,
        sku: next.sku,
        name: next.name,
        barcode: next.barcode ?? null,
        categoryId: next.categoryId ?? null,
        priceMinor: next.priceMinor,
        taxRateId: next.taxRateId,
        stock: next.stock,
        active: next.active ? 1 : 0,
        image: next.image ?? null,
        unit: next.unit,
        costMinor: next.costMinor,
        lowStock: next.lowStock
      })
      return getById(id)!
    },
    remove(id: number): void {
      del.run(id)
    },
    /** Apply a signed stock change (negative reduces). Used by sale/refund/adjustment. */
    adjustStock(itemId: number, delta: number): void {
      adjustStock.run(delta, itemId)
    }
  }
}

export type ItemsRepo = ReturnType<typeof createItemsRepo>
