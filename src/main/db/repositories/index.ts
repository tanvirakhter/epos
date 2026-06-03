import type { Db } from '../connection'
import { createSettingsRepo } from './settings'
import { createTaxRatesRepo } from './taxRates'
import { createCategoriesRepo } from './categories'
import { createItemsRepo } from './items'
import { createCustomersRepo } from './customers'
import { createUsersRepo } from './users'
import { createSalesRepo } from './sales'
import { createStockMovementsRepo } from './stockMovements'
import { createCashSessionsRepo } from './cashSessions'
import { createParkedSalesRepo } from './parkedSales'
import { createAuditRepo } from './audit'

export function createRepositories(db: Db) {
  return {
    settings: createSettingsRepo(db),
    taxRates: createTaxRatesRepo(db),
    categories: createCategoriesRepo(db),
    items: createItemsRepo(db),
    customers: createCustomersRepo(db),
    users: createUsersRepo(db),
    sales: createSalesRepo(db),
    stockMovements: createStockMovementsRepo(db),
    cashSessions: createCashSessionsRepo(db),
    parkedSales: createParkedSalesRepo(db),
    audit: createAuditRepo(db)
  }
}

export type Repositories = ReturnType<typeof createRepositories>
