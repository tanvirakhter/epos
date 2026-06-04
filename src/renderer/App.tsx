import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  BarChart3,
  Wallet,
  Settings as SettingsIcon,
  ShieldCheck,
  Sun,
  Moon,
  LogOut,
  type LucideIcon
} from 'lucide-react'
import { useAuth } from './store/AuthContext'
import { useSettings } from './store/SettingsContext'
import { useLicense } from './store/LicenseContext'
import { LoginPage } from './pages/LoginPage'
import { LicenseGate } from './pages/LicenseGate'
import { DashboardPage } from './pages/DashboardPage'
import { RegisterPage } from './pages/RegisterPage'
import { InventoryPage } from './pages/InventoryPage'
import { CustomersPage } from './pages/CustomersPage'
import { ReportsPage } from './pages/ReportsPage'
import { CashPage } from './pages/CashPage'
import { UsersPage } from './pages/UsersPage'
import { SettingsPage } from './pages/SettingsPage'
import type { AppSettings } from '@shared/types'

type Page = 'dashboard' | 'register' | 'inventory' | 'customers' | 'reports' | 'cash' | 'users' | 'settings'

const ADMIN_ONLY: Page[] = ['users', 'settings']
const ICONS: Record<Page, LucideIcon> = {
  dashboard: LayoutDashboard,
  register: ShoppingCart,
  inventory: Package,
  customers: Users,
  reports: BarChart3,
  cash: Wallet,
  users: ShieldCheck,
  settings: SettingsIcon
}

function Clock({ settings }: { settings: AppSettings }): React.JSX.Element {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const time = new Intl.DateTimeFormat(settings.locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: settings.timezone
  }).format(now)
  const date = new Intl.DateTimeFormat(settings.locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: settings.timezone
  }).format(now)
  return (
    <div className="clock">
      <div className="time">{time}</div>
      <div className="date">{date}</div>
    </div>
  )
}

export default function App(): React.JSX.Element {
  const { t } = useTranslation()
  const { settings, toggleTheme } = useSettings()
  const { user, logout } = useAuth()
  const { info: license, loading: licenseLoading } = useLicense()
  const [page, setPage] = useState<Page>('dashboard')

  // Auto-logout after a configurable period of inactivity (security).
  useEffect(() => {
    const minutes = settings?.autoLogoutMinutes ?? 0
    if (!user || minutes <= 0) return
    let timer: ReturnType<typeof setTimeout>
    const reset = (): void => {
      clearTimeout(timer)
      timer = setTimeout(() => logout(), minutes * 60_000)
    }
    const events = ['mousedown', 'keydown', 'mousemove', 'touchstart', 'wheel'] as const
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    reset()
    return () => {
      clearTimeout(timer)
      events.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [user, settings?.autoLogoutMinutes, logout])

  if (!settings || licenseLoading) {
    return <div className="login-wrap"><div className="muted">{t('app.loading')}</div></div>
  }
  // Licence gate sits in front of everything (independent of user login).
  if (license && license.enabled && !license.allowed) return <LicenseGate />
  if (!user) return <LoginPage />

  const pages: Page[] = ['dashboard', 'register', 'inventory', 'customers', 'reports', 'cash', 'users', 'settings']
  const visible = pages.filter((p) => user.role === 'admin' || !ADMIN_ONLY.includes(p))
  const current = visible.includes(page) ? page : 'dashboard'

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark"><ShoppingCart size={20} /></span>
          <span>{settings.businessName || t('app.name')}</span>
        </div>
        <nav>
          {visible.map((p) => {
            const Icon = ICONS[p]
            return (
              <button key={p} className={`nav-item${current === p ? ' active' : ''}`} onClick={() => setPage(p)}>
                <Icon size={20} />
                {t(`nav.${p}`)}
              </button>
            )
          })}
        </nav>
        <div className="user-box">
          <span className="avatar">{user.name.charAt(0).toUpperCase()}</span>
          <div className="meta">
            <div className="name">{user.name}</div>
            <div className="role">{t(`users.${user.role}`)}</div>
          </div>
          <button className="icon-btn" onClick={logout} title={t('app.logout')}><LogOut size={20} /></button>
        </div>
      </aside>

      <div className="content">
        <header className="topbar">
          <h1>{t(`nav.${current}`)}</h1>
          <span className="spacer" />
          {license?.state === 'trial' && license.daysLeft != null && (
            <span className="badge accent">{t('license.trialBadge', { days: license.daysLeft })}</span>
          )}
          <Clock settings={settings} />
          <button
            className="icon-btn"
            onClick={() => void toggleTheme()}
            title={settings.theme === 'dark' ? t('app.lightMode') : t('app.darkMode')}
          >
            {settings.theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </header>

        <main className="page page-enter" key={current}>
          {current === 'dashboard' && <DashboardPage onNavigateRegister={() => setPage('register')} />}
          {current === 'register' && <RegisterPage />}
          {current === 'inventory' && <InventoryPage />}
          {current === 'customers' && <CustomersPage />}
          {current === 'reports' && <ReportsPage />}
          {current === 'cash' && <CashPage />}
          {current === 'users' && <UsersPage />}
          {current === 'settings' && <SettingsPage />}
        </main>
      </div>
    </div>
  )
}
