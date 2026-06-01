import type { Db } from '../connection'
import type { Customer, CustomerInput } from '@shared/types'

interface CustomerRow {
  id: number
  name: string
  email: string | null
  phone: string | null
  loyalty_points: number
}

const toCustomer = (r: CustomerRow): Customer => ({
  id: r.id,
  name: r.name,
  email: r.email,
  phone: r.phone,
  loyaltyPoints: r.loyalty_points
})

export function createCustomersRepo(db: Db) {
  const selectAll = db.prepare('SELECT * FROM customers ORDER BY name')
  const selectById = db.prepare('SELECT * FROM customers WHERE id = ?')
  const insert = db.prepare(
    'INSERT INTO customers (name, email, phone, loyalty_points) VALUES (@name, @email, @phone, @loyaltyPoints)'
  )
  const del = db.prepare('DELETE FROM customers WHERE id = ?')
  const addPoints = db.prepare('UPDATE customers SET loyalty_points = loyalty_points + ? WHERE id = ?')

  function getById(id: number): Customer | null {
    const row = selectById.get(id) as CustomerRow | undefined
    return row ? toCustomer(row) : null
  }

  return {
    list(): Customer[] {
      return (selectAll.all() as CustomerRow[]).map(toCustomer)
    },
    getById,
    create(input: CustomerInput): Customer {
      const info = insert.run({
        name: input.name,
        email: input.email ?? null,
        phone: input.phone ?? null,
        loyaltyPoints: input.loyaltyPoints ?? 0
      })
      return getById(info.lastInsertRowid as number)!
    },
    update(id: number, input: Partial<CustomerInput>): Customer {
      const current = getById(id)
      if (!current) throw new Error('Customer not found')
      const next = { ...current, ...input }
      db.prepare(
        'UPDATE customers SET name = @name, email = @email, phone = @phone, loyalty_points = @loyaltyPoints WHERE id = @id'
      ).run({
        id,
        name: next.name,
        email: next.email ?? null,
        phone: next.phone ?? null,
        loyaltyPoints: next.loyaltyPoints
      })
      return getById(id)!
    },
    remove(id: number): void {
      del.run(id)
    },
    /** Award loyalty points within the sale transaction. */
    addPoints(customerId: number, points: number): void {
      if (points > 0) addPoints.run(points, customerId)
    }
  }
}

export type CustomersRepo = ReturnType<typeof createCustomersRepo>
