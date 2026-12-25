const { app, BrowserWindow, ipcMain, dialog, Menu } = require("electron")
const path = require("path")
const fs = require("fs")
const Database = require("better-sqlite3")
const { importAllData: importJsonBackup } = require("./services/JsonBackupImporter.cjs")
const { openApplicationDatabase } = require("./services/DatabaseBootstrap.cjs")
const { createBillStore, createSchema, ensureItemsHaveIds, generateId } = require("./services/BillStore.cjs")
const { toBillDate } = require("./services/billDates.cjs")
const { shell } = require("electron")
const os = require("os")
const { autoUpdater } = require("electron-updater")

// ─────────────────────────────────────────────────────────────────
// Database bootstrap
// ─────────────────────────────────────────────────────────────────
let db = null
let billStore = null
const DB_PATH = () => path.join(app.getPath("userData"), "billing_system.sqlite")

function run(sql, params = []) {
  return db.prepare(sql).run(...params)
}

/** Open the existing SQLite database with durable, disk-backed storage. */
async function initDatabase() {
  const dbPath = DB_PATH()
  const opened = await openApplicationDatabase({ Database, dbPath, createSchema })
  db = opened.db
  billStore = createBillStore(db)
}

// ─────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────
/** Run a SELECT and return rows as plain objects */
function queryAll(sql, params = []) {
  return db.prepare(sql).all(...params)
}

/** Run a SELECT and return one row */
function queryOne(sql, params = []) {
  return db.prepare(sql).get(...params) || null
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
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js"),
    },
  })
  mainWindow.loadFile("index.html")

  const template = [
    {
      label: "File",
      submenu: [
        {
          label: "Refresh",
          click: () => {
            app.relaunch();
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

app.whenReady().then(async () => {
  await initDatabase()
  createWindow()
  setupAutoUpdater()
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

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

app.on("before-quit", () => {
  if (db && db.open) db.close()
})

// ─────────────────────────────────────────────────────────────────
// PRODUCTS
// ─────────────────────────────────────────────────────────────────
ipcMain.handle("get-products", async (event, opts = {}) => {
  const { search = "", limit = 0, offset = 0 } = opts || {}
  let fromWhere = "FROM products"
  const params = []
  if (search) {
    fromWhere += " WHERE productName LIKE ? OR companyName LIKE ? OR codeNumber LIKE ?"
    params.push(`%${search}%`, `%${search}%`, `%${search}%`)
  }
  return queryPaginated({ fromWhere, params, orderBy: "productName ASC", limit, offset, parseRow: parseProduct })
})

ipcMain.handle("add-product", async (event, product) => {
  const p = {
    _id: product._id || generateId(),
    productName: product.productName || "",
    productPrice: Number(product.productPrice) || 0,
    purchasePrice: Number(product.purchasePrice) || 0,
    quantity: Number(product.quantity) || 0,
    hasInfiniteQuantity: product.hasInfiniteQuantity === false ? 0 : 1,
    companyName: product.companyName || "",
    containerSize: product.containerSize || "",
    batchNumber: product.batchNumber || "",
    codeNumber: product.codeNumber || "",
  }
  run(
    "INSERT INTO products(_id,productName,productPrice,purchasePrice,quantity,hasInfiniteQuantity,companyName,containerSize,batchNumber,codeNumber) VALUES(?,?,?,?,?,?,?,?,?,?)",
    [p._id, p.productName, p.productPrice, p.purchasePrice, p.quantity, p.hasInfiniteQuantity, p.companyName, p.containerSize, p.batchNumber, p.codeNumber]
  )
  return parseProduct(queryOne("SELECT * FROM products WHERE _id = ?", [p._id]))
})

ipcMain.handle("update-product", async (event, product) => {
  run(
    "UPDATE products SET productName=?,productPrice=?,purchasePrice=?,quantity=?,hasInfiniteQuantity=?,companyName=?,containerSize=?,batchNumber=?,codeNumber=? WHERE _id=?",
    [
      product.productName || "",
      Number(product.productPrice) || 0,
      Number(product.purchasePrice) || 0,
      Number(product.quantity) || 0,
      product.hasInfiniteQuantity === false ? 0 : 1,
      product.companyName || "",
      product.containerSize || "",
      product.batchNumber || "",
      product.codeNumber || "",
      product._id,
    ]
  )
  return 1
})

ipcMain.handle("delete-product", async (event, id) => {
  run("DELETE FROM products WHERE _id = ?", [id])
  return 1
})

ipcMain.handle("clear-products", async () => {
  run("DELETE FROM products")
  return 1
})

ipcMain.handle("import-products", async (event, products) => {
  db.transaction(() => {
    run("DELETE FROM products")
    for (const product of products) {
      const p = {
        _id: product._id || generateId(),
        productName: product.productName || "",
        productPrice: Number(product.productPrice) || 0,
        purchasePrice: Number(product.purchasePrice) || 0,
        quantity: Number(product.quantity) || 0,
        hasInfiniteQuantity: product.hasInfiniteQuantity === false ? 0 : 1,
        companyName: product.companyName || "",
        containerSize: product.containerSize || "",
        batchNumber: product.batchNumber || "",
        codeNumber: product.codeNumber || "",
      }
      run(
        "INSERT OR REPLACE INTO products(_id,productName,productPrice,purchasePrice,quantity,hasInfiniteQuantity,companyName,containerSize,batchNumber,codeNumber) VALUES(?,?,?,?,?,?,?,?,?,?)",
        [p._id, p.productName, p.productPrice, p.purchasePrice, p.quantity, p.hasInfiniteQuantity, p.companyName, p.containerSize, p.batchNumber, p.codeNumber]
      )
    }
  })()
  return products.length
})

// ─────────────────────────────────────────────────────────────────
// CLIENTS
// ─────────────────────────────────────────────────────────────────
ipcMain.handle("get-clients", async (event, opts = {}) => {
  const { search = "", limit = 0, offset = 0 } = opts || {}
  let fromWhere = "FROM clients"
  const params = []
  if (search) {
    fromWhere += " WHERE clientName LIKE ? OR clientNumber LIKE ? OR clientAddress LIKE ?"
    params.push(`%${search}%`, `%${search}%`, `%${search}%`)
  }
  return queryPaginated({ fromWhere, params, orderBy: "clientName ASC", limit, offset, parseRow: parseClient })
})

ipcMain.handle("get-client", async (event, clientId) => {
  return parseClient(queryOne("SELECT * FROM clients WHERE _id = ?", [clientId]))
})

ipcMain.handle("add-client", async (event, client) => {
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

ipcMain.handle("update-client", async (event, client) => {
  run(
    "UPDATE clients SET clientName=?,clientNumber=?,clientAddress=?,isFiler=?,ntnNumber=? WHERE _id=?",
    [client.clientName || "", client.clientNumber || "", client.clientAddress || "", client.isFiler ? 1 : 0, client.ntnNumber || "", client._id]
  )
  return 1
})

ipcMain.handle("delete-client", async (event, id) => {
  run("DELETE FROM clients WHERE _id = ?", [id])
  return 1
})

ipcMain.handle("clear-clients", async () => {
  run("DELETE FROM clients")
  return 1
})

ipcMain.handle("import-clients", async (event, clients) => {
  db.transaction(() => {
    run("DELETE FROM clients")
    for (const client of clients) {
      const c = {
        _id: client._id || generateId(),
        clientName: client.clientName || "",
        clientNumber: client.clientNumber || "",
        clientAddress: client.clientAddress || "",
        isFiler: client.isFiler ? 1 : 0,
        ntnNumber: client.ntnNumber || "",
      }
      run(
        "INSERT OR REPLACE INTO clients(_id,clientName,clientNumber,clientAddress,isFiler,ntnNumber) VALUES(?,?,?,?,?,?)",
        [c._id, c.clientName, c.clientNumber, c.clientAddress, c.isFiler, c.ntnNumber]
      )
    }
  })()
  return clients.length
})

// ─────────────────────────────────────────────────────────────────
// FIELD OFFICERS
// ─────────────────────────────────────────────────────────────────
ipcMain.handle("get-field-officers", async (event, opts = {}) => {
  const { search = "", limit = 0, offset = 0 } = opts || {}
  let fromWhere = "FROM field_officers"
  const params = []
  if (search) {
    fromWhere += " WHERE name LIKE ? OR phoneNumber LIKE ?"
    params.push(`%${search}%`, `%${search}%`)
  }
  return queryPaginated({ fromWhere, params, orderBy: "name ASC", limit, offset })
})

ipcMain.handle("get-field-officer", async (event, id) => {
  return queryOne("SELECT * FROM field_officers WHERE _id = ?", [id])
})

ipcMain.handle("add-field-officer", async (event, fo) => {
  const f = { _id: fo._id || generateId(), name: fo.name || "", phoneNumber: fo.phoneNumber || "" }
  run("INSERT INTO field_officers(_id,name,phoneNumber) VALUES(?,?,?)", [f._id, f.name, f.phoneNumber])
  return queryOne("SELECT * FROM field_officers WHERE _id = ?", [f._id])
})

ipcMain.handle("update-field-officer", async (event, fo) => {
  run("UPDATE field_officers SET name=?,phoneNumber=? WHERE _id=?", [fo.name || "", fo.phoneNumber || "", fo._id])
  return 1
})

ipcMain.handle("delete-field-officer", async (event, id) => {
  run("DELETE FROM field_officers WHERE _id = ?", [id])
  return 1
})

ipcMain.handle("clear-field-officers", async () => {
  run("DELETE FROM field_officers")
  return 1
})

ipcMain.handle("import-field-officers", async (event, fieldOfficers) => {
  db.transaction(() => {
    run("DELETE FROM field_officers")
    for (const fo of fieldOfficers) {
      run("INSERT OR REPLACE INTO field_officers(_id,name,phoneNumber) VALUES(?,?,?)",
        [fo._id || generateId(), fo.name || "", fo.phoneNumber || ""])
    }
  })()
  return fieldOfficers.length
})

// ─────────────────────────────────────────────────────────────────
// SALESMEN
// ─────────────────────────────────────────────────────────────────
ipcMain.handle("get-salesmen", async (event, opts = {}) => {
  const { search = "", limit = 0, offset = 0 } = opts || {}
  let fromWhere = "FROM salesmen"
  const params = []
  if (search) {
    fromWhere += " WHERE name LIKE ? OR phoneNumber LIKE ?"
    params.push(`%${search}%`, `%${search}%`)
  }
  return queryPaginated({ fromWhere, params, orderBy: "name ASC", limit, offset })
})

ipcMain.handle("get-salesman", async (event, id) => {
  return queryOne("SELECT * FROM salesmen WHERE _id = ?", [id])
})

ipcMain.handle("add-salesman", async (event, s) => {
  const sm = { _id: s._id || generateId(), name: s.name || "", phoneNumber: s.phoneNumber || "" }
  run("INSERT INTO salesmen(_id,name,phoneNumber) VALUES(?,?,?)", [sm._id, sm.name, sm.phoneNumber])
  return queryOne("SELECT * FROM salesmen WHERE _id = ?", [sm._id])
})

ipcMain.handle("update-salesman", async (event, s) => {
  run("UPDATE salesmen SET name=?,phoneNumber=? WHERE _id=?", [s.name || "", s.phoneNumber || "", s._id])
  return 1
})

ipcMain.handle("delete-salesman", async (event, id) => {
  run("DELETE FROM salesmen WHERE _id = ?", [id])
  return 1
})

ipcMain.handle("clear-salesmen", async () => {
  run("DELETE FROM salesmen")
  return 1
})

ipcMain.handle("import-salesmen", async (event, salesmen) => {
  db.transaction(() => {
    run("DELETE FROM salesmen")
    for (const s of salesmen) {
      run("INSERT OR REPLACE INTO salesmen(_id,name,phoneNumber) VALUES(?,?,?)",
        [s._id || generateId(), s.name || "", s.phoneNumber || ""])
    }
  })()
  return salesmen.length
})

// ─────────────────────────────────────────────────────────────────
// BILLS
// ─────────────────────────────────────────────────────────────────
ipcMain.handle("get-bills", async (event, opts) => billStore.getBills(opts || {}))

ipcMain.handle("get-low-stock-products", async (event, opts = {}) => {
  const { threshold = 50, limit = 0, offset = 0 } = opts || {}
  const fromWhere = "FROM products WHERE hasInfiniteQuantity = 0 AND quantity <= ?"
  const params = [threshold]
  return queryPaginated({
    fromWhere,
    params,
    orderBy: "quantity ASC, productName ASC",
    limit,
    offset,
    parseRow: parseProduct,
  })
})

ipcMain.handle("get-dashboard-stats", async () => billStore.getDashboardStats())

ipcMain.handle("get-bill", async (event, billId) => billStore.getBill(billId))

ipcMain.handle("get-latest-bill", async () => billStore.getLatestBill())

ipcMain.handle("add-bill", async (event, bill) => billStore.addBills([bill])[0])

ipcMain.handle("add-bills", async (event, bills) => billStore.addBills(bills))

ipcMain.handle("update-bill", async (event, bill) => {
  billStore.updateBill(bill)
  return 1
})

ipcMain.handle("cancel-bill", async (event, billId) => {
  billStore.cancelBill(billId)
  return { success: true }
})

ipcMain.handle("clear-bills", async () => {
  run("DELETE FROM bills")
  return 1
})

ipcMain.handle("import-bills", async (event, bills) => {
  db.transaction(() => {
    run("DELETE FROM bills")
    for (const bill of bills) {
      const b = {
        _id: bill._id || generateId(),
        billId: bill.billId || null,
        clientId: bill.clientId || "",
        clientName: bill.clientName || "",
        clientAddress: bill.clientAddress || "",
        fieldOfficerId: bill.fieldOfficerId || "",
        salesmanId: bill.salesmanId || "",
        billDate: toBillDate(bill.billDate),
        totalAmount: Number(bill.totalAmount) || 0,
        items: JSON.stringify(ensureItemsHaveIds(bill.items || [])),
        isCancelled: bill.isCancelled ? 1 : 0,
      }
      run(
        "INSERT OR REPLACE INTO bills(_id,billId,clientId,clientName,clientAddress,fieldOfficerId,salesmanId,billDate,totalAmount,items,isCancelled) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        [b._id, b.billId, b.clientId, b.clientName, b.clientAddress, b.fieldOfficerId, b.salesmanId, b.billDate, b.totalAmount, b.items, b.isCancelled]
      )
    }
  })()
  return bills.length
})

// ─────────────────────────────────────────────────────────────────
// CLIENT-PRODUCT HISTORY
// ─────────────────────────────────────────────────────────────────
ipcMain.handle("get-client-product", async (event, query) => billStore.getClientProduct(query))

// ─────────────────────────────────────────────────────────────────
// SETTINGS
// ─────────────────────────────────────────────────────────────────
ipcMain.handle("get-credentials", async () => {
  const row = queryOne("SELECT data FROM settings WHERE type='credentials'")
  if (!row) return null
  try { return JSON.parse(row.data) } catch { return null }
})

ipcMain.handle("update-credentials", async (event, credentials) => {
  run("INSERT OR REPLACE INTO settings(type,data) VALUES('credentials',?)", [JSON.stringify(credentials)])
  return 1
})

ipcMain.handle("get-company-info", async () => {
  const row = queryOne("SELECT data FROM settings WHERE type='company-info'")
  if (!row) return { companyName: "", companyAddress: "", ownerName: "", ownerPhone: "", managerName: "", managerPhone: "" }
  try { return JSON.parse(row.data) } catch { return {} }
})

ipcMain.handle("update-company-info", async (event, companyInfo) => {
  run("INSERT OR REPLACE INTO settings(type,data) VALUES('company-info',?)", [JSON.stringify(companyInfo)])
  return 1
})

ipcMain.handle("get-app-config", async () => {
  const row = queryOne("SELECT data FROM settings WHERE type='app-config'")
  if (!row) {
    const localTz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC"
    return { locale: "en-GB", timezone: localTz || "UTC" }
  }
  try {
    return JSON.parse(row.data)
  } catch {
    return { locale: "en-GB", timezone: "UTC" }
  }
})

ipcMain.handle("import-all-data", async (event, data) => {
  importJsonBackup(db, data)
  return { success: true }
})

ipcMain.handle("update-app-config", async (event, appConfig) => {
  run("INSERT OR REPLACE INTO settings(type,data) VALUES('app-config',?)", [JSON.stringify(appConfig)])
  return 1
})

ipcMain.handle("check-for-updates", async () => {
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

ipcMain.handle("install-update", async () => {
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
ipcMain.handle("open-pdf", async (event, pdfData) => {
  return new Promise((resolve, reject) => {
    try {
      const tempDir = os.tmpdir()
      const fileName = `invoice_${Date.now()}.pdf`
      const filePath = path.join(tempDir, fileName)
      const buffer = Buffer.from(pdfData, "base64")
      fs.writeFile(filePath, buffer, (err) => {
        if (err) { reject(err); return }
        shell.openPath(filePath).then((errorMessage) => {
          if (errorMessage) reject(errorMessage)
          else resolve(true)
        })
      })
    } catch (error) {
      reject(error)
    }
  })
})
