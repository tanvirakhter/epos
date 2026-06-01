import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Wallet, ArrowDownToLine, ArrowUpFromLine, LockKeyhole, Banknote } from 'lucide-react'
import { api, call } from '../lib/api'
import { useReadySettings } from '../store/SettingsContext'
import { useAuth } from '../store/AuthContext'
import { useUI } from '../store/UIContext'
import { parseMoneyMajor } from '@shared/validation'
import type { CashSession, CashSessionSummary } from '@shared/types'

export function CashPage(): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const { user } = useAuth()
  const { toast, confirm } = useUI()
  const isAdmin = user?.role === 'admin'
  const [summary, setSummary] = useState<CashSessionSummary | null>(null)
  const [history, setHistory] = useState<CashSession[]>([])
  const [floatStr, setFloatStr] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [counted, setCounted] = useState('')

  const reload = useCallback(async () => {
    try {
      setSummary(await call(api.cash.current()))
      if (isAdmin) {
        const to = Date.now()
        const from = to - 30 * 24 * 60 * 60 * 1000
        setHistory(await call(api.cash.history({ from, to })))
      }
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }, [toast, isAdmin])

  useEffect(() => {
    void reload()
  }, [reload])

  const openTill = async (): Promise<void> => {
    const f = parseMoneyMajor(floatStr || '0')
    if (!f.ok) return toast('error', f.error ?? 'Invalid float')
    try {
      await call(api.cash.open({ openingFloatMinor: f.value!, userId: user!.id }))
      setFloatStr('')
      toast('success', t('cash.openTill'))
      await reload()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const move = async (type: 'in' | 'out'): Promise<void> => {
    const a = parseMoneyMajor(amount)
    if (!a.ok) return toast('error', a.error ?? 'Invalid amount')
    if (!reason.trim()) return toast('error', t('cash.reason'))
    try {
      await call(api.cash.movement({ type, amountMinor: a.value!, reason: reason.trim(), userId: user!.id }))
      setAmount('')
      setReason('')
      await reload()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const closeTill = async (): Promise<void> => {
    const c = parseMoneyMajor(counted)
    if (!c.ok) return toast('error', c.error ?? 'Invalid amount')
    if (!(await confirm({ title: t('cash.confirmClose'), confirmLabel: t('cash.closeTill') }))) return
    try {
      const session = await call(api.cash.close({ countedCashMinor: c.value!, userId: user!.id }))
      const v = session.varianceMinor ?? 0
      const label = v === 0 ? t('cash.balanced') : `${format.money(Math.abs(v))} ${v > 0 ? t('cash.over') : t('cash.short')}`
      toast(v === 0 ? 'success' : 'info', `${t('cash.variance')}: ${label}`)
      setCounted('')
      await reload()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div>
      {!summary ? (
        <div className="card" style={{ maxWidth: 440 }}>
          <h3><Wallet size={18} style={{ verticalAlign: '-3px' }} /> {t('cash.noSession')}</h3>
          <p className="muted">{t('cash.openPrompt')}</p>
          <div className="field"><label>{t('cash.openingFloat')}</label><input value={floatStr} onChange={(e) => setFloatStr(e.target.value)} placeholder="100.00" autoFocus /></div>
          <button className="primary lg block" onClick={() => void openTill()}><Wallet size={18} /> {t('cash.openTill')}</button>
        </div>
      ) : (
        <div className="grid-2">
          <div className="card">
            <h3>{t('cash.currentSession')}</h3>
            <div className="stat-grid">
              <div className="stat"><div className="label">{t('cash.expectedCash')}</div><div className="value">{format.money(summary.expectedCashMinor)}</div></div>
              <div className="stat"><div className="label">{t('cash.cashSales')}</div><div className="value">{format.money(summary.cashSalesMinor)}</div></div>
            </div>
            <table style={{ marginTop: '0.8rem' }}>
              <tbody>
                <tr><td>{t('cash.float')}</td><td className="num">{format.money(summary.session.openingFloatMinor)}</td></tr>
                <tr><td>{t('cash.cashSales')}</td><td className="num">{format.money(summary.cashSalesMinor)}</td></tr>
                <tr><td>{t('cash.cashRefunds')}</td><td className="num">−{format.money(summary.cashRefundsMinor)}</td></tr>
                <tr><td>{t('cash.paidIn')}</td><td className="num">{format.money(summary.cashInMinor)}</td></tr>
                <tr><td>{t('cash.paidOut')}</td><td className="num">−{format.money(summary.cashOutMinor)}</td></tr>
              </tbody>
            </table>
            <p className="muted" style={{ fontSize: '0.82rem' }}>{t('cash.openedBy')}: {summary.session.openedByName}</p>

            <h4>{t('cash.closeTill')}</h4>
            <div className="row">
              <div className="field" style={{ marginBottom: 0 }}><label>{t('cash.countedCash')}</label><input value={counted} onChange={(e) => setCounted(e.target.value)} placeholder="0.00" /></div>
              <div style={{ flex: '0 0 auto', alignSelf: 'flex-end' }}><button className="danger" style={{ height: 'var(--control-h)' }} onClick={() => void closeTill()}><LockKeyhole size={18} /> {t('cash.closeTill')}</button></div>
            </div>
          </div>

          <div className="card">
            <h3><Banknote size={18} style={{ verticalAlign: '-3px' }} /> {t('cash.cashIn')} / {t('cash.cashOut')}</h3>
            <div className="row">
              <div className="field"><label>{t('cash.amount')}</label><input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" /></div>
              <div className="field" style={{ flex: 2 }}><label>{t('cash.reason')}</label><input value={reason} onChange={(e) => setReason(e.target.value)} /></div>
            </div>
            <div className="row">
              <button className="block" onClick={() => void move('in')}><ArrowDownToLine size={18} /> {t('cash.cashIn')}</button>
              <button className="block" onClick={() => void move('out')}><ArrowUpFromLine size={18} /> {t('cash.cashOut')}</button>
            </div>

            <h4>{t('cash.movements')}</h4>
            <table>
              <tbody>
                {summary.movements.map((m) => (
                  <tr key={m.id}>
                    <td><span className={`badge ${m.type === 'in' ? 'ok' : 'off'}`}>{m.type === 'in' ? t('cash.in') : t('cash.out')}</span> {m.reason}</td>
                    <td className="num">{m.type === 'in' ? '' : '−'}{format.money(m.amountMinor)}</td>
                  </tr>
                ))}
                {summary.movements.length === 0 && <tr><td className="muted">—</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isAdmin && history.length > 0 && (
        <div className="card" style={{ marginTop: '1.25rem' }}>
          <h3>{t('cash.history')}</h3>
          <table>
            <thead>
              <tr><th>{t('cash.openedAt')}</th><th>{t('cash.openedBy')}</th><th className="num">{t('cash.float')}</th><th className="num">{t('cash.expected')}</th><th className="num">{t('cash.counted')}</th><th className="num">{t('cash.variance')}</th></tr>
            </thead>
            <tbody>
              {history.filter((s) => s.status === 'closed').map((s) => (
                <tr key={s.id}>
                  <td className="muted">{format.dateTime(s.openedAt)}</td>
                  <td>{s.openedByName}</td>
                  <td className="num">{format.money(s.openingFloatMinor)}</td>
                  <td className="num">{format.money(s.expectedCashMinor ?? 0)}</td>
                  <td className="num">{format.money(s.countedCashMinor ?? 0)}</td>
                  <td className="num"><span className={`badge ${(s.varianceMinor ?? 0) === 0 ? 'ok' : 'off'}`}>{(s.varianceMinor ?? 0) >= 0 ? '' : '−'}{format.money(Math.abs(s.varianceMinor ?? 0))}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
