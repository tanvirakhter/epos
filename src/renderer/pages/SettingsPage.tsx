import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Pencil, Trash2, Save, Printer, Sun, Moon, ScrollText, DatabaseBackup, Download, Upload, FileSpreadsheet, KeyRound, RefreshCw } from 'lucide-react'
import { api, call } from '../lib/api'
import { useSettings, useReadySettings } from '../store/SettingsContext'
import { useUI } from '../store/UIContext'
import { useLicense } from '../store/LicenseContext'
import { Modal } from '../components/Modal'
import type { AppSettings, AuditEntry, TaxRate, TaxRateInput } from '@shared/types'

export function SettingsPage(): React.JSX.Element {
  const { t } = useTranslation()
  const { settings, update } = useSettings()
  const { toast, confirm } = useUI()
  const [draft, setDraft] = useState<AppSettings | null>(settings)
  const [taxRates, setTaxRates] = useState<TaxRate[]>([])
  const [editingRate, setEditingRate] = useState<TaxRate | 'new' | null>(null)

  useEffect(() => {
    setDraft(settings)
  }, [settings])

  const reloadRates = useCallback(async () => {
    try {
      setTaxRates(await call(api.taxRates.list()))
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }, [toast])

  useEffect(() => {
    void reloadRates()
  }, [reloadRates])

  if (!draft) return <div className="muted">{t('app.loading')}</div>

  const set = <K extends keyof AppSettings>(key: K, value: AppSettings[K]): void => setDraft({ ...draft, [key]: value })

  const save = async (): Promise<void> => {
    try {
      await update(draft)
      toast('success', t('settings.saved'))
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const testPrint = async (): Promise<void> => {
    try {
      await update(draft)
      await call(api.printer.test())
      toast('success', t('settings.testPrint'))
    } catch (err) {
      toast('error', err instanceof Error ? err.message : t('errors.printFailed'))
    }
  }

  const removeRate = async (id: number): Promise<void> => {
    if (!(await confirm({ title: t('app.delete') + '?', danger: true, confirmLabel: t('app.delete') }))) return
    try {
      await call(api.taxRates.remove(id))
      await reloadRates()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div>
      <div className="toolbar">
        <span className="spacer" />
        <button className="primary" onClick={() => void save()}><Save size={18} /> {t('app.save')}</button>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>{t('settings.business')}</h3>
          <div className="field"><label>{t('settings.businessName')}</label><input value={draft.businessName} onChange={(e) => set('businessName', e.target.value)} /></div>

          <h3>{t('settings.appearance')}</h3>
          <div className="seg">
            <button className={draft.theme === 'light' ? 'active' : ''} onClick={() => set('theme', 'light')}><Sun size={16} /> {t('settings.light')}</button>
            <button className={draft.theme === 'dark' ? 'active' : ''} onClick={() => set('theme', 'dark')}><Moon size={16} /> {t('settings.dark')}</button>
          </div>
          <div className="field" style={{ marginTop: '0.9rem' }}>
            <label>{t('settings.autoLogout')}</label>
            <input type="number" min={0} value={draft.autoLogoutMinutes} onChange={(e) => set('autoLogoutMinutes', Number(e.target.value))} />
          </div>

          <h3 style={{ marginTop: '1.4rem' }}>{t('settings.localisation')}</h3>
          <div className="row">
            <div className="field"><label>{t('settings.currency')}</label><input value={draft.currencyCode} onChange={(e) => set('currencyCode', e.target.value.toUpperCase())} /></div>
            <div className="field"><label>{t('settings.locale')}</label><input value={draft.locale} onChange={(e) => set('locale', e.target.value)} /></div>
          </div>
          <div className="field"><label>{t('settings.timezone')}</label><input value={draft.timezone} onChange={(e) => set('timezone', e.target.value)} /></div>
          <div className="row">
            <div className="field">
              <label>{t('settings.dateStyle')}</label>
              <select value={draft.dateStyle} onChange={(e) => set('dateStyle', e.target.value as AppSettings['dateStyle'])}>
                {(['short', 'medium', 'long', 'full'] as const).map((s) => <option key={s} value={s}>{t(`settings.${s}`)}</option>)}
              </select>
            </div>
            <div className="field">
              <label>{t('settings.timeStyle')}</label>
              <select value={draft.timeStyle} onChange={(e) => set('timeStyle', e.target.value as AppSettings['timeStyle'])}>
                {(['short', 'medium', 'long', 'full'] as const).map((s) => <option key={s} value={s}>{t(`settings.${s}`)}</option>)}
              </select>
            </div>
          </div>
          <div className="field"><label>{t('settings.language')}</label><input value={draft.language} onChange={(e) => set('language', e.target.value)} /></div>

          <h3 style={{ marginTop: '1.4rem' }}>{t('settings.receipt')}</h3>
          <div className="field"><label>{t('settings.receiptHeader')}</label><input value={draft.receiptHeader} onChange={(e) => set('receiptHeader', e.target.value)} /></div>
          <div className="field"><label>{t('settings.receiptFooter')}</label><textarea rows={3} value={draft.receiptFooter} onChange={(e) => set('receiptFooter', e.target.value)} /></div>
        </div>

        <div className="card">
          <h3>{t('settings.tax')}</h3>
          <label className="checkbox" style={{ marginBottom: '0.9rem' }}>
            <input type="checkbox" checked={draft.taxInclusiveDefault} onChange={(e) => set('taxInclusiveDefault', e.target.checked)} />
            {t('settings.taxInclusiveDefault')}
          </label>

          <div className="toolbar" style={{ marginBottom: '0.6rem' }}>
            <strong>{t('settings.taxRates')}</strong><span className="spacer" />
            <button className="primary" onClick={() => setEditingRate('new')}><Plus size={18} /> {t('settings.newRate')}</button>
          </div>
          <table>
            <thead>
              <tr>
                <th>{t('settings.rateName')}</th>
                <th className="num">{t('settings.ratePercent')}</th>
                <th>{t('settings.inclusive')}</th>
                <th>{t('settings.region')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {taxRates.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}{r.isDefault && <span className="badge accent" style={{ marginLeft: 6 }}>{t('settings.default')}</span>}</td>
                  <td className="num">{r.rate}%</td>
                  <td>{r.inclusive ? t('settings.inclusive') : t('settings.exclusive')}</td>
                  <td className="muted">{r.region || '—'}</td>
                  <td className="num">
                    <button className="icon-btn" onClick={() => setEditingRate(r)} title={t('app.edit')}><Pencil size={16} /></button>
                    <button className="icon-btn" onClick={() => void removeRate(r.id)} title={t('app.delete')}><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3 style={{ marginTop: '1.4rem' }}>{t('settings.printer')}</h3>
          <div className="field">
            <label>{t('settings.printerType')}</label>
            <select value={draft.printerType} onChange={(e) => set('printerType', e.target.value as AppSettings['printerType'])}>
              <option value="none">{t('settings.printerNone')}</option>
              <option value="network">{t('settings.printerNetwork')}</option>
              <option value="file">{t('settings.printerFile')}</option>
            </select>
          </div>
          <div className="row">
            <div className="field"><label>{t('settings.printerTarget')}</label><input value={draft.printerTarget} onChange={(e) => set('printerTarget', e.target.value)} placeholder="192.168.1.50:9100" /></div>
            <div className="field" style={{ flex: '0 0 120px' }}><label>{t('settings.printerWidth')}</label><input type="number" value={draft.printerWidth} onChange={(e) => set('printerWidth', Number(e.target.value))} /></div>
          </div>
          <button onClick={() => void testPrint()} disabled={draft.printerType === 'none'}><Printer size={18} /> {t('settings.testPrint')}</button>
        </div>
      </div>

      <LicenseCard />
      <DataCard />
      <AuditCard />

      {editingRate && (
        <TaxRateModal
          rate={editingRate === 'new' ? null : editingRate}
          inclusiveDefault={draft.taxInclusiveDefault}
          onClose={() => setEditingRate(null)}
          onSaved={async () => {
            setEditingRate(null)
            toast('success', t('app.saved'))
            await reloadRates()
          }}
        />
      )}
    </div>
  )
}

function LicenseCard(): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const { info, refresh } = useLicense()
  const { toast } = useUI()
  const [busy, setBusy] = useState(false)

  const doRefresh = async (): Promise<void> => {
    setBusy(true)
    try {
      await refresh()
      toast('success', t('app.saved'))
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card" style={{ marginTop: '1.25rem' }}>
      <h3><KeyRound size={18} style={{ verticalAlign: '-3px' }} /> {t('license.status')}</h3>
      {!info?.enabled ? (
        <p className="muted" style={{ marginTop: 0 }}>{t('license.disabled')}</p>
      ) : (
        <>
          <table>
            <tbody>
              <tr><td>{t('license.state')}</td><td className="num"><span className={`badge ${info.allowed ? 'ok' : 'off'}`}>{info.state}</span></td></tr>
              {info.plan && <tr><td>{t('license.plan')}</td><td className="num">{info.plan}</td></tr>}
              {info.daysLeft != null && <tr><td>{t('reports.thisMonth')}</td><td className="num">{info.daysLeft}d</td></tr>}
              {info.lastValidatedAt && <tr><td>{t('license.lastChecked')}</td><td className="num muted">{format.dateTime(info.lastValidatedAt)}</td></tr>}
              <tr><td>{t('license.deviceId')}</td><td className="num muted" style={{ fontSize: '0.78rem', wordBreak: 'break-all' }}>{info.deviceId}</td></tr>
            </tbody>
          </table>
          <button style={{ marginTop: '0.8rem' }} onClick={() => void doRefresh()} disabled={busy}><RefreshCw size={18} /> {t('license.refresh')}</button>
        </>
      )}
    </div>
  )
}

function DataCard(): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const { toast, confirm } = useUI()
  const [backups, setBackups] = useState<{ file: string; at: number }[]>([])

  const reload = (): void => {
    void call(api.backup.list()).then(setBackups).catch(() => undefined)
  }
  useEffect(reload, [])

  const backupNow = async (): Promise<void> => {
    try {
      await call(api.backup.now())
      toast('success', t('data.backupDone'))
      reload()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }
  const restore = async (): Promise<void> => {
    if (!(await confirm({ title: t('data.confirmRestore'), message: t('data.restoreWarn'), danger: true, confirmLabel: t('data.restore') }))) return
    try {
      await call(api.backup.chooseAndRestore())
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }
  const exportSales = async (): Promise<void> => {
    const to = Date.now()
    const from = to - 365 * 24 * 60 * 60 * 1000
    try {
      const path = await call(api.data.exportSalesCsv({ from, to }))
      if (path) toast('success', `${t('data.exported')}: ${path}`)
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }
  const exportItems = async (): Promise<void> => {
    try {
      const path = await call(api.data.exportItemsCsv())
      if (path) toast('success', `${t('data.exported')}: ${path}`)
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="card" style={{ marginTop: '1.25rem' }}>
      <h3><DatabaseBackup size={18} style={{ verticalAlign: '-3px' }} /> {t('data.title')}</h3>
      <p className="muted" style={{ marginTop: 0 }}>{t('data.hint')}</p>
      <div className="toolbar">
        <button className="primary" onClick={() => void backupNow()}><Download size={18} /> {t('data.backupNow')}</button>
        <button onClick={() => void restore()}><Upload size={18} /> {t('data.restore')}</button>
        <span className="spacer" />
        <button onClick={() => void exportSales()}><FileSpreadsheet size={18} /> {t('data.exportSales')}</button>
        <button onClick={() => void exportItems()}><FileSpreadsheet size={18} /> {t('data.exportItems')}</button>
      </div>
      {backups.length > 0 && (
        <p className="muted" style={{ fontSize: '0.82rem' }}>
          {t('data.lastBackup')}: {format.dateTime(backups[0]!.at)} · {backups.length} {t('data.kept')}
        </p>
      )}
    </div>
  )
}

function AuditCard(): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const { toast } = useUI()
  const [entries, setEntries] = useState<AuditEntry[]>([])

  useEffect(() => {
    void call(api.audit.list(100))
      .then(setEntries)
      .catch((err) => toast('error', err instanceof Error ? err.message : String(err)))
  }, [toast])

  return (
    <div className="card" style={{ marginTop: '1.25rem' }}>
      <h3><ScrollText size={18} style={{ verticalAlign: '-3px' }} /> {t('settings.audit')}</h3>
      <p className="muted" style={{ marginTop: 0 }}>{t('settings.auditHint')}</p>
      <table>
        <thead><tr><th>{t('reports.time')}</th><th>{t('settings.auditUser')}</th><th>{t('settings.auditAction')}</th><th>{t('settings.auditDetail')}</th></tr></thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id}>
              <td className="muted">{format.dateTime(e.at)}</td>
              <td>{e.userName ?? '—'}</td>
              <td><span className="badge">{e.action}</span></td>
              <td className="muted">{e.detail ?? ''}</td>
            </tr>
          ))}
          {entries.length === 0 && <tr><td colSpan={4} className="empty-state">—</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

function TaxRateModal({
  rate,
  inclusiveDefault,
  onClose,
  onSaved
}: {
  rate: TaxRate | null
  inclusiveDefault: boolean
  onClose: () => void
  onSaved: () => Promise<void>
}): React.JSX.Element {
  const { t } = useTranslation()
  const { toast } = useUI()
  const [name, setName] = useState(rate?.name ?? '')
  const [percent, setPercent] = useState(String(rate?.rate ?? 0))
  const [inclusive, setInclusive] = useState(rate?.inclusive ?? inclusiveDefault)
  const [region, setRegion] = useState(rate?.region ?? '')
  const [isDefault, setIsDefault] = useState(rate?.isDefault ?? false)

  const save = async (): Promise<void> => {
    const r = Number(percent)
    if (!name.trim()) return toast('error', 'Name is required')
    if (!Number.isFinite(r) || r < 0) return toast('error', 'Rate must be a non-negative number')
    const payload: TaxRateInput = { name: name.trim(), rate: r, inclusive, region: region.trim(), isDefault }
    try {
      if (rate) await call(api.taxRates.update(rate.id, payload))
      else await call(api.taxRates.create(payload))
      await onSaved()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <Modal title={rate ? t('app.edit') : t('settings.newRate')} onClose={onClose} onSubmit={() => void save()}>
      <div className="field"><label>{t('settings.rateName')}</label><input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></div>
      <div className="row">
        <div className="field"><label>{t('settings.ratePercent')}</label><input type="number" step="any" value={percent} onChange={(e) => setPercent(e.target.value)} /></div>
        <div className="field"><label>{t('settings.region')}</label><input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="UK" /></div>
      </div>
      <label className="checkbox" style={{ marginBottom: '0.7rem' }}><input type="checkbox" checked={inclusive} onChange={(e) => setInclusive(e.target.checked)} />{t('settings.inclusive')}</label>
      <label className="checkbox"><input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />{t('settings.default')}</label>
    </Modal>
  )
}
