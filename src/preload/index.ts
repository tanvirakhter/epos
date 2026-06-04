import { contextBridge, ipcRenderer } from 'electron'
import { CH } from '@shared/ipc-channels'
import type { EposApi } from '@shared/types'

/**
 * The preload script is the *only* bridge between the renderer and the main
 * process. It exposes a narrow, typed surface (`window.api`) backed by
 * ipcRenderer.invoke — the renderer has no direct Node or ipcRenderer access.
 */
const api: EposApi = {
  settings: {
    get: () => ipcRenderer.invoke(CH.settingsGet),
    update: (patch) => ipcRenderer.invoke(CH.settingsUpdate, patch)
  },
  taxRates: {
    list: () => ipcRenderer.invoke(CH.taxRatesList),
    create: (input) => ipcRenderer.invoke(CH.taxRatesCreate, input),
    update: (id, input) => ipcRenderer.invoke(CH.taxRatesUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(CH.taxRatesRemove, id)
  },
  categories: {
    list: () => ipcRenderer.invoke(CH.categoriesList),
    create: (input) => ipcRenderer.invoke(CH.categoriesCreate, input),
    update: (id, input) => ipcRenderer.invoke(CH.categoriesUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(CH.categoriesRemove, id)
  },
  items: {
    list: () => ipcRenderer.invoke(CH.itemsList),
    findByBarcode: (barcode) => ipcRenderer.invoke(CH.itemsFindByBarcode, barcode),
    create: (input) => ipcRenderer.invoke(CH.itemsCreate, input),
    update: (id, input) => ipcRenderer.invoke(CH.itemsUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(CH.itemsRemove, id),
    saveImage: (dataBase64, mime) => ipcRenderer.invoke(CH.itemsSaveImage, dataBase64, mime)
  },
  customers: {
    list: () => ipcRenderer.invoke(CH.customersList),
    create: (input) => ipcRenderer.invoke(CH.customersCreate, input),
    update: (id, input) => ipcRenderer.invoke(CH.customersUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(CH.customersRemove, id)
  },
  users: {
    list: () => ipcRenderer.invoke(CH.usersList),
    create: (input) => ipcRenderer.invoke(CH.usersCreate, input),
    update: (id, input) => ipcRenderer.invoke(CH.usersUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(CH.usersRemove, id)
  },
  auth: {
    login: (pin) => ipcRenderer.invoke(CH.authLogin, pin),
    logout: () => ipcRenderer.invoke(CH.authLogout)
  },
  sales: {
    quote: (lines, cartDiscount) => ipcRenderer.invoke(CH.salesQuote, lines, cartDiscount),
    create: (input) => ipcRenderer.invoke(CH.salesCreate, input),
    get: (id) => ipcRenderer.invoke(CH.salesGet, id),
    history: (range) => ipcRenderer.invoke(CH.salesHistory, range),
    refund: (input) => ipcRenderer.invoke(CH.salesRefund, input),
    refunded: (saleId) => ipcRenderer.invoke(CH.salesRefunded, saleId)
  },
  stock: {
    adjust: (input) => ipcRenderer.invoke(CH.stockAdjust, input),
    movements: (itemId) => ipcRenderer.invoke(CH.stockMovements, itemId),
    lowStock: () => ipcRenderer.invoke(CH.stockLow)
  },
  cash: {
    current: () => ipcRenderer.invoke(CH.cashCurrent),
    open: (input) => ipcRenderer.invoke(CH.cashOpen, input),
    movement: (input) => ipcRenderer.invoke(CH.cashMovement, input),
    close: (input) => ipcRenderer.invoke(CH.cashClose, input),
    history: (range) => ipcRenderer.invoke(CH.cashHistory, range)
  },
  parked: {
    list: () => ipcRenderer.invoke(CH.parkedList),
    park: (label, payload, userId) => ipcRenderer.invoke(CH.parkedPark, label, payload, userId),
    remove: (id) => ipcRenderer.invoke(CH.parkedRemove, id)
  },
  reports: {
    zReport: (range) => ipcRenderer.invoke(CH.reportsZ, range),
    dashboard: (range) => ipcRenderer.invoke(CH.reportsDashboard, range)
  },
  audit: {
    list: (limit) => ipcRenderer.invoke(CH.auditList, limit)
  },
  backup: {
    list: () => ipcRenderer.invoke(CH.backupList),
    now: () => ipcRenderer.invoke(CH.backupNow),
    chooseAndRestore: () => ipcRenderer.invoke(CH.backupRestore)
  },
  data: {
    exportSalesCsv: (range) => ipcRenderer.invoke(CH.dataExportSales, range),
    exportItemsCsv: () => ipcRenderer.invoke(CH.dataExportItems)
  },
  system: {
    logError: (message) => ipcRenderer.invoke(CH.systemLogError, message)
  },
  license: {
    status: () => ipcRenderer.invoke(CH.licenseStatus),
    activate: (key) => ipcRenderer.invoke(CH.licenseActivate, key),
    refresh: () => ipcRenderer.invoke(CH.licenseRefresh)
  },
  printer: {
    printReceipt: (saleId) => ipcRenderer.invoke(CH.printerReceipt, saleId),
    test: () => ipcRenderer.invoke(CH.printerTest)
  }
}

contextBridge.exposeInMainWorld('api', api)
