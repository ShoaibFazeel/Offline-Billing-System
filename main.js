const { app, BrowserWindow, ipcMain, nativeTheme, shell } = require("electron")
const path = require("path")
const fs = require("fs")
const { ACCESS_RULES } = require("./services/accessRules.cjs")
const { createAccounts } = require("./services/Accounts.cjs")
const { createActivityLog } = require("./services/ActivityLog.cjs")
const { createBillStore } = require("./services/BillStore.cjs")
const { openDatabase } = require("./services/Database.cjs")
const { createMainWindow, isAppPage, showStartupError } = require("./services/MainWindow.cjs")
const { createOpenedPdfs } = require("./services/OpenedPdfs.cjs")
const { KINDS, importAllData, importRecords } = require("./services/RecordImporter.cjs")
const { createRecordStore } = require("./services/RecordStore.cjs")
const { createSafetyBackups } = require("./services/SafetyBackups.cjs")
const { createSettingsStore } = require("./services/SettingsStore.cjs")
const { createUpdater } = require("./services/Updater.cjs")

const DATA_FOLDER = app.getPath("userData")
const DATABASE_FILE = path.join(DATA_FOLDER, "billing_system.sqlite")

// ─────────────────────────────────────────────────────────────────
// Start and stop
// ─────────────────────────────────────────────────────────────────
let db = null
let accounts = null
let activity = null
let records = null
let billStore = null
let settings = null
let mainWindow = null

const safetyBackups = createSafetyBackups({ folder: path.join(DATA_FOLDER, "backups"), readAllData })
const openedPdfs = createOpenedPdfs({
  folder: path.join(DATA_FOLDER, "opened-pdfs"),
  openPath: (file) => shell.openPath(file),
})
const updater = createUpdater((type, payload) => {
  if (isWindowOpen()) mainWindow.webContents.send("update-status", { type, payload })
})

/** Turns the screens, the title bar and the message boxes light or dark. index.css follows it. */
function showTheme() {
  nativeTheme.themeSource = accounts.getLastTheme()
}

function openStores() {
  db = openDatabase(DATABASE_FILE)
  accounts = createAccounts(db)
  activity = createActivityLog(db, getActivityName)
  settings = createSettingsStore(db)
  records = createRecordStore(db, {
    recordActivity: activity.record,
    canSetPurchasePrice: () => accounts.can("profit", "write"),
  })
  billStore = createBillStore(db, {
    recordActivity: activity.record,
    canReduceBills: () => accounts.can("cancelInvoices", "write"),
  })
}

/** The name in the activity log. An admin sees the log, but not the Tech Admin's username. */
function getActivityName() {
  const session = accounts.getSession()
  return session?.isTechAdmin ? "Tech Admin" : session?.username || "Nobody"
}

const isWindowOpen = () => Boolean(mainWindow && !mainWindow.isDestroyed())

function startApp() {
  openStores()
  openedPdfs.deleteAll()
  showTheme()
  mainWindow = createMainWindow()
  updater.start()
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createMainWindow()
  })
}

// Two copies on the same data would overwrite each other's stock
if (app.requestSingleInstanceLock()) {
  app.on("second-instance", () => {
    if (!isWindowOpen()) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })
  app.whenReady().then(startApp).catch((error) => showStartupError(error, DATABASE_FILE))
} else {
  app.quit()
}

// Messages from scripts/dev.js when code changes during development
if (process.env.NODE_ENV === "development" && process.send) {
  process.on("message", (message) => {
    if (message === "quit") app.quit()
    if (message === "reload" && isWindowOpen()) mainWindow.webContents.reloadIgnoringCache()
  })
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit()
})

// Not on before-quit: the user can still choose to stay then
app.on("will-quit", () => {
  if (!db) return // a second copy that was refused
  if (db.open) db.close()
  openedPdfs.deleteAll()
})

// ─────────────────────────────────────────────────────────────────
// Rules for every action
// ─────────────────────────────────────────────────────────────────
/** Offer an action to the screens. Its access rule is checked on every call. */
function handle(channel, action) {
  const rule = ACCESS_RULES[channel]
  if (!rule) throw new Error(`Missing access rule for "${channel}"`)
  ipcMain.handle(channel, async (event, ...args) => {
    if (!isAppPage(event.senderFrame?.url)) throw new Error("Only the app itself can do this")
    accounts.authorize(rule)
    return action(...args)
  })
}

/** Purchase prices are only for roles that may see profit */
function forCurrentUser(result) {
  if (!result || accounts.can("profit", "read")) return result
  if (Array.isArray(result)) return result.map(forCurrentUser)
  if (Array.isArray(result.data)) return { ...result, data: result.data.map(forCurrentUser) }
  const { purchasePrice, ...visible } = result
  if (Array.isArray(visible.items)) visible.items = visible.items.map(forCurrentUser)
  return visible
}

/** All or nothing, and only after a backup of what is there now */
function replaceData(reason, change) {
  return safetyBackups.saveBefore(reason, db.transaction(() => {
    billStore.keepBillNumber()
    return change()
  }))
}

// ─────────────────────────────────────────────────────────────────
// Logins, roles and users
// ─────────────────────────────────────────────────────────────────
handle("get-session", () => accounts.getSession())
handle("login", (credentials) => {
  try {
    const session = accounts.login(credentials)
    activity.record("Logged in")
    showTheme()
    return session
  } catch (error) {
    if (error.message === "Wrong username or password") activity.record("Failed login")
    throw error
  }
})
handle("logout", () => accounts.logout())
handle("lock-session", () => accounts.lock())
handle("unlock-session", (password) => accounts.unlock(password))
handle("update-own-account", (changes) => accounts.updateOwnAccount(changes))
handle("set-own-theme", (theme) => {
  const session = accounts.setOwnTheme(theme)
  showTheme()
  return session
})

handle("get-roles", () => accounts.getRoles())
handle("save-role", (role) => {
  const roleId = accounts.saveRole(role)
  activity.record(`${role._id ? "Changed" : "Added"} role ${accounts.getRoleLabel(roleId)}`)
  return roleId
})
handle("delete-role", (roleId) => {
  const name = accounts.getRoleLabel(roleId)
  accounts.deleteRole(roleId)
  activity.record(`Deleted role ${name}`)
})

handle("add-user", (user) => {
  const userId = accounts.addUser(user)
  activity.record(`Added user ${accounts.getUserLabel(userId)} with role ${accounts.getRoleLabel(user.roleId)}`)
  return userId
})
handle("update-user", (changes) => {
  accounts.updateUser(changes)
  const details = [
    changes.roleId !== undefined && `role ${accounts.getRoleLabel(changes.roleId)}`,
    changes.isActive !== undefined && (changes.isActive ? "turned on" : "turned off"),
  ].filter(Boolean)
  activity.record(`Changed user ${accounts.getUserLabel(changes._id)}: ${details.join(", ")}`)
})
handle("reset-user-password", (reset) => {
  accounts.resetUserPassword(reset)
  activity.record(`Reset the password of ${accounts.getUserLabel(reset._id)}`)
})
handle("delete-user", (userId) => {
  const name = accounts.getUserLabel(userId)
  accounts.deleteUser(userId)
  activity.record(`Deleted user ${name}`)
})

handle("get-activity", (options) => activity.list(options))
handle("get-bill-activity", (billId) => activity.listForBill(billId))

// ─────────────────────────────────────────────────────────────────
// Products, clients, field officers and salesmen
// ─────────────────────────────────────────────────────────────────
handle("get-products", (options) => forCurrentUser(records.products.list(options)))
handle("get-low-stock-products", (options) => forCurrentUser(records.products.listLowStock(options)))
handle("add-product", (product) => forCurrentUser(records.products.add(product)))
handle("update-product", (product) => records.products.update(product))
handle("delete-product", (id) => records.products.remove(id))

handle("get-clients", (options) => records.clients.list(options))
handle("get-client", (id) => records.clients.get(id))
handle("add-client", (client) => records.clients.add(client))
handle("update-client", (client) => records.clients.update(client))
handle("delete-client", (id) => records.clients.remove(id))

handle("get-field-officers", (options) => records.fieldOfficers.list(options))
handle("get-field-officer", (id) => records.fieldOfficers.get(id))
handle("add-field-officer", (officer) => records.fieldOfficers.add(officer))
handle("update-field-officer", (officer) => records.fieldOfficers.update(officer))
handle("delete-field-officer", (id) => records.fieldOfficers.remove(id))

handle("get-salesmen", (options) => records.salesmen.list(options))
handle("get-salesman", (id) => records.salesmen.get(id))
handle("add-salesman", (salesman) => records.salesmen.add(salesman))
handle("update-salesman", (salesman) => records.salesmen.update(salesman))
handle("delete-salesman", (id) => records.salesmen.remove(id))

// ─────────────────────────────────────────────────────────────────
// Bills
// ─────────────────────────────────────────────────────────────────
handle("get-bills", (options) => forCurrentUser(billStore.getBills(options)))
handle("get-bill", (id) => forCurrentUser(billStore.getBill(id)))
handle("get-latest-bill", () => forCurrentUser(billStore.getLatestBill()))
handle("add-bill", (bill) => forCurrentUser(billStore.addBills([bill])[0]))
handle("add-bills", (bills) => forCurrentUser(billStore.addBills(bills)))
handle("update-bill", (bill) => billStore.updateBill(bill))
handle("cancel-bill", (id) => billStore.cancelBill(id))
handle("get-client-product", (query) => billStore.getClientProduct(query))
handle("get-dashboard-stats", () => {
  const stats = billStore.getDashboardStats()
  return { ...stats, recentBills: forCurrentUser(stats.recentBills) }
})
handle("get-sales-summary", (today) => billStore.getSalesSummary(today))
handle("open-pdf", (pdfData) => openedPdfs.open(pdfData))

// ─────────────────────────────────────────────────────────────────
// Settings and updates
// ─────────────────────────────────────────────────────────────────
handle("get-company-name", () => settings.getCompanyInfo().companyName || "")
handle("get-company-info", () => settings.getCompanyInfo())
handle("update-company-info", (companyInfo) => settings.saveCompanyInfo(companyInfo))
handle("get-print-designs", () => settings.getPrintDesigns())
handle("save-print-designs", (designs) => settings.savePrintDesigns(designs))
handle("get-app-config", () => settings.getAppConfig())
handle("update-app-config", (appConfig) => settings.saveAppConfig(appConfig))
handle("check-for-updates", () => updater.check())
handle("install-update", () => updater.install())

// ─────────────────────────────────────────────────────────────────
// Backup, import and delete
// ─────────────────────────────────────────────────────────────────
/** What a backup holds. Users, roles and the activity log are never part of it. */
const EXPORTS = {
  // hasPurchasePrice tells a real purchase price from the copies in backups of older versions
  products: () => records.products.list().map((product) => ({ ...product, hasPurchasePrice: product.purchasePrice > 0 })),
  clients: () => records.clients.list(),
  bills: () => billStore.getBills(),
  fieldOfficers: () => records.fieldOfficers.list(),
  salesmen: () => records.salesmen.list(),
  companyInfo: () => settings.getCompanyInfo(),
  appConfig: () => settings.getAppConfig(),
}

function readAllData() {
  return Object.fromEntries(Object.entries(EXPORTS).map(([key, read]) => [key, read()]))
}

handle("export-data", (type) => {
  if (type !== "all" && !Object.hasOwn(EXPORTS, type)) throw new Error("Unknown export type")
  const data = type === "all" ? readAllData() : EXPORTS[type]()
  activity.record(`Exported ${type === "all" ? "all data" : KINDS[type]?.label || type}`)
  return data
})

handle("open-backup-folder", async () => {
  fs.mkdirSync(safetyBackups.folder, { recursive: true })
  const problem = await shell.openPath(safetyBackups.folder)
  if (problem) throw new Error(problem)
})

const IMPORT_CHANNELS = {
  "import-products": "products",
  "import-clients": "clients",
  "import-field-officers": "fieldOfficers",
  "import-salesmen": "salesmen",
  "import-bills": "bills",
}
for (const [channel, kind] of Object.entries(IMPORT_CHANNELS)) {
  handle(channel, (imported) => replaceData("import", () => {
    const count = importRecords(db, kind, imported)
    if (kind === "bills") activity.detachBills()
    activity.record(`Imported ${count} ${KINDS[kind].label}, replacing the old ones`)
    return count
  }))
}

handle("import-all-data", (data) => replaceData("import", () => {
  importAllData(db, data)
  activity.detachBills()
  activity.record("Imported a full backup, replacing all data")
}))

const CLEAR_CHANNELS = {
  "clear-products": "products",
  "clear-clients": "clients",
  "clear-field-officers": "fieldOfficers",
  "clear-salesmen": "salesmen",
  "clear-bills": "bills",
}
const deleteRows = (table) => db.prepare(`DELETE FROM ${table}`).run()

for (const [channel, kind] of Object.entries(CLEAR_CHANNELS)) {
  handle(channel, () => replaceData("clear", () => {
    deleteRows(KINDS[kind].table)
    if (kind === "bills") activity.detachBills()
    activity.record(`Deleted all ${KINDS[kind].label}`)
  }))
}

/** A fresh start: this is the only way to begin again at invoice number 1 */
handle("clear-all-data", () => replaceData("clear", () => {
  for (const { table } of Object.values(KINDS)) deleteRows(table)
  deleteRows("client_products")
  billStore.restartBillNumbers()
  activity.detachBills()
  activity.record("Deleted all data")
}))
