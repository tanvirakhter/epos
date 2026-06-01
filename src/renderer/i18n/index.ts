import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en.json'

/**
 * i18next setup. English is the default and only bundled language; additional
 * languages can be added as JSON resource files and registered here. The active
 * language is driven by the `language` app setting (applied in SettingsContext).
 */
export const resources = {
  en: { translation: en }
} as const

void i18n.use(initReactI18next).init({
  resources,
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false
})

export default i18n
