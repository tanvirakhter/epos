import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import './i18n'
import './styles.css'
import App from './App'
import { SettingsProvider } from './store/SettingsContext'
import { AuthProvider } from './store/AuthContext'
import { UIProvider } from './store/UIContext'
import { LicenseProvider } from './store/LicenseContext'
import { ErrorBoundary } from './components/ErrorBoundary'

// Forward uncaught renderer errors to the central main-process log.
window.addEventListener('error', (e) => void window.api.system.logError(`${e.message} @ ${e.filename}:${e.lineno}`))
window.addEventListener('unhandledrejection', (e) => void window.api.system.logError(`unhandledrejection: ${String(e.reason)}`))

const root = document.getElementById('root')
if (!root) throw new Error('Root element not found')

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <UIProvider>
        <SettingsProvider>
          <LicenseProvider>
            <AuthProvider>
              <App />
            </AuthProvider>
          </LicenseProvider>
        </SettingsProvider>
      </UIProvider>
    </ErrorBoundary>
  </StrictMode>
)
