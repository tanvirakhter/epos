import type { Db } from '../connection'
import type { Category, CategoryInput } from '@shared/types'

export function createCategoriesRepo(db: Db) {
  const selectAll = db.prepare('SELECT id, name FROM categories ORDER BY name')
  const selectById = db.prepare('SELECT id, name FROM categories WHERE id = ?')
  const insert = db.prepare('INSERT INTO categories (name) VALUES (?)')
  const update = db.prepare('UPDATE categories SET name = ? WHERE id = ?')
  const del = db.prepare('DELETE FROM categories WHERE id = ?')

  function getById(id: number): Category | null {
    return (selectById.get(id) as Category | undefined) ?? null
  }

  return {
    list(): Category[] {
      return selectAll.all() as Category[]
    },
    getById,
    create(input: CategoryInput): Category {
      const info = insert.run(input.name)
      return getById(info.lastInsertRowid as number)!
    },
    update(id: number, input: Partial<CategoryInput>): Category {
      const current = getById(id)
      if (!current) throw new Error('Category not found')
      update.run(input.name ?? current.name, id)
      return getById(id)!
    },
    remove(id: number): void {
      del.run(id)
    }
  }
}

export type CategoriesRepo = ReturnType<typeof createCategoriesRepo>
