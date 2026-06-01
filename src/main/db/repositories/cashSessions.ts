import type { Db } from '../connection'
import type { CashSession, CashMovement, DateRange } from '@shared/types'

interface SessionRow {
  id: number
  opened_at: number
  opened_by_name: string
  opening_float_minor: number
  closed_at: number | null
  closed_by_name: string | null
  counted_cash_minor: number | null
  expected_cash_minor: number | null
  variance_minor: number | null
  status: 'open' | 'closed'
  note: string | null
}

const toSession = (r: SessionRow): CashSession => ({
  id: r.id,
  openedAt: r.opened_at,
  openedByName: r.opened_by_name,
  openingFloatMinor: r.opening_float_minor,
  closedAt: r.closed_at,
  closedByName: r.closed_by_name,
  countedCashMinor: r.counted_cash_minor,
  expectedCashMinor: r.expected_cash_minor,
  varianceMinor: r.variance_minor,
  status: r.status,
  note: r.note
})

const SELECT = `
  SELECT s.*, o.name AS opened_by_name, c.name AS closed_by_name
  FROM cash_sessions s
  JOIN users o ON o.id = s.opened_by
  LEFT JOIN users c ON c.id = s.closed_by
`

export function createCashSessionsRepo(db: Db) {
  const selectOpen = db.prepare(`${SELECT} WHERE s.status = 'open' ORDER BY s.id DESC LIMIT 1`)
  const selectById = db.prepare(`${SELECT} WHERE s.id = ?`)
  const insertSession = db.prepare(
    'INSERT INTO cash_sessions (opened_at, opened_by, opening_float_minor, status) VALUES (?, ?, ?, \'open\')'
  )
  const closeSession = db.prepare(`
    UPDATE cash_sessions SET closed_at = @closedAt, closed_by = @closedBy, counted_cash_minor = @counted,
      expected_cash_minor = @expected, variance_minor = @variance, status = 'closed', note = @note
    WHERE id = @id
  `)
  const insertMovement = db.prepare(
    'INSERT INTO cash_movements (session_id, type, amount_minor, reason, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  )
  const selectMovements = db.prepare('SELECT * FROM cash_movements WHERE session_id = ? ORDER BY id')
  const sumMovements = db.prepare(
    "SELECT type, COALESCE(SUM(amount_minor),0) AS total FROM cash_movements WHERE session_id = ? GROUP BY type"
  )
  // Net cash taken in the session (cash payments minus refund cash-outs).
  const cashSalesAgg = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN s.type = 'sale'   THEN p.amount_minor ELSE 0 END), 0) AS sales,
      -- refund cash payments are stored negative; negate to a positive magnitude
      COALESCE(SUM(CASE WHEN s.type = 'refund' THEN -p.amount_minor ELSE 0 END), 0) AS refunds
    FROM sale_payments p
    JOIN sales s ON s.id = p.sale_id
    WHERE s.session_id = ? AND p.method = 'cash'
  `)

  return {
    getOpen(): CashSession | null {
      const r = selectOpen.get() as SessionRow | undefined
      return r ? toSession(r) : null
    },
    getById(id: number): CashSession | null {
      const r = selectById.get(id) as SessionRow | undefined
      return r ? toSession(r) : null
    },
    open(openedBy: number, openingFloatMinor: number, openedAt: number): CashSession {
      const info = insertSession.run(openedAt, openedBy, openingFloatMinor)
      return this.getById(info.lastInsertRowid as number)!
    },
    addMovement(sessionId: number, type: 'in' | 'out', amountMinor: number, reason: string, userId: number, createdAt: number): void {
      insertMovement.run(sessionId, type, amountMinor, reason, userId, createdAt)
    },
    listMovements(sessionId: number): CashMovement[] {
      return (selectMovements.all(sessionId) as Record<string, unknown>[]).map((r) => ({
        id: r.id as number,
        type: r.type as 'in' | 'out',
        amountMinor: r.amount_minor as number,
        reason: (r.reason as string | null) ?? null,
        createdAt: r.created_at as number
      }))
    },
    movementTotals(sessionId: number): { inMinor: number; outMinor: number } {
      const rows = sumMovements.all(sessionId) as { type: 'in' | 'out'; total: number }[]
      let inMinor = 0
      let outMinor = 0
      for (const r of rows) {
        if (r.type === 'in') inMinor = r.total
        else outMinor = r.total
      }
      return { inMinor, outMinor }
    },
    cashSales(sessionId: number): { salesMinor: number; refundsMinor: number } {
      const r = cashSalesAgg.get(sessionId) as { sales: number; refunds: number }
      return { salesMinor: r.sales, refundsMinor: r.refunds }
    },
    close(input: { id: number; closedAt: number; closedBy: number; counted: number; expected: number; variance: number; note: string | null }): CashSession {
      closeSession.run(input)
      return this.getById(input.id)!
    },
    history(range: DateRange): CashSession[] {
      const rows = db
        .prepare(`${SELECT} WHERE s.opened_at >= ? AND s.opened_at < ? ORDER BY s.id DESC`)
        .all(range.from, range.to) as SessionRow[]
      return rows.map(toSession)
    }
  }
}

export type CashSessionsRepo = ReturnType<typeof createCashSessionsRepo>
