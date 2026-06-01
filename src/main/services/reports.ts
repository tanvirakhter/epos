import type { Repositories } from '../db/repositories'
import type { DashboardData, DateRange, ZReport } from '@shared/types'

/**
 * Reporting service. The Z-report aggregation lives in the sales repo (it is
 * pure SQL); this service enriches the per-tax-rate rows with the current rate
 * percentage, and assembles the dashboard KPIs.
 */
export function createReportsService(repos: Repositories) {
  function zReport(range: DateRange): ZReport {
    const report = repos.sales.zReport(range)
    const rates = new Map(repos.taxRates.list().map((r) => [r.id, r.rate]))
    report.byTaxRate = report.byTaxRate.map((row) => ({ ...row, rate: rates.get(row.taxRateId) ?? 0 }))
    return report
  }

  function dashboard(range: DateRange): DashboardData {
    const summary = repos.sales.summary(range)
    const avg = summary.count > 0 ? Math.round(summary.takingsMinor / summary.count) : 0
    return {
      takingsMinor: summary.takingsMinor,
      transactionCount: summary.count,
      avgBasketMinor: avg,
      itemsSold: summary.itemsSold,
      topItems: repos.sales.topItems(range, 5),
      lowStock: repos.items.lowStock(),
      hasOpenSession: repos.cashSessions.getOpen() !== null
    }
  }

  return { zReport, dashboard }
}

export type ReportsService = ReturnType<typeof createReportsService>
