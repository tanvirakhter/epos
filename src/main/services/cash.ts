import type { Repositories } from '../db/repositories'
import { expectedCashMinor } from '@shared/calc'
import type {
  CashSession,
  CashSessionSummary,
  CloseSessionInput,
  CashMovementInput,
  DateRange,
  OpenSessionInput
} from '@shared/types'

/**
 * Cash drawer / shift management. Expected cash for an open session is:
 *   opening float + cash sales − cash refunds + cash paid-in − cash paid-out
 * Closing records the counted cash and the variance against that expectation.
 */
export function createCashService(repos: Repositories) {
  function summarise(session: CashSession): CashSessionSummary {
    const { salesMinor, refundsMinor } = repos.cashSessions.cashSales(session.id)
    const { inMinor, outMinor } = repos.cashSessions.movementTotals(session.id)
    const expected = expectedCashMinor({
      openingFloatMinor: session.openingFloatMinor,
      cashSalesMinor: salesMinor,
      cashRefundsMinor: refundsMinor,
      cashInMinor: inMinor,
      cashOutMinor: outMinor
    })
    return {
      session,
      cashSalesMinor: salesMinor,
      cashRefundsMinor: refundsMinor,
      cashInMinor: inMinor,
      cashOutMinor: outMinor,
      expectedCashMinor: expected,
      movements: repos.cashSessions.listMovements(session.id)
    }
  }

  function current(): CashSessionSummary | null {
    const session = repos.cashSessions.getOpen()
    return session ? summarise(session) : null
  }

  function open(input: OpenSessionInput): CashSessionSummary {
    if (repos.cashSessions.getOpen()) throw new Error('A cash session is already open')
    if (!Number.isInteger(input.openingFloatMinor) || input.openingFloatMinor < 0) {
      throw new Error('Opening float must be a valid amount')
    }
    return summarise(repos.cashSessions.open(input.userId, input.openingFloatMinor, Date.now()))
  }

  function movement(input: CashMovementInput): CashSessionSummary {
    const session = repos.cashSessions.getOpen()
    if (!session) throw new Error('No cash session is open')
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) throw new Error('Amount must be positive')
    if (!input.reason.trim()) throw new Error('A reason is required')
    repos.cashSessions.addMovement(session.id, input.type, input.amountMinor, input.reason.trim(), input.userId, Date.now())
    return summarise(repos.cashSessions.getOpen()!)
  }

  function close(input: CloseSessionInput): CashSession {
    const session = repos.cashSessions.getOpen()
    if (!session) throw new Error('No cash session is open')
    if (!Number.isInteger(input.countedCashMinor) || input.countedCashMinor < 0) {
      throw new Error('Counted cash must be a valid amount')
    }
    const sum = summarise(session)
    const variance = input.countedCashMinor - sum.expectedCashMinor
    return repos.cashSessions.close({
      id: session.id,
      closedAt: Date.now(),
      closedBy: input.userId,
      counted: input.countedCashMinor,
      expected: sum.expectedCashMinor,
      variance,
      note: input.note ?? null
    })
  }

  function history(range: DateRange): CashSession[] {
    return repos.cashSessions.history(range)
  }

  return { current, open, movement, close, history }
}

export type CashService = ReturnType<typeof createCashService>
