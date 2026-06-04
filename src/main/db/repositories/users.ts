import type { Db } from '../connection'
import type { User } from '@shared/types'

interface UserRow {
  id: number
  name: string
  role: 'admin' | 'cashier'
  pin_hash: string
  active: number
}

const toUser = (r: UserRow): User => ({
  id: r.id,
  name: r.name,
  role: r.role,
  active: r.active === 1
})

export function createUsersRepo(db: Db) {
  const selectAll = db.prepare('SELECT * FROM users ORDER BY name')
  const selectById = db.prepare('SELECT * FROM users WHERE id = ?')
  const selectActive = db.prepare('SELECT * FROM users WHERE active = 1')
  const insert = db.prepare('INSERT INTO users (name, role, pin_hash, active) VALUES (@name, @role, @pinHash, @active)')
  const del = db.prepare('DELETE FROM users WHERE id = ?')

  function getById(id: number): User | null {
    const row = selectById.get(id) as UserRow | undefined
    return row ? toUser(row) : null
  }

  return {
    list(): User[] {
      return (selectAll.all() as UserRow[]).map(toUser)
    },
    getById,
    /** Returns full rows (including pin_hash) for login verification only. */
    listActiveWithHashes(): UserRow[] {
      return selectActive.all() as UserRow[]
    },
    create(input: { name: string; role: 'admin' | 'cashier'; pinHash: string; active: boolean }): User {
      const info = insert.run({
        name: input.name,
        role: input.role,
        pinHash: input.pinHash,
        active: input.active ? 1 : 0
      })
      return getById(info.lastInsertRowid as number)!
    },
    update(id: number, input: { name?: string; role?: 'admin' | 'cashier'; pinHash?: string; active?: boolean }): User {
      const current = selectById.get(id) as UserRow | undefined
      if (!current) throw new Error('User not found')
      db.prepare('UPDATE users SET name = @name, role = @role, pin_hash = @pinHash, active = @active WHERE id = @id').run({
        id,
        name: input.name ?? current.name,
        role: input.role ?? current.role,
        pinHash: input.pinHash ?? current.pin_hash,
        active: input.active === undefined ? current.active : input.active ? 1 : 0
      })
      return getById(id)!
    },
    remove(id: number): void {
      del.run(id)
    },
    count(): number {
      return (db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n
    },
    activeAdminCount(): number {
      return (db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1").get() as { n: number }).n
    },
    /** Reactivate all admin accounts — break-glass recovery from a lockout. */
    reactivateAdmins(): number {
      return db.prepare("UPDATE users SET active = 1 WHERE role = 'admin'").run().changes
    }
  }
}

export type UsersRepo = ReturnType<typeof createUsersRepo>
