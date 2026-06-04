/** Canonical IPC channel names, shared by the preload bridge and main handlers. */
export const CH = {
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',

  taxRatesList: 'taxRates:list',
  taxRatesCreate: 'taxRates:create',
  taxRatesUpdate: 'taxRates:update',
  taxRatesRemove: 'taxRates:remove',

  categoriesList: 'categories:list',
  categoriesCreate: 'categories:create',
  categoriesUpdate: 'categories:update',
  categoriesRemove: 'categories:remove',

  itemsList: 'items:list',
  itemsFindByBarcode: 'items:findByBarcode',
  itemsCreate: 'items:create',
  itemsUpdate: 'items:update',
  itemsRemove: 'items:remove',
  itemsSaveImage: 'items:saveImage',

  customersList: 'customers:list',
  customersCreate: 'customers:create',
  customersUpdate: 'customers:update',
  customersRemove: 'customers:remove',

  usersList: 'users:list',
  usersCreate: 'users:create',
  usersUpdate: 'users:update',
  usersRemove: 'users:remove',

  authLogin: 'auth:login',
  authLogout: 'auth:logout',

  salesQuote: 'sales:quote',
  salesCreate: 'sales:create',
  salesGet: 'sales:get',
  salesHistory: 'sales:history',
  salesRefund: 'sales:refund',
  salesRefunded: 'sales:refunded',

  stockAdjust: 'stock:adjust',
  stockMovements: 'stock:movements',
  stockLow: 'stock:lowStock',

  cashCurrent: 'cash:current',
  cashOpen: 'cash:open',
  cashMovement: 'cash:movement',
  cashClose: 'cash:close',
  cashHistory: 'cash:history',

  parkedList: 'parked:list',
  parkedPark: 'parked:park',
  parkedRemove: 'parked:remove',

  reportsZ: 'reports:zReport',
  reportsDashboard: 'reports:dashboard',

  auditList: 'audit:list',

  backupList: 'backup:list',
  backupNow: 'backup:now',
  backupRestore: 'backup:chooseAndRestore',

  dataExportSales: 'data:exportSalesCsv',
  dataExportItems: 'data:exportItemsCsv',

  systemLogError: 'system:logError',

  licenseStatus: 'license:status',
  licenseActivate: 'license:activate',
  licenseRefresh: 'license:refresh',

  printerReceipt: 'printer:printReceipt',
  printerTest: 'printer:test'
} as const

export type ChannelName = (typeof CH)[keyof typeof CH]
