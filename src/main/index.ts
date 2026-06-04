import { app, BrowserWindow, shell, protocol, net } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createAppContext, type AppContext } from './context'
import { registerIpcHandlers } from './ipc/handlers'
import { closeDatabase } from './db/connection'
import { getOrCreateDbKey } from './security/keystore'
import { initAutoUpdate } from './updater'
import { loadLicenseConfig } from './licensing/config'
import { createLicenseService } from './licensing/service'
import log from 'electron-log/main'

// Central logging to a rotating file under userData/logs + console.
log.initialize()
log.errorHandler.startCatching({ showDialog: false })
process.on('unhandledRejection', (reason) => log.error('[unhandledRejection]', reason))

// The epos-img:// scheme must be registered as privileged before the app is
// ready so the renderer can load product images under the strict CSP.
protocol.registerSchemesAsPrivileged([
  { scheme: 'epos-img', privileges: { standard: true, secure: true, supportFetchAPI: true } }
])

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    title: 'Epos',
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // Security: keep the renderer sandboxed from Node, talk only over the
      // typed contextBridge in the preload script.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow.show())

  // Open external links in the OS browser, never in-app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  // Database and uploaded images live under the per-user app data directory.
  const userData = app.getPath('userData')
  const dbPath = join(userData, 'epos.sqlite')
  const imagesDir = join(userData, 'item-images')
  let ctx: AppContext
  try {
    const key = getOrCreateDbKey(userData)
    if (!key.osProtected) {
      console.warn('[security] OS keychain unavailable — DB key stored with file permissions only')
    }
    const license = createLicenseService(loadLicenseConfig(process.resourcesPath), userData)
    ctx = createAppContext(dbPath, imagesDir, key.keyHex, license)
    registerIpcHandlers(ctx)

    // Break-glass: reactivate all admins when locked out.
    //   EPOS_RECOVER_ADMIN=1 npm run dev
    if (process.env.EPOS_RECOVER_ADMIN === '1') {
      const n = ctx.repos.users.reactivateAdmins()
      log.warn(`[recovery] reactivated ${n} administrator account(s)`)
    }
    void license.refresh().catch(() => undefined) // best-effort online check at startup
    try {
      ctx.backup.autoDaily()
    } catch (e) {
      log.warn('[backup] auto-daily failed', e)
    }
  } catch (err) {
    console.error('[startup] failed to initialise application context:', err)
    app.quit()
    return
  }

  // Serve product images. epos-img://<filename> -> file in the images dir.
  // resolvePath rejects any path-traversal attempt and returns null.
  protocol.handle('epos-img', (request) => {
    // URL form: epos-img://img/<filename>
    const filename = decodeURIComponent(new URL(request.url).pathname.replace(/^\//, ''))
    const full = ctx.images.resolvePath(filename)
    if (!full) return new Response('Not found', { status: 404 })
    return net.fetch(pathToFileURL(full).toString())
  })

  createWindow()
  initAutoUpdate()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('will-quit', () => {
  closeDatabase()
})
