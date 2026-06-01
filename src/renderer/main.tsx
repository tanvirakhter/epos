import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
import './styles.css'
import App from './App'
import { SettingsProvider } from './store/SettingsContext'
import { AuthProvider } from './store/AuthContext'
import { UIProvider } from './store/UIContext'

const root = document.getElementById('root')
if (!root) throw new Error('Root element not found')

createRoot(root).render(
  <StrictMode>
    <UIProvider>
      <SettingsProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </SettingsProvider>
    </UIProvider>
  </StrictMode>
)
