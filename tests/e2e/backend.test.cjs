// Every backend action, called the way the screens call it
const { test, before, after, afterEach } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { ADMIN, TECH_ADMIN, openApp, addSampleRecords, deleteDataFolder, keepScreenshot } = require("./app.cjs")

let app
let call
let records
before(async () => {
  app = await openApp()
  call = app.call
  await app.logIn(ADMIN)
  records = await addSampleRecords(app)
})
after(() => app?.close())
afterEach(keepScreenshot(() => app))

const RECORDS = [
  { kind: "Client", add: "addClient", update: "updateClient", remove: "deleteClient", list: "getClients", get: "getClient", record: { clientName: "New Shop", clientNumber: "0399", clientAddress: "Karachi", isFiler: true, ntnNumber: "77" }, change: { clientName: "Old Shop", isFiler: false }, search: "0399" },
  { kind: "FieldOfficer", add: "addFieldOfficer", update: "updateFieldOfficer", remove: "deleteFieldOfficer", list: "getFieldOfficers", get: "getFieldOfficer", record: { name: "New Officer", phoneNumber: "0398" }, change: { name: "Old Officer" }, search: "0398" },
  { kind: "Salesman", add: "addSalesman", update: "updateSalesman", remove: "deleteSalesman", list: "getSalesmen", get: "getSalesman", record: { name: "New Salesman", phoneNumber: "0397" }, change: { name: "Old Salesman" }, search: "0397" },
  { kind: "Product", add: "addProduct", update: "updateProduct", remove: "deleteProduct", list: "getProducts", record: { productName: "Cream", companyName: "Gamma", productPrice: 12.5, purchasePrice: 8, quantity: 3, hasInfiniteQuantity: false, codeNumber: "C-396" }, change: { productName: "Gel", quantity: 0 }, search: "c-396" },
]
for (const { kind, add, update, remove, list, get, record, change, search } of RECORDS) {
  test(`${kind}: add, find, change and delete`, async () => {
    const countBefore = (await call(list)).length
    const added = await call(add, record)
    assert.deepEqual({ ...added, ...record }, added)

    const changed = { ...added, ...change }
    await call(update, changed)
    const found = await call(list, { search })
    assert.deepEqual(found, [changed])
    if (get) assert.deepEqual(await call(get, added._id), changed)

    const firstPage = await call(list, { limit: 1, offset: 0 })
    assert.deepEqual([firstPage.data.length, firstPage.total, firstPage.hasMore], [1, countBefore + 1, true])

    await call(remove, added._id)
    assert.equal((await call(list)).length, countBefore)
    if (get) assert.equal(await call(get, added._id), null)
  })
}

test("search text is never read as a database command", async () => {
  const before = await call("getProducts")
  for (const search of ["' OR 1=1 --", "'; DROP TABLE products; --"]) assert.deepEqual(await call("getProducts", { search }), [])
  assert.deepEqual(await call("getProducts"), before)
})

test("products refuse impossible values", async () => {
  const product = { productName: "Bad", productPrice: 1, quantity: 1, hasInfiniteQuantity: false }
  for (const change of [{ productName: " " }, { productPrice: -1 }, { quantity: -5 }, { purchasePrice: "x" }]) await assert.rejects(call("addProduct", { ...product, ...change }))
  await assert.rejects(call("updateProduct", { ...product, _id: "missing" }), /does not exist/)
})

test("a bill from start to end: price history, stock, dashboard, history and cancelling", async () => {
  const { syrup, tablet, ali, item, bill } = records
  const stock = async () => (await call("getProducts", { search: "Syrup" }))[0].quantity
  const saved = await call("addBill", bill([item(syrup, 5, { discount: 10, extraDiscount: 5 }), item(tablet, 2, { isBonus: true })]))
  assert.deepEqual([saved.billId, saved.totalAmount, await stock()], [1, 427.5, 15])
  assert.equal(saved.items[0].purchasePrice, 60)
  assert.equal((await call("getBill", saved._id)).totalAmount, 427.5)
  assert.equal((await call("getLatestBill")).billId, 1)

  const price = await call("getClientProduct", ali._id, syrup._id)
  assert.deepEqual([price.rate, price.discount, price.extraDiscount], [100, 10, 5])

  await call("updateBill", { ...saved, items: [item(syrup, 8)] })
  assert.deepEqual([(await call("getBill", saved._id)).totalAmount, await stock()], [800, 12])

  const more = await call("addBills", [bill([item(syrup, 1)]), bill([item(syrup, 1)])])
  assert.deepEqual(more.map(({ billId }) => billId), [2, 3])
  await assert.rejects(call("addBills", [bill([item(syrup, 1)]), bill([item(syrup, 10)])]), /stock/i)
  assert.deepEqual([(await call("getBills")).length, await stock()], [3, 10], "all bills of a batch or none")

  assert.deepEqual((await call("getLowStockProducts", { threshold: 10 })).map(({ productName }) => productName), ["Syrup"])
  assert.deepEqual(await call("getLowStockProducts", { threshold: 9 }), [])

  await call("cancelBill", saved._id)
  await assert.rejects(call("cancelBill", saved._id))
  await assert.rejects(call("updateBill", saved), /cancelled/i)
  assert.equal(await stock(), 18)
  const stats = await call("getDashboardStats")
  assert.ok(JSON.stringify(stats).includes("recentBills"))
  const week = await call("getSalesSummary", "2026-12-26")
  assert.deepEqual([week.length, week[0].date, week[6].date], [7, "2026-12-20", "2026-12-26"])
  const sold = (await call("getBills")).filter(({ isCancelled }) => !isCancelled)
  assert.deepEqual(week.find(({ date }) => date === "2026-12-24"), { date: "2026-12-24", bills: sold.length, total: sold.reduce((sum, { totalAmount }) => sum + totalAmount, 0) })
  await assert.rejects(call("getSalesSummary", "today"), /date is not valid/)

  const history = (await call("getBillActivity", saved._id)).map(({ description }) => description)
  assert.deepEqual(history.map((text) => text.split(" ")[0]), ["Created", "Edited", "Cancelled"])
  assert.match((await call("getActivity", { limit: 1 })).data[0].description, /Cancelled bill #1/)
})

test("purchase prices stay hidden from users who may not see profit", async () => {
  const cashier = await app.addUser("cashier", { bills: "write", inventory: "write", reports: "read", dashboard: "read" })
  const { syrup } = records
  await app.logIn(cashier)
  for (const method of ["getProducts", "getBills", "getLatestBill", "getDashboardStats", "getLowStockProducts"]) {
    assert.equal(JSON.stringify(await call(method)).includes("purchasePrice"), false, method)
  }
  const current = (await call("getProducts", { search: "Syrup" }))[0]
  await call("updateProduct", { ...current, purchasePrice: 1 })
  await app.logIn(ADMIN)
  assert.equal((await call("getProducts")).find(({ _id }) => _id === syrup._id).purchasePrice, 60, "and cannot be changed by them")
})

test("company, application and bill design settings", async () => {
  const company = await call("getCompanyInfo")
  assert.equal(company.companyName, "Test Company")
  assert.equal(await call("getCompanyName"), "Test Company")
  await call("updateCompanyInfo", { ...company, managerName: "Manager" })
  assert.equal((await call("getCompanyInfo")).managerName, "Manager")

  await call("updateAppConfig", { locale: "en-US", timezone: "Asia/Karachi" })
  assert.deepEqual(await call("getAppConfig"), { locale: "en-US", timezone: "Asia/Karachi" })
  await call("updateAppConfig", { locale: "not a locale", timezone: "Nowhere/City" })
  assert.equal((await call("getAppConfig")).locale, "en-GB")

  assert.equal(await call("getPrintDesigns"), null)
  await app.logIn(TECH_ADMIN)
  await call("savePrintDesigns", { invoice: { printer: "thermal" } })
  await assert.rejects(call("savePrintDesigns", "text"), /not valid/)
  await app.logIn(ADMIN)
  assert.equal((await call("getPrintDesigns")).invoice.printer, "thermal")
})

const readAll = () => call("exportData", "all")
const COLLECTIONS = [
  ["products", "importProducts", "clearProducts"],
  ["clients", "importClients", "clearClients"],
  ["fieldOfficers", "importFieldOfficers", "clearFieldOfficers"],
  ["salesmen", "importSalesmen", "clearSalesmen"],
  ["bills", "importBills", "clearBills"],
]
test("each kind can be exported, cleared and imported again without a change", async () => {
  const before = await readAll()
  for (const [kind, importMethod, clearMethod] of COLLECTIONS) {
    const exported = await call("exportData", kind)
    assert.ok(exported.length > 0, kind)
    await call(clearMethod)
    assert.deepEqual(await call("exportData", kind), [], kind)
    await call(importMethod, exported)
    await assert.rejects(call(importMethod, []), /empty/)
    await assert.rejects(call(importMethod, [{ something: "else" }]), /Nothing was changed/)
  }
  assert.deepEqual(await readAll(), before)
  await assert.rejects(call("exportData", "users"), /Unknown/)
})

test("a full backup brings everything back, and clearing all starts at invoice 1", async () => {
  const before = await readAll()
  await call("clearAllData")
  const empty = await readAll()
  for (const [kind] of COLLECTIONS) assert.deepEqual(empty[kind], [], kind)
  assert.equal(empty.companyInfo.companyName, "Test Company", "settings stay")

  const client = await call("addClient", { clientName: "First" })
  const first = await call("addBill", { clientId: client._id, clientName: "First", billDate: "2026-12-24", items: [{ productName: "X", quantity: 1, rate: 1 }] })
  assert.equal(first.billId, 1)

  await call("importAllData", before)
  assert.deepEqual(await readAll(), before)
  const files = fs.readdirSync(path.join(app.folder, "backups"))
  assert.ok(files.length > 0 && files.length <= 20)
  await call("openBackupFolder")
  assert.equal((await app.testLog()).opened.at(-1), path.join(app.folder, "backups"))
})

test("roles and users", async () => {
  const roleId = await call("saveRole", { name: "Helper", permissions: { clients: "read" } })
  const userId = await call("addUser", { username: "helper", password: "first-pass", roleId })
  await call("resetUserPassword", { _id: userId, password: "second-pass" })
  await assert.rejects(call("deleteRole", roleId))
  await call("updateUser", { _id: userId, isActive: false })
  await assert.rejects(call("login", { username: "helper", password: "second-pass" }), /turned off/)
  assert.equal(await call("getSession"), null, "a failed login leaves nobody logged in")
  await call("login", ADMIN)
  await call("deleteUser", userId)
  await call("deleteRole", roleId)
  assert.equal((await call("getRoles")).some(({ name }) => name === "Helper"), false)
  assert.equal((await call("getSession")).username, "admin")
})

test("locking and changing the own password", async () => {
  await call("lockSession")
  await assert.rejects(call("unlockSession", "guess"), /Wrong password/)
  assert.equal((await call("unlockSession", ADMIN.password)).isLocked, false)
  await assert.rejects(call("updateOwnAccount", { currentPassword: "guess", newPassword: "other-secret" }), /password/i)
  await call("updateOwnAccount", { currentPassword: ADMIN.password, newPassword: "other-secret" })
  await call("updateOwnAccount", { currentPassword: "other-secret", newPassword: ADMIN.password })
})

test("updates: the banner and installing", async () => {
  const send = (type, payload) => app.electron.evaluate((_electron, [name, data]) => {
    globalThis.autoUpdater.emit(name, data)
  }, [type, payload])
  assert.match((await call("checkForUpdates")).message, /Checking/)
  await app.reload()
  await app.page.getByLabel("Your account").waitFor()
  await send("update-available", { version: "9.9.9" })
  await app.page.getByText("Downloading update: 0%").waitFor()
  await send("update-downloaded", { version: "9.9.9" })
  await app.button("Install & Restart").click()
  await app.page.getByText("Installing update v9.9.9...").waitFor()
  assert.equal((await app.testLog()).installed, 1)
})

test("an opened PDF is kept out of the Windows temp folder and deleted when the app closes", async () => {
  const other = await openApp()
  try {
    await other.logIn(ADMIN)
    await other.call("openPdf", Buffer.from("%PDF-test").toString("base64"))
    const [file] = (await other.testLog()).opened
    assert.equal(path.dirname(file), path.join(other.folder, "opened-pdfs"))
    assert.equal(fs.readFileSync(file, "utf8"), "%PDF-test")
    await other.close({ keepFolder: true })
    assert.equal(fs.existsSync(file), false)
  } finally {
    deleteDataFolder(other.folder)
  }
})
