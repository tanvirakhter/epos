import { app } from 'electron'
import log from 'electron-log/main'

/**
 * Auto-update wiring. Active only in packaged builds that have an update feed
 * configured (electron-builder `publish` settings baked into app-update.yml).
 * In dev or unconfigured builds it is a safe no-op, so nothing breaks before a
 * release channel exists. Errors are logged, never surfaced as crashes.
 */
export function initAutoUpdate(): void {
  if (!app.isPackaged) return
  void (async () => {
    try {
      const { autoUpdater } = await import('electron-updater')
      autoUpdater.logger = log
      autoUpdater.autoDownload = true
      autoUpdater.on('error', (err) => log.warn('[updater]', err))
      autoUpdater.on('update-downloaded', (info) => log.info('[updater] downloaded', info.version))
      await autoUpdater.checkForUpdatesAndNotify()
    } catch (err) {
      log.warn('[updater] not configured / unavailable', err)
    }
  })()
}
