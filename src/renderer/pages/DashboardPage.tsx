import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Wallet, Receipt, ShoppingBag, TrendingUp, AlertTriangle, Plus, Crown } from 'lucide-react'
import { api, call } from '../lib/api'
import { useReadySettings } from '../store/SettingsContext'
import { useUI } from '../store/UIContext'
import { formatQuantity } from '@shared/units'
import type { DashboardData } from '@shared/types'

function todayRange(): { from: number; to: number } {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date()
  end.setHours(23, 59, 59, 999)
  return { from: start.getTime(), to: end.getTime() }
}

export function DashboardPage({ onNavigateRegister }: { onNavigateRegister: () => void }): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const { toast } = useUI()
  const [data, setData] = useState<DashboardData | null>(null)

  useEffect(() => {
    void call(api.reports.dashboard(todayRange()))
      .then(setData)
      .catch((err) => toast('error', err instanceof Error ? err.message : String(err)))
  }, [toast])

  return (
    <div>
      <div className="toolbar">
        <span className={`badge ${data?.hasOpenSession ? 'ok' : 'off'}`}>
          <Wallet size={13} /> {data?.hasOpenSession ? t('dashboard.tillOpen') : t('dashboard.tillClosed')}
        </span>
        <span className="spacer" />
        <button className="primary" onClick={onNavigateRegister}><Plus size={18} /> {t('dashboard.newSale')}</button>
      </div>

      <div className="kpi-grid">
        <Kpi icon={<Wallet size={18} />} label={t('dashboard.todaysTakings')} value={format.money(data?.takingsMinor ?? 0)} accent />
        <Kpi icon={<Receipt size={18} />} label={t('dashboard.transactions')} value={String(data?.transactionCount ?? 0)} />
        <Kpi icon={<TrendingUp size={18} />} label={t('dashboard.avgBasket')} value={format.money(data?.avgBasketMinor ?? 0)} />
        <Kpi icon={<ShoppingBag size={18} />} label={t('dashboard.itemsSold')} value={String(Math.round((data?.itemsSold ?? 0) * 100) / 100)} />
      </div>

      <div className="grid-2" style={{ marginTop: '1.25rem' }}>
        <div className="card">
          <h3><Crown size={18} style={{ verticalAlign: '-3px', color: 'var(--accent)' }} /> {t('dashboard.topSellers')}</h3>
          <table>
            <tbody>
              {(data?.topItems ?? []).map((it, i) => (
                <tr key={i}>
                  <td><span className="rank">{i + 1}</span> {it.name}</td>
                  <td className="num muted">{Math.round(it.quantity * 100) / 100} {t('dashboard.sold')}</td>
                  <td className="num">{format.money(it.revenueMinor)}</td>
                </tr>
              ))}
              {data && data.topItems.length === 0 && <tr><td className="empty-state">{t('dashboard.noSales')}</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h3><AlertTriangle size={18} style={{ verticalAlign: '-3px', color: 'var(--warning)' }} /> {t('dashboard.lowStock')}</h3>
          <table>
            <tbody>
              {(data?.lowStock ?? []).map((it) => (
                <tr key={it.id}>
                  <td>{it.name}</td>
                  <td className="num"><span className="badge off">{formatQuantity(it.stock, it.unit)}</span></td>
                  <td className="num muted">≤ {formatQuantity(it.lowStock, it.unit)}</td>
                </tr>
              ))}
              {data && data.lowStock.length === 0 && <tr><td className="empty-state">{t('dashboard.noLowStock')}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function Kpi({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: string; accent?: boolean }): React.JSX.Element {
  return (
    <div className={`kpi${accent ? ' kpi-accent' : ''}`}>
      <div className="kpi-ico">{icon}</div>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
    </div>
  )
}
