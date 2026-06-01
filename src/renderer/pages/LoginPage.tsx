import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ShoppingCart, Delete } from 'lucide-react'
import { useAuth } from '../store/AuthContext'
import { useSettings } from '../store/SettingsContext'

export function LoginPage(): React.JSX.Element {
  const { t } = useTranslation()
  const { login } = useAuth()
  const { settings } = useSettings()
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (value: string): Promise<void> => {
    setBusy(true)
    setError(false)
    try {
      await login(value)
    } catch {
      setError(true)
      setPin('')
      setTimeout(() => setError(false), 500)
    } finally {
      setBusy(false)
    }
  }

  const press = (digit: string): void => {
    if (busy || pin.length >= 8) return
    const next = pin + digit
    setPin(next)
    if (next.length >= 4 && next.length === 4) {
      // Auto-submit at 4 digits for the common case; longer PINs use the button.
    }
  }

  return (
    <div className="login-wrap">
      <div className={`login-card${error ? ' shake' : ''}`}>
        <span className="brand-mark"><ShoppingCart size={28} /></span>
        <h2>{settings?.businessName || t('app.name')}</h2>
        <p className="sub">{t('login.subtitle')}</p>

        <div className="pin-display">
          {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
            <span key={i} className={`pin-dot${i < pin.length ? ' filled' : ''}`} />
          ))}
        </div>

        <div className="pin-pad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button key={d} onClick={() => press(d)} disabled={busy}>{d}</button>
          ))}
          <button className="ghost" onClick={() => setPin('')} disabled={busy || pin.length === 0}>{t('login.clear')}</button>
          <button onClick={() => press('0')} disabled={busy}>0</button>
          <button className="ghost" onClick={() => setPin(pin.slice(0, -1))} disabled={busy || pin.length === 0}>
            <Delete size={22} />
          </button>
        </div>

        <button
          className="primary lg block"
          style={{ marginTop: '1.2rem' }}
          onClick={() => void submit(pin)}
          disabled={busy || pin.length < 4}
        >
          {t('login.signIn')}
        </button>
      </div>
    </div>
  )
}
