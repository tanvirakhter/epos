import type { Db } from '../connection'
import type { TaxRate, TaxRateInput } from '@shared/types'

interface TaxRateRow {
  id: number
  name: string
  rate: number
  inclusive: number
  region: string
  is_default: number
}

const toTaxRate = (r: TaxRateRow): TaxRate => ({
  id: r.id,
  name: r.name,
  rate: r.rate,
  inclusive: r.inclusive === 1,
  region: r.region,
  isDefault: r.is_default === 1
})

export function createTaxRatesRepo(db: Db) {
  const selectAll = db.prepare('SELECT * FROM tax_rates ORDER BY is_default DESC, name')
  const selectById = db.prepare('SELECT * FROM tax_rates WHERE id = ?')
  const insert = db.prepare(
    'INSERT INTO tax_rates (name, rate, inclusive, region, is_default) VALUES (@name, @rate, @inclusive, @region, @isDefault)'
  )
  const clearDefault = db.prepare('UPDATE tax_rates SET is_default = 0')
  const del = db.prepare('DELETE FROM tax_rates WHERE id = ?')

  function getById(id: number): TaxRate | null {
    const row = selectById.get(id) as TaxRateRow | undefined
    return row ? toTaxRate(row) : null
  }

  return {
    list(): TaxRate[] {
      return (selectAll.all() as TaxRateRow[]).map(toTaxRate)
    },
    getById,
    create(input: TaxRateInput): TaxRate {
      const tx = db.transaction(() => {
        if (input.isDefault) clearDefault.run()
        const info = insert.run({
          name: input.name,
          rate: input.rate,
          inclusive: input.inclusive ? 1 : 0,
          region: input.region,
          isDefault: input.isDefault ? 1 : 0
        })
        return info.lastInsertRowid as number
      })
      return getById(tx())!
    },
    update(id: number, input: Partial<TaxRateInput>): TaxRate {
      const current = getById(id)
      if (!current) throw new Error('Tax rate not found')
      const next = { ...current, ...input }
      const tx = db.transaction(() => {
        if (input.isDefault) clearDefault.run()
        db.prepare(
          'UPDATE tax_rates SET name = @name, rate = @rate, inclusive = @inclusive, region = @region, is_default = @isDefault WHERE id = @id'
        ).run({
          id,
          name: next.name,
          rate: next.rate,
          inclusive: next.inclusive ? 1 : 0,
          region: next.region,
          isDefault: next.isDefault ? 1 : 0
        })
      })
      tx()
      return getById(id)!
    },
    remove(id: number): void {
      del.run(id)
    }
  }
}

export type TaxRatesRepo = ReturnType<typeof createTaxRatesRepo>
