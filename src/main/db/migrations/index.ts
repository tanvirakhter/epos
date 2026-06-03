import type { Db } from '../connection'
import { hashPin } from '../../security/pin'

export interface Migration {
  version: number
  name: string
  up(db: Db): void
}

/**
 * Forward-only migrations. Add new ones with the next version number; never
 * edit a migration that has already shipped. The runner applies any whose
 * version exceeds the database's recorded user_version.
 */
export const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial schema',
    up(db) {
      db.exec(`
        CREATE TABLE settings (
          key   TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE TABLE tax_rates (
          id         INTEGER PRIMARY KEY AUTOINCREMENT,
          name       TEXT    NOT NULL,
          rate       REAL    NOT NULL CHECK (rate >= 0),
          inclusive  INTEGER NOT NULL DEFAULT 1 CHECK (inclusive IN (0, 1)),
          region     TEXT    NOT NULL DEFAULT '',
          is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1))
        );

        CREATE TABLE categories (
          id   INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE
        );

        CREATE TABLE items (
          id          INTEGER PRIMARY KEY AUTOINCREMENT,
          sku         TEXT    NOT NULL UNIQUE,
          name        TEXT    NOT NULL,
          barcode     TEXT    UNIQUE,
          category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
          price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
          tax_rate_id INTEGER NOT NULL REFERENCES tax_rates(id),
          stock       REAL    NOT NULL DEFAULT 0,
          active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
        );
        CREATE INDEX idx_items_barcode  ON items(barcode);
        CREATE INDEX idx_items_category ON items(category_id);

        CREATE TABLE customers (
          id             INTEGER PRIMARY KEY AUTOINCREMENT,
          name           TEXT    NOT NULL,
          email          TEXT,
          phone          TEXT,
          loyalty_points INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points >= 0)
        );

        CREATE TABLE users (
          id       INTEGER PRIMARY KEY AUTOINCREMENT,
          name     TEXT    NOT NULL,
          role     TEXT    NOT NULL CHECK (role IN ('admin', 'cashier')),
          pin_hash TEXT    NOT NULL,
          active   INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
        );

        CREATE TABLE sales (
          id                   INTEGER PRIMARY KEY AUTOINCREMENT,
          created_at           INTEGER NOT NULL,
          user_id              INTEGER NOT NULL REFERENCES users(id),
          customer_id          INTEGER REFERENCES customers(id) ON DELETE SET NULL,
          subtotal_net_minor   INTEGER NOT NULL,
          tax_total_minor      INTEGER NOT NULL,
          discount_total_minor INTEGER NOT NULL,
          total_minor          INTEGER NOT NULL,
          change_minor         INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX idx_sales_created_at ON sales(created_at);

        CREATE TABLE sale_lines (
          id                 INTEGER PRIMARY KEY AUTOINCREMENT,
          sale_id            INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
          item_id            INTEGER REFERENCES items(id) ON DELETE SET NULL,
          name               TEXT    NOT NULL,
          quantity           REAL    NOT NULL,
          unit_price_minor   INTEGER NOT NULL,
          line_discount_minor INTEGER NOT NULL DEFAULT 0,
          tax_rate_id        INTEGER REFERENCES tax_rates(id),
          tax_rate_name      TEXT    NOT NULL,
          net_minor          INTEGER NOT NULL,
          tax_minor          INTEGER NOT NULL,
          gross_minor        INTEGER NOT NULL
        );
        CREATE INDEX idx_sale_lines_sale ON sale_lines(sale_id);

        CREATE TABLE sale_payments (
          id           INTEGER PRIMARY KEY AUTOINCREMENT,
          sale_id      INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
          method       TEXT    NOT NULL CHECK (method IN ('cash', 'card')),
          amount_minor INTEGER NOT NULL
        );
        CREATE INDEX idx_sale_payments_sale ON sale_payments(sale_id);
      `)
    }
  },
  {
    version: 2,
    name: 'seed UK defaults and sample data',
    up(db) {
      // --- Default settings (UK-first, all overridable in the Settings screen) ---
      const defaultSettings: Record<string, string> = {
        businessName: 'My Shop',
        currencyCode: 'GBP',
        locale: 'en-GB',
        timezone: 'Europe/London',
        dateStyle: 'medium',
        timeStyle: 'short',
        language: 'en',
        taxInclusiveDefault: 'true',
        receiptHeader: 'My Shop',
        receiptFooter: 'VAT No. GB000000000\nThank you for your custom!',
        printerType: 'none',
        printerTarget: '',
        printerWidth: '42'
      }
      const insSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)')
      for (const [k, v] of Object.entries(defaultSettings)) insSetting.run(k, v)

      // --- UK VAT seed rates (inclusive, since UK shelf prices include VAT) ---
      const insRate = db.prepare(
        'INSERT INTO tax_rates (name, rate, inclusive, region, is_default) VALUES (?, ?, ?, ?, ?)'
      )
      const standardId = insRate.run('Standard Rate', 20, 1, 'UK', 1).lastInsertRowid as number
      insRate.run('Reduced Rate', 5, 1, 'UK', 0)
      const zeroId = insRate.run('Zero Rate', 0, 1, 'UK', 0).lastInsertRowid as number

      // --- Sample categories ---
      const insCat = db.prepare('INSERT INTO categories (name) VALUES (?)')
      const generalId = insCat.run('General').lastInsertRowid as number
      const foodId = insCat.run('Food').lastInsertRowid as number
      const drinksId = insCat.run('Drinks').lastInsertRowid as number

      // --- Sample items (prices in pence, VAT-inclusive) ---
      const insItem = db.prepare(`
        INSERT INTO items (sku, name, barcode, category_id, price_minor, tax_rate_id, stock, active)
        VALUES (@sku, @name, @barcode, @categoryId, @priceMinor, @taxRateId, @stock, 1)
      `)
      const items = [
        { sku: 'SKU-001', name: 'Carrier Bag', barcode: '5012345000019', categoryId: generalId, priceMinor: 10, taxRateId: standardId, stock: 500 },
        { sku: 'SKU-002', name: 'Bottled Water 500ml', barcode: '5012345000026', categoryId: drinksId, priceMinor: 90, taxRateId: standardId, stock: 200 },
        { sku: 'SKU-003', name: 'Loaf of Bread', barcode: '5012345000033', categoryId: foodId, priceMinor: 120, taxRateId: zeroId, stock: 60 },
        { sku: 'SKU-004', name: 'Coffee Cup', barcode: '5012345000040', categoryId: drinksId, priceMinor: 250, taxRateId: standardId, stock: 80 }
      ]
      for (const it of items) insItem.run(it)

      // --- Default users with PINs (CHANGE THESE — documented in README) ---
      const insUser = db.prepare('INSERT INTO users (name, role, pin_hash, active) VALUES (?, ?, ?, 1)')
      insUser.run('Administrator', 'admin', hashPin('1234'))
      insUser.run('Cashier', 'cashier', hashPin('0000'))

      // --- A sample loyalty customer ---
      db.prepare('INSERT INTO customers (name, email, phone, loyalty_points) VALUES (?, ?, ?, ?)').run(
        'Walk-in Regular',
        null,
        null,
        0
      )
    }
  },
  {
    version: 3,
    name: 'add item image column',
    up(db) {
      // Stores the on-disk filename of an uploaded product image (in the app's
      // item-images directory), not the image bytes — keeps the DB small.
      db.exec('ALTER TABLE items ADD COLUMN image TEXT')
    }
  },
  {
    version: 4,
    name: 'add UI theme setting',
    up(db) {
      db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING').run('theme', 'dark')
    }
  },
  {
    version: 5,
    name: 'supermarket ops: units, cost, stock ledger, cash sessions, parked sales, refunds',
    up(db) {
      // New operational tables first (sales/items reference cash_sessions below).
      db.exec(`
        CREATE TABLE stock_movements (
          id         INTEGER PRIMARY KEY AUTOINCREMENT,
          item_id    INTEGER REFERENCES items(id) ON DELETE SET NULL,
          delta      REAL    NOT NULL,
          reason     TEXT    NOT NULL,
          reference  TEXT,
          note       TEXT,
          user_id    INTEGER REFERENCES users(id),
          created_at INTEGER NOT NULL
        );
        CREATE INDEX idx_stock_mov_item ON stock_movements(item_id);
        CREATE INDEX idx_stock_mov_created ON stock_movements(created_at);

        CREATE TABLE cash_sessions (
          id                  INTEGER PRIMARY KEY AUTOINCREMENT,
          opened_at           INTEGER NOT NULL,
          opened_by           INTEGER NOT NULL REFERENCES users(id),
          opening_float_minor INTEGER NOT NULL,
          closed_at           INTEGER,
          closed_by           INTEGER REFERENCES users(id),
          counted_cash_minor  INTEGER,
          expected_cash_minor INTEGER,
          variance_minor      INTEGER,
          status              TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
          note                TEXT
        );
        CREATE INDEX idx_cash_sessions_status ON cash_sessions(status);

        CREATE TABLE cash_movements (
          id           INTEGER PRIMARY KEY AUTOINCREMENT,
          session_id   INTEGER NOT NULL REFERENCES cash_sessions(id) ON DELETE CASCADE,
          type         TEXT    NOT NULL CHECK (type IN ('in','out')),
          amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
          reason       TEXT,
          user_id      INTEGER REFERENCES users(id),
          created_at   INTEGER NOT NULL
        );
        CREATE INDEX idx_cash_mov_session ON cash_movements(session_id);

        CREATE TABLE parked_sales (
          id         INTEGER PRIMARY KEY AUTOINCREMENT,
          label      TEXT    NOT NULL,
          payload    TEXT    NOT NULL,
          user_id    INTEGER REFERENCES users(id),
          created_at INTEGER NOT NULL
        );
      `)

      // Item enrichment: unit of measure, cost price, low-stock threshold.
      db.exec(`ALTER TABLE items ADD COLUMN unit TEXT NOT NULL DEFAULT 'each'`)
      db.exec(`ALTER TABLE items ADD COLUMN cost_minor INTEGER NOT NULL DEFAULT 0`)
      db.exec(`ALTER TABLE items ADD COLUMN low_stock REAL NOT NULL DEFAULT 0`)

      // Sale classification + links to refunds and cash sessions.
      db.exec(`ALTER TABLE sales ADD COLUMN type TEXT NOT NULL DEFAULT 'sale'`)
      db.exec(`ALTER TABLE sales ADD COLUMN original_sale_id INTEGER REFERENCES sales(id)`)
      db.exec(`ALTER TABLE sales ADD COLUMN session_id INTEGER REFERENCES cash_sessions(id)`)
    }
  },
  {
    version: 6,
    name: 'enrich sample data: costs, low-stock, a weighed item',
    up(db) {
      // Cost prices + a low-stock alert on the sample items (so margins show).
      const setCost = db.prepare('UPDATE items SET cost_minor = ?, low_stock = ? WHERE sku = ?')
      setCost.run(4, 0, 'SKU-001') // carrier bag
      setCost.run(50, 50, 'SKU-002') // bottled water — alert at 50
      setCost.run(70, 20, 'SKU-003') // bread
      setCost.run(120, 0, 'SKU-004') // coffee cup

      // A weighed produce item priced per kg, demonstrating scale barcodes.
      // Its 5-digit barcode "00005" matches the item code embedded in a
      // variable-measure (prefix-2) scale label.
      const zero = db.prepare("SELECT id FROM tax_rates WHERE name = 'Zero Rate'").get() as { id: number } | undefined
      const produce = db.prepare("SELECT id FROM categories WHERE name = 'Food'").get() as { id: number } | undefined
      if (zero) {
        db.prepare(`
          INSERT INTO items (sku, name, barcode, category_id, price_minor, tax_rate_id, stock, active, unit, cost_minor, low_stock)
          VALUES (@sku, @name, @barcode, @categoryId, @priceMinor, @taxRateId, @stock, 1, 'kg', @costMinor, @lowStock)
        `).run({
          sku: 'SKU-005',
          name: 'Loose Bananas',
          barcode: '00005',
          categoryId: produce?.id ?? null,
          priceMinor: 120,
          taxRateId: zero.id,
          stock: 40,
          costMinor: 60,
          lowStock: 10
        })
      }
    }
  },
  {
    version: 7,
    name: 'audit log + cumulative refund tracking',
    up(db) {
      // Append-only, hash-chained audit trail (tamper-evident).
      db.exec(`
        CREATE TABLE audit_log (
          id        INTEGER PRIMARY KEY AUTOINCREMENT,
          at        INTEGER NOT NULL,
          user_id   INTEGER,
          user_name TEXT,
          action    TEXT    NOT NULL,
          detail    TEXT,
          prev_hash TEXT,
          hash      TEXT    NOT NULL
        );
        CREATE INDEX idx_audit_at ON audit_log(at);
      `)
      // Link refund lines back to the original sale line they reverse, so total
      // refunds per line can be capped across multiple refund transactions.
      db.exec('ALTER TABLE sale_lines ADD COLUMN original_line_id INTEGER REFERENCES sale_lines(id)')
    }
  }
]
