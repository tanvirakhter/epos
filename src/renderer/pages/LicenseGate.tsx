import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyRound, RefreshCw, ShieldAlert } from 'lucide-react'
import { useLicense } from '../store/LicenseContext'
import { useUI } from '../store/UIContext'

/** Full-screen gate shown when the licence is not valid (expired, deactivated, or needs re-activation). */
export function LicenseGate(): React.JSX.Element {
  const { t } = useTranslation()
  const { info, activate, refresh } = useLicense()
  const { toast } = useUI()
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)

  const doActivate = async (): Promise<void> => {
    if (!key.trim()) return
    setBusy(true)
    try {
      await activate(key.trim())
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const doRefresh = async (): Promise<void> => {
    setBusy(true)
    try {
      await refresh()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <span className="brand-mark" style={{ background: 'linear-gradient(140deg,var(--warning),#b45309)' }}><ShieldAlert size={28} /></span>
        <h2>{t('license.title')}</h2>
        <p className="sub">{info?.message ?? t('license.checking')}</p>

        <div className="field" style={{ textAlign: 'left' }}>
          <label>{t('license.key')}</label>
          <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="XXXX-XXXX-XXXX" autoFocus />
        </div>
        <button className="primary lg block" onClick={() => void doActivate()} disabled={busy || !key.trim()}>
          <KeyRound size={18} /> {t('license.activate')}
        </button>
        <button className="block" style={{ marginTop: '0.6rem' }} onClick={() => void doRefresh()} disabled={busy}>
          <RefreshCw size={18} /> {t('license.retry')}
        </button>

        {info?.deviceId && (
          <p className="muted" style={{ fontSize: '0.74rem', marginTop: '1rem', wordBreak: 'break-all' }}>
            {t('license.deviceId')}: {info.deviceId}
          </p>
        )}
      </div>
    </div>
  )
}
