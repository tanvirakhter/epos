import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Receipt, Wallet, Coins, Percent, TrendingUp, CalendarDays, Lock } from 'lucide-react'
import { api, call } from '../lib/api'
import { useReadySettings } from '../store/SettingsContext'
import { useAuth } from '../store/AuthContext'
import { useUI } from '../store/UIContext'
import type { DateRange, SaleSummary, ZReport } from '@shared/types'

function startOfToday(): number {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}
function startOfWeek(): number {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  const dow = (d.getDay() + 6) % 7 // Monday = 0
  d.setDate(d.getDate() - dow)
  return d.getTime()
}
function startOfMonth(): number {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(1)
  return d.getTime()
}
function startOfYear(): number {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setMonth(0, 1)
  return d.getTime()
}
function toDateInput(epoch: number): string {
  const d = new Date(epoch)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
function fromDateInput(value: string, endOfDay = false): number {
  return new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`).getTime()
}

export function ReportsPage(): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const { user } = useAuth()
  const { toast } = useUI()
  const isAdmin = user?.role === 'admin'
  const [from, setFrom] = useState(toDateInput(startOfToday()))
  const [to, setTo] = useState(toDateInput(Date.now()))
  const [report, setReport] = useState<ZReport | null>(null)
  const [history, setHistory] = useState<SaleSummary[]>([])

  const range = useCallback((): DateRange => ({ from: fromDateInput(from), to: fromDateInput(to, true) }), [from, to])

  const run = useCallback(async () => {
    try {
      const r = range()
      setReport(await call(api.reports.zReport(r)))
      setHistory(await call(api.sales.history(r)))
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }, [range, toast])

  useEffect(() => {
    void run()
  }, [run])

  const todayTo = toDateInput(Date.now())
  const applyPreset = (start: number): void => {
    setFrom(toDateInput(start))
    setTo(todayTo)
  }

  return (
    <div>
      {isAdmin ? (
        <div className="toolbar">
          <div className="seg">
            <button onClick={() => applyPreset(startOfToday())}><CalendarDays size={16} /> {t('reports.today')}</button>
            <button onClick={() => applyPreset(startOfWeek())}>{t('reports.thisWeek')}</button>
            <button onClick={() => applyPreset(startOfMonth())}>{t('reports.thisMonth')}</button>
            <button onClick={() => applyPreset(startOfYear())}>{t('reports.thisYear')}</button>
          </div>
          <span className="spacer" />
          <div style={{ flex: '0 0 auto' }}><label>{t('reports.from')}</label><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div style={{ flex: '0 0 auto' }}><label>{t('reports.to')}</label><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <div style={{ flex: '0 0 auto', alignSelf: 'flex-end' }}><button className="primary" onClick={() => void run()}>{t('reports.run')}</button></div>
        </div>
      ) : (
        <div className="toolbar">
          <span className="badge accent"><CalendarDays size={13} /> {t('reports.today')}</span>
          <span className="muted"><Lock size={13} style={{ verticalAlign: '-2px' }} /> {t('reports.cashierLocked')}</span>
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <h3>{t('reports.zReport')}</h3>
          {report && (
            <>
              <div className="stat-grid">
                <div className="stat"><div className="label"><Receipt size={14} /> {t('reports.saleCount')}</div><div className="value">{report.saleCount}</div></div>
                <div className="stat"><div className="label"><TrendingUp size={14} /> {t('reports.grossTotal')}</div><div className="value">{format.money(report.grossTotalMinor)}</div></div>
                <div className="stat"><div className="label"><Wallet size={14} /> {t('reports.netTotal')}</div><div className="value">{format.money(report.netTotalMinor)}</div></div>
                <div className="stat"><div className="label"><Coins size={14} /> {t('reports.taxTotal')}</div><div className="value">{format.money(report.taxTotalMinor)}</div></div>
                <div className="stat"><div className="label"><Percent size={14} /> {t('reports.discountTotal')}</div><div className="value">{format.money(report.discountTotalMinor)}</div></div>
              </div>

              <h4>{t('reports.byPayment')}</h4>
              <table>
                <tbody>
                  {report.byPaymentMethod.map((p) => (
                    <tr key={p.method}><td>{t(`register.${p.method}`)} <span className="muted">({p.count})</span></td><td className="num">{format.money(p.amountMinor)}</td></tr>
                  ))}
                  {report.byPaymentMethod.length === 0 && <tr><td className="muted">{t('reports.noSales')}</td></tr>}
                </tbody>
              </table>

              <h4>{t('reports.byTax')}</h4>
              <table>
                <tbody>
                  {report.byTaxRate.map((r) => (
                    <tr key={r.taxRateId}>
                      <td>{r.name} <span className="muted">({r.rate}%)</span></td>
                      <td className="num">{format.money(r.netMinor)} + {format.money(r.taxMinor)}</td>
                    </tr>
                  ))}
                  {report.byTaxRate.length === 0 && <tr><td className="muted">{t('reports.noSales')}</td></tr>}
                </tbody>
              </table>
            </>
          )}
        </div>

        <div className="card">
          <h3>{t('reports.salesHistory')}</h3>
          <table>
            <thead>
              <tr>
                <th>{t('reports.receiptNo')}</th>
                <th>{t('reports.time')}</th>
                <th>{t('reports.cashier')}</th>
                <th className="num">{t('reports.items')}</th>
                <th className="num">{t('register.total')}</th>
              </tr>
            </thead>
            <tbody>
              {history.map((s) => (
                <tr key={s.id}>
                  <td>#{s.id}</td>
                  <td className="muted">{format.dateTime(s.createdAt)}</td>
                  <td>{s.userName}</td>
                  <td className="num">{s.itemCount}</td>
                  <td className="num">{format.money(s.totalMinor)}</td>
                </tr>
              ))}
              {history.length === 0 && <tr><td colSpan={5} className="empty-state">{t('reports.noSales')}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
