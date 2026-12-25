const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require("electron")
const path = require("path")
const fs = require("fs")
const { fileURLToPath } = require("url")
const Database = require("better-sqlite3")
const { KINDS, importAllData, importRecords } = require("./services/RecordImporter.cjs")
const { openApplicationDatabase } = require("./services/DatabaseBootstrap.cjs")
const { createBillStore, createSchema, generateId } = require("./services/BillStore.cjs")
const { createAccounts } = require("./services/Accounts.cjs")
const { createActivityLog } = require("./services/ActivityLog.cjs")
const { createSafetyBackups } = require("./services/SafetyBackups.cjs")
const { ACCESS_RULES } = require("./services/accessRules.cjs")
const { autoUpdater } = require("electron-updater")

// ─────────────────────────────────────────────────────────────────
// Database bootstrap
// ─────────────────────────────────────────────────────────────────
let db = null
let billStore = null
let accounts = null
let activity = null
let safetyBackups = null
const DB_PATH = () => path.join(app.getPath("userData"), "billing_system.sqlite")
const BACKUP_FOLDER = () => path.join(app.getPath("userData"), "backups")
const PDF_FOLDER = () => path.join(app.getPath("userData"), "opened-pdfs")

function run(sql, params = []) {
  return db.prepare(sql).run(...params)
}

/** Open the existing SQLite database with durable, disk-backed storage. */
async function initDatabase() {
  const dbPath = DB_PATH()
  const opened = await openApplicationDatabase({ Database, dbPath, createSchema })
  db = opened.db
  accounts = createAccounts(db)
  activity = createActivityLog(db, getActivityName)
  billStore = createBillStore(db, {
    recordActivity: activity.record,
    canReduceBills: () => accounts.can("cancelInvoices", "write"),
  })
  safetyBackups = createSafetyBackups({ folder: BACKUP_FOLDER(), readAllData })
}

// ─────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────
/** The name in the activity log. An admin sees the log, but not the Tech Admin's username. */
function getActivityName() {
  const session = accounts.getSession()
  return session?.isTechAdmin ? "Tech Admin" : session?.username || "Nobody"
}

/** Whether an address is the app itself, on any of its screens */
function isAppPage(url) {
  try {
    return path.relative(fileURLToPath(url), path.join(__dirname, "index.html")) === ""
  } catch {
    return false
  }
}

/** Offer an action to the screens. Its access rule is checked on every call. */
function handle(channel, action) {
  const rule = ACCESS_RULES[channel]
  if (!rule) throw new Error(`Missing access rule for "${channel}"`)
  ipcMain.handle(channel, async (event, ...args) => {
    if (!isAppPage(event.senderFrame?.url)) throw new Error("Only the app itself can do this")
    accounts.authorize(rule)
    return action(event, ...args)
  })
}

/** Purchase prices are only for roles that may see profit */
function forCurrentUser(result) {
  if (!result || accounts.can("profit", "read")) return result
  if (Array.isArray(result)) return result.map(forCurrentUser)
  if (Array.isArray(result.data)) return { ...result, data: result.data.map(forCurrentUser) }
  const visible = { ...result }
  delete visible.purchasePrice
  if (Array.isArray(visible.items)) visible.items = visible.items.map(forCurrentUser)
  return visible
}

/** Run a SELECT and return rows as plain objects */
function queryAll(sql, params = []) {
  return db.prepare(sql).all(...params)
}

/** Run a SELECT and return one row */
function queryOne(sql, params = []) {
  return db.prepare(sql).get(...params) || null
}

function deleteRecord(table, nameColumn, label, id) {
  const record = queryOne(`SELECT ${nameColumn} AS name FROM ${table} WHERE _id = ?`, [id])
  if (!record) return
  run(`DELETE FROM ${table} WHERE _id = ?`, [id])
  activity.record(`Deleted ${label} ${record.name}`)
}

/** Run a paginated SELECT; returns array when limit=0, else { data, total, hasMore, offset, limit } */
function queryPaginated({ fromWhere, params = [], orderBy = "", limit = 0, offset = 0, parseRow }) {
  const mapRow = parseRow || (row => row)
  const countRow = queryOne(`SELECT COUNT(*) as cnt ${fromWhere}`, params)
  const total = Number(countRow?.cnt || 0)

  let sql = `SELECT * ${fromWhere}`
  if (orderBy) sql += ` ORDER BY ${orderBy}`
  const dataParams = [...params]
  if (limit > 0) {
    sql += " LIMIT ? OFFSET ?"
    dataParams.push(limit, offset)
  }

  const data = queryAll(sql, dataParams).map(mapRow)
  if (limit > 0) {
    return { data, total, hasMore: offset + limit < total, offset, limit }
  }
  return data
}

/** Parse a product row */
function parseProduct(row) {
  if (!row) return null
  return {
    ...row,
    productPrice: Number(row.productPrice || 0),
    purchasePrice: Number(row.purchasePrice || 0),
    quantity: Number(row.quantity || 0),
    hasInfiniteQuantity: row.hasInfiniteQuantity === 1 || row.hasInfiniteQuantity === true,
  }
}

/** Parse a client row */
function parseClient(row) {
  if (!row) return null
  return { ...row, isFiler: row.isFiler === 1 || row.isFiler === true }
}

// ─────────────────────────────────────────────────────────────────
// Electron window
// ─────────────────────────────────────────────────────────────────
let mainWindow

function sendUpdateStatus(type, payload = {}) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("update-status", { type, payload })
  }
}

function setupAutoUpdater() {
  if (process.env.NODE_ENV === "development") return

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = false

  let updateCheckSettled = false

  const settleNoUpdate = () => {
    if (!updateCheckSettled) {
      updateCheckSettled = true
      sendUpdateStatus("update-not-available", { version: app.getVersion() })
    }
  }

  autoUpdater.on("checking-for-update", () => sendUpdateStatus("checking-for-update"))
  autoUpdater.on("update-available", (info) => {
    updateCheckSettled = true
    sendUpdateStatus("update-available", info)
  })
  autoUpdater.on("update-not-available", (info) => {
    updateCheckSettled = true
    sendUpdateStatus("update-not-available", info)
  })
  autoUpdater.on("download-progress", (progressObj) => sendUpdateStatus("download-progress", progressObj))
  autoUpdater.on("update-downloaded", (info) => {
    updateCheckSettled = true
    sendUpdateStatus("update-downloaded", info)
  })
  autoUpdater.on("error", (error) => {
    updateCheckSettled = true
    sendUpdateStatus("error", { message: error?.message || String(error) })
  })

  setTimeout(() => {
    settleNoUpdate()
  }, 20000)

  setTimeout(() => {
    autoUpdater.checkForUpdatesAndNotify().catch((error) => {
      console.error("Failed to check for updates:", error)
      sendUpdateStatus("error", { message: error?.message || "Failed to check for updates." })
    })
  }, 10000)
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    // Windows draws a white line under a visible menu in dark mode. The Alt key still shows the menu.
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js"),
    },
  })
  // Any other page would get the logged-in user's access to the data
  for (const eventName of ["will-navigate", "will-frame-navigate", "will-redirect"]) {
    mainWindow.webContents.on(eventName, (event) => {
      if (!isAppPage(event.url)) event.preventDefault()
    })
  }
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }))
  // A bill screen with unsaved work asks to stay open
  mainWindow.webContents.on("will-prevent-unload", (event) => {
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: "warning",
      message: "You have work that is not saved. Leave without saving it?",
      buttons: ["Stay", "Leave without saving"],
      defaultId: 0,
      cancelId: 0,
    })
    if (choice === 1) event.preventDefault() // ignores the request to stay
  })
  mainWindow.loadFile("index.html")

  const template = [
    {
      label: "File",
      submenu: [
        {
          label: "Refresh",
          click: () => {
            mainWindow.webContents.reload();
          }
        },
        {
          label: "Exit",
          click: () => {
            app.quit();
          }
        }
      ],
    },
    {
      label: "Help",
      submenu: [
        {
          label: "About",
          click: () => {
            dialog.showMessageBox(mainWindow, {
              title: "About Offline Billing System",
              type: "info",
              message: `Offline Billing System\nVersion ${app.getVersion()}`,
              detail: "Desktop billing and inventory management application.",
            })
          },
        },
      ],
    },
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))

  if (process.env.NODE_ENV === "development") {
    mainWindow.webContents.openDevTools()
  }
}

/** Without this, a damaged database would leave the app running with nothing on the screen */
function showStartupError(error) {
  console.error("The app could not start:", error)
  const choice = dialog.showMessageBoxSync({
    type: "error",
    title: "Offline Billing System",
    message: "Your billing data could not be opened",
    detail:
      `The data file may be damaged or used by another program. Nothing was deleted.\n\n` +
      `Please don't delete anything yourself and contact support. ` +
      `Automatic backups, if there are any, are in the "backups" folder next to the data file.\n\n` +
      `File: ${DB_PATH()}\nProblem: ${error?.message || error}`,
    buttons: ["Close", "Open Data Folder"],
    defaultId: 0,
    cancelId: 0,
  })
  if (choice === 1) shell.openPath(app.getPath("userData")).finally(() => app.exit(1))
  else app.exit(1)
}

// Two copies on the same data would overwrite each other's stock
if (app.requestSingleInstanceLock()) {
  app.on("second-instance", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })
  app.whenReady().then(async () => {
    await initDatabase()
    deleteOpenedPdfs()
    createWindow()
    setupAutoUpdater()
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  }).catch(showStartupError)
} else {
  app.quit()
}

// Messages from scripts/dev.js when code changes during development
if (process.env.NODE_ENV === "development" && process.send) {
  process.on("message", (message) => {
    if (message === "quit") app.quit()
    if (message === "reload" && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.reloadIgnoringCache()
    }
  })
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit()
})

// Not on before-quit: the user can still choose to stay then
app.on("will-quit", () => {
  if (!db) return // a second copy that was refused
  if (db.open) db.close()
  deleteOpenedPdfs()
})

// ─────────────────────────────────────────────────────────────────
// LOGIN, ROLES AND USERS
// ─────────────────────────────────────────────────────────────────
handle("get-session", () => accounts.getSession())
handle("login", (event, credentials) => {
  try {
    const session = accounts.login(credentials)
    activity.record("Logged in")
    return session
  } catch (error) {
    if (error.message === "Wrong username or password") activity.record("Failed login")
    throw error
  }
})
handle("logout", () => accounts.logout())
handle("update-own-account", (event, changes) => accounts.updateOwnAccount(changes))
handle("get-roles", () => accounts.getRoles())
handle("lock-session", () => accounts.lock())
handle("unlock-session", (event, password) => accounts.unlock(password))
handle("save-role", (event, role) => {
  const roleId = accounts.saveRole(role)
  activity.record(`${role._id ? "Changed" : "Added"} role ${accounts.getRoleLabel(roleId)}`)
  return roleId
})
handle("delete-role", (event, roleId) => {
  const name = accounts.getRoleLabel(roleId)
  accounts.deleteRole(roleId)
  activity.record(`Deleted role ${name}`)
})
handle("add-user", (event, user) => {
  const userId = accounts.addUser(user)
  activity.record(`Added user ${accounts.getUserLabel(userId)} with role ${accounts.getRoleLabel(user.roleId)}`)
  return userId
})
handle("update-user", (event, changes) => {
  accounts.updateUser(changes)
  const details = [
    changes.roleId !== undefined && `role ${accounts.getRoleLabel(changes.roleId)}`,
    changes.isActive !== undefined && (changes.isActive ? "turned on" : "turned off"),
  ].filter(Boolean)
  activity.record(`Changed user ${accounts.getUserLabel(changes._id)}: ${details.join(", ")}`)
})
handle("reset-user-password", (event, reset) => {
  accounts.resetUserPassword(reset)
  activity.record(`Reset the password of ${accounts.getUserLabel(reset._id)}`)
})
handle("delete-user", (event, userId) => {
  const name = accounts.getUserLabel(userId)
  accounts.deleteUser(userId)
  activity.record(`Deleted user ${name}`)
})
handle("get-activity", (event, opts) => activity.list(opts || {}))
handle("get-bill-activity", (event, billId) => activity.listForBill(billId))

// ─────────────────────────────────────────────────────────────────
// PRODUCTS
// ─────────────────────────────────────────────────────────────────
handle("get-products", async (event, opts = {}) => {
  const { search = "", limit = 0, offset = 0 } = opts || {}
  let fromWhere = "FROM products"
  const params = []
  if (search) {
    fromWhere += " WHERE productName LIKE ? OR companyName LIKE ? OR codeNumber LIKE ?"
    params.push(`%${search}%`, `%${search}%`, `%${search}%`)
  }
  return forCurrentUser(queryPaginated({ fromWhere, params, orderBy: "productName ASC", limit, offset, parseRow: parseProduct }))
})

/** The values to store for a product from the form, or an error for the user */
function readProduct(product) {
  const productName = String(product?.productName ?? "").trim()
  if (!productName) throw new Error("Please enter a product name")
  const readAmount = (value, label) => {
    const amount = Number(value || 0)
    if (!Number.isFinite(amount) || amount < 0) throw new Error(`The ${label} cannot be negative`)
    return amount
  }
  return {
    productName,
    productPrice: readAmount(product.productPrice, "price"),
    purchasePrice: accounts.can("profit", "write") ? readAmount(product.purchasePrice, "purchase price") : null,
    quantity: readAmount(product.quantity, "quantity"),
    hasInfiniteQuantity: product.hasInfiniteQuantity === false ? 0 : 1,
    companyName: product.companyName || "",
    containerSize: product.containerSize || "",
    batchNumber: product.batchNumber || "",
    codeNumber: product.codeNumber || "",
  }
}

const describeStock = (product) => (product.hasInfiniteQuantity ? "unlimited" : String(product.quantity))

handle("add-product", async (event, product) => {
  const p = { _id: product._id || generateId(), ...readProduct(product) }
  run(
    "INSERT INTO products(_id,productName,productPrice,purchasePrice,quantity,hasInfiniteQuantity,companyName,containerSize,batchNumber,codeNumber) VALUES(?,?,?,?,?,?,?,?,?,?)",
    [p._id, p.productName, p.productPrice, p.purchasePrice || 0, p.quantity, p.hasInfiniteQuantity, p.companyName, p.containerSize, p.batchNumber, p.codeNumber]
  )
  activity.record(`Added product ${p.productName}, price ${p.productPrice.toFixed(2)}, stock ${describeStock(p)}`)
  return forCurrentUser(parseProduct(queryOne("SELECT * FROM products WHERE _id = ?", [p._id])))
})

handle("update-product", async (event, product) => {
  const before = queryOne("SELECT * FROM products WHERE _id = ?", [product._id])
  if (!before) throw new Error("This product does not exist")
  const p = readProduct(product)
  run(
    "UPDATE products SET productName=?,productPrice=?,purchasePrice=COALESCE(?,purchasePrice),quantity=?,hasInfiniteQuantity=?,companyName=?,containerSize=?,batchNumber=?,codeNumber=? WHERE _id=?",
    [p.productName, p.productPrice, p.purchasePrice, p.quantity, p.hasInfiniteQuantity, p.companyName, p.containerSize, p.batchNumber, p.codeNumber, product._id]
  )
  const changes = [
    ["name", before.productName, p.productName],
    ["price", before.productPrice.toFixed(2), p.productPrice.toFixed(2)],
    ["stock", describeStock(before), describeStock(p)],
  ].filter(([, from, to]) => from !== to).map(([name, from, to]) => `${name} ${from} to ${to}`)
  activity.record(`Changed product ${before.productName}${changes.length ? `: ${changes.join(", ")}` : ""}`)
  return 1
})

handle("delete-product", async (event, id) => {
  deleteRecord("products", "productName", "product", id)
  return 1
})

// ─────────────────────────────────────────────────────────────────
// CLIENTS
// ─────────────────────────────────────────────────────────────────
handle("get-clients", async (event, opts = {}) => {
  const { search = "", limit = 0, offset = 0 } = opts || {}
  let fromWhere = "FROM clients"
  const params = []
  if (search) {
    fromWhere += " WHERE clientName LIKE ? OR clientNumber LIKE ? OR clientAddress LIKE ?"
    params.push(`%${search}%`, `%${search}%`, `%${search}%`)
  }
  return queryPaginated({ fromWhere, params, orderBy: "clientName ASC", limit, offset, parseRow: parseClient })
})

handle("get-client", async (event, clientId) => {
  return parseClient(queryOne("SELECT * FROM clients WHERE _id = ?", [clientId]))
})

handle("add-client", async (event, client) => {
  const c = {
    _id: client._id || generateId(),
    clientName: client.clientName || "",
    clientNumber: client.clientNumber || "",
    clientAddress: client.clientAddress || "",
    isFiler: client.isFiler ? 1 : 0,
    ntnNumber: client.ntnNumber || "",
  }
  run(
    "INSERT INTO clients(_id,clientName,clientNumber,clientAddress,isFiler,ntnNumber) VALUES(?,?,?,?,?,?)",
    [c._id, c.clientName, c.clientNumber, c.clientAddress, c.isFiler, c.ntnNumber]
  )
  return parseClient(queryOne("SELECT * FROM clients WHERE _id = ?", [c._id]))
})

handle("update-client", async (event, client) => {
  run(
    "UPDATE clients SET clientName=?,clientNumber=?,clientAddress=?,isFiler=?,ntnNumber=? WHERE _id=?",
    [client.clientName || "", client.clientNumber || "", client.clientAddress || "", client.isFiler ? 1 : 0, client.ntnNumber || "", client._id]
  )
  return 1
})

handle("delete-client", async (event, id) => {
  deleteRecord("clients", "clientName", "client", id)
  return 1
})

// ─────────────────────────────────────────────────────────────────
// FIELD OFFICERS
// ─────────────────────────────────────────────────────────────────
handle("get-field-officers", async (event, opts = {}) => {
  const { search = "", limit = 0, offset = 0 } = opts || {}
  let fromWhere = "FROM field_officers"
  const params = []
  if (search) {
    fromWhere += " WHERE name LIKE ? OR phoneNumber LIKE ?"
    params.push(`%${search}%`, `%${search}%`)
  }
  return queryPaginated({ fromWhere, params, orderBy: "name ASC", limit, offset })
})

handle("get-field-officer", async (event, id) => {
  return queryOne("SELECT * FROM field_officers WHERE _id = ?", [id])
})

handle("add-field-officer", async (event, fo) => {
  const f = { _id: fo._id || generateId(), name: fo.name || "", phoneNumber: fo.phoneNumber || "" }
  run("INSERT INTO field_officers(_id,name,phoneNumber) VALUES(?,?,?)", [f._id, f.name, f.phoneNumber])
  return queryOne("SELECT * FROM field_officers WHERE _id = ?", [f._id])
})

handle("update-field-officer", async (event, fo) => {
  run("UPDATE field_officers SET name=?,phoneNumber=? WHERE _id=?", [fo.name || "", fo.phoneNumber || "", fo._id])
  return 1
})

handle("delete-field-officer", async (event, id) => {
  deleteRecord("field_officers", "name", "field officer", id)
  return 1
})

// ─────────────────────────────────────────────────────────────────
// SALESMEN
// ─────────────────────────────────────────────────────────────────
handle("get-salesmen", async (event, opts = {}) => {
  const { search = "", limit = 0, offset = 0 } = opts || {}
  let fromWhere = "FROM salesmen"
  const params = []
  if (search) {
    fromWhere += " WHERE name LIKE ? OR phoneNumber LIKE ?"
    params.push(`%${search}%`, `%${search}%`)
  }
  return queryPaginated({ fromWhere, params, orderBy: "name ASC", limit, offset })
})

handle("get-salesman", async (event, id) => {
  return queryOne("SELECT * FROM salesmen WHERE _id = ?", [id])
})

handle("add-salesman", async (event, s) => {
  const sm = { _id: s._id || generateId(), name: s.name || "", phoneNumber: s.phoneNumber || "" }
  run("INSERT INTO salesmen(_id,name,phoneNumber) VALUES(?,?,?)", [sm._id, sm.name, sm.phoneNumber])
  return queryOne("SELECT * FROM salesmen WHERE _id = ?", [sm._id])
})

handle("update-salesman", async (event, s) => {
  run("UPDATE salesmen SET name=?,phoneNumber=? WHERE _id=?", [s.name || "", s.phoneNumber || "", s._id])
  return 1
})

handle("delete-salesman", async (event, id) => {
  deleteRecord("salesmen", "name", "salesman", id)
  return 1
})

// ─────────────────────────────────────────────────────────────────
// BILLS
// ─────────────────────────────────────────────────────────────────
handle("get-bills", async (event, opts) => forCurrentUser(billStore.getBills(opts || {})))

handle("get-low-stock-products", async (event, opts = {}) => {
  const { threshold = 50, limit = 0, offset = 0 } = opts || {}
  const fromWhere = "FROM products WHERE hasInfiniteQuantity = 0 AND quantity <= ?"
  const params = [threshold]
  return forCurrentUser(queryPaginated({
    fromWhere,
    params,
    orderBy: "quantity ASC, productName ASC",
    limit,
    offset,
    parseRow: parseProduct,
  }))
})

handle("get-dashboard-stats", async () => {
  const stats = billStore.getDashboardStats()
  return { ...stats, recentBills: forCurrentUser(stats.recentBills) }
})

handle("get-bill", async (event, billId) => forCurrentUser(billStore.getBill(billId)))

handle("get-latest-bill", async () => forCurrentUser(billStore.getLatestBill()))

handle("add-bill", async (event, bill) => forCurrentUser(billStore.addBills([bill])[0]))

handle("add-bills", async (event, bills) => forCurrentUser(billStore.addBills(bills)))

handle("update-bill", async (event, bill) => {
  billStore.updateBill(bill)
  return 1
})

handle("cancel-bill", async (event, billId) => {
  billStore.cancelBill(billId)
  return { success: true }
})

// ─────────────────────────────────────────────────────────────────
// CLIENT-PRODUCT HISTORY
// ─────────────────────────────────────────────────────────────────
handle("get-client-product", async (event, query) => billStore.getClientProduct(query))

// ─────────────────────────────────────────────────────────────────
// SETTINGS
// ─────────────────────────────────────────────────────────────────
function getCompanyInfo() {
  const row = queryOne("SELECT data FROM settings WHERE type='company-info'")
  if (!row) return { companyName: "", companyAddress: "", ownerName: "", ownerPhone: "", managerName: "", managerPhone: "" }
  try { return JSON.parse(row.data) } catch { return {} }
}

handle("get-company-info", () => getCompanyInfo())

handle("update-company-info", async (event, companyInfo) => {
  run("INSERT OR REPLACE INTO settings(type,data) VALUES('company-info',?)", [JSON.stringify(companyInfo)])
  return 1
})

/** The designs that Tech Admin changed, or null. The screens fill in the default templates. */
handle("get-print-designs", () => {
  const row = queryOne("SELECT data FROM settings WHERE type='print-designs'")
  return row ? JSON.parse(row.data) : null
})

handle("save-print-designs", (event, designs) => {
  if (!designs || typeof designs !== "object" || Array.isArray(designs)) throw new Error("These designs are not valid")
  run("INSERT OR REPLACE INTO settings(type,data) VALUES('print-designs',?)", [JSON.stringify(designs)])
})

/** Settings from an old backup can hold a language or time zone that this computer doesn't know */
function getAppConfig() {
  const isUsable = (locale, timeZone) => {
    try {
      new Intl.DateTimeFormat(locale, { timeZone })
      return true
    } catch {
      return false
    }
  }
  let saved = {}
  try {
    saved = JSON.parse(queryOne("SELECT data FROM settings WHERE type='app-config'").data) || {}
  } catch {
    // Not set yet, or damaged
  }
  return {
    locale: saved.locale && isUsable(saved.locale, "UTC") ? saved.locale : "en-GB",
    timezone: saved.timezone && isUsable("en-GB", saved.timezone)
      ? saved.timezone
      : Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  }
}

handle("get-app-config", () => getAppConfig())

const EXPORTS = {
  // hasPurchasePrice tells a real purchase price from the copies in backups of older versions
  products: () => queryAll("SELECT * FROM products ORDER BY productName").map(parseProduct).map((product) => ({ ...product, hasPurchasePrice: product.purchasePrice > 0 })),
  clients: () => queryAll("SELECT * FROM clients ORDER BY clientName").map(parseClient),
  bills: () => billStore.getBills(),
  fieldOfficers: () => queryAll("SELECT * FROM field_officers ORDER BY name"),
  salesmen: () => queryAll("SELECT * FROM salesmen ORDER BY name"),
  companyInfo: getCompanyInfo,
  appConfig: getAppConfig,
}

/** Users, roles and the activity log are never part of a backup */
function readAllData() {
  return Object.fromEntries(Object.entries(EXPORTS).map(([key, read]) => [key, read()]))
}

handle("export-data", async (event, type) => {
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

// ─────────────────────────────────────────────────────────────────
// REPLACING AND DELETING DATA
// ─────────────────────────────────────────────────────────────────
/** All or nothing, and only after a backup of what is there now */
function replaceData(reason, change) {
  return safetyBackups.saveBefore(reason, db.transaction(() => {
    billStore.keepBillNumber()
    return change()
  }))
}

const IMPORT_CHANNELS = {
  "import-products": "products",
  "import-clients": "clients",
  "import-field-officers": "fieldOfficers",
  "import-salesmen": "salesmen",
  "import-bills": "bills",
}
for (const [channel, kind] of Object.entries(IMPORT_CHANNELS)) {
  handle(channel, async (event, records) => replaceData("import", () => {
    const count = importRecords(db, kind, records)
    if (kind === "bills") activity.detachBills()
    activity.record(`Imported ${count} ${KINDS[kind].label}, replacing the old ones`)
    return count
  }))
}

handle("import-all-data", async (event, data) => replaceData("import", () => {
  importAllData(db, data)
  activity.detachBills()
  activity.record("Imported a full backup, replacing all data")
  return { success: true }
}))

const CLEAR_CHANNELS = {
  "clear-products": "products",
  "clear-clients": "clients",
  "clear-field-officers": "fieldOfficers",
  "clear-salesmen": "salesmen",
  "clear-bills": "bills",
}
for (const [channel, kind] of Object.entries(CLEAR_CHANNELS)) {
  handle(channel, async () => replaceData("clear", () => {
    run(`DELETE FROM ${KINDS[kind].table}`)
    if (kind === "bills") activity.detachBills()
    activity.record(`Deleted all ${KINDS[kind].label}`)
    return 1
  }))
}

/** A fresh start: this is the only way to begin again at invoice number 1 */
handle("clear-all-data", async () => replaceData("clear", () => {
  for (const { table } of Object.values(KINDS)) run(`DELETE FROM ${table}`)
  run("DELETE FROM client_products")
  run("DELETE FROM settings WHERE type = 'last-bill-number'")
  activity.detachBills()
  activity.record("Deleted all data")
}))

handle("update-app-config", async (event, appConfig) => {
  run("INSERT OR REPLACE INTO settings(type,data) VALUES('app-config',?)", [JSON.stringify(appConfig)])
  return 1
})

handle("check-for-updates", async () => {
  try {
    if (process.env.NODE_ENV === "development") {
      return { hasUpdate: false, message: "Auto-updates are disabled in development mode." }
    }

    autoUpdater.checkForUpdatesAndNotify()
    return { hasUpdate: false, message: "Checking for updates in the background..." }
  } catch (error) {
    console.error("Error checking for updates:", error)
    return { hasUpdate: false, message: "Unable to check for updates right now." }
  }
})

handle("install-update", async () => {
  try {
    autoUpdater.quitAndInstall(true, true)
    return true
  } catch (error) {
    console.error("Error installing update:", error)
    throw error
  }
})

// ─────────────────────────────────────────────────────────────────
// PDF HANDLING
// ─────────────────────────────────────────────────────────────────
/** Opened PDFs hold client details, so they are deleted when the app closes, or else at the next start */
function deleteOpenedPdfs() {
  let names = []
  try {
    names = fs.readdirSync(PDF_FOLDER())
  } catch {
    return // none opened yet
  }
  for (const name of names) {
    try {
      fs.rmSync(path.join(PDF_FOLDER(), name))
    } catch {
      // Still open in the PDF viewer: the next start deletes it
    }
  }
}

handle("open-pdf", async (event, pdfData) => {
  const filePath = path.join(PDF_FOLDER(), `invoice_${Date.now()}.pdf`)
  await fs.promises.mkdir(PDF_FOLDER(), { recursive: true })
  await fs.promises.writeFile(filePath, Buffer.from(pdfData, "base64"))
  const problem = await shell.openPath(filePath)
  if (problem) throw new Error(problem)
  return true
})
