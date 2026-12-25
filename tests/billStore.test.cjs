const { test, beforeEach, afterEach } = require("node:test")
const assert = require("node:assert/strict")
const Database = require("better-sqlite3")
const { createBillStore } = require("../services/BillStore.cjs")
const { createSchema } = require("../services/Database.cjs")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { importAllData, importRecords } = require("../services/RecordImporter.cjs")
const { createActivityLog } = require("../services/ActivityLog.cjs")
const { createSafetyBackups } = require("../services/SafetyBackups.cjs")

let db
let store

const addProduct = (id, fields = {}) => {
  const product = { productName: id, productPrice: 100, purchasePrice: 0, quantity: 10, hasInfiniteQuantity: 0, ...fields }
  db.prepare(
    "INSERT INTO products(_id,productName,productPrice,purchasePrice,quantity,hasInfiniteQuantity) VALUES(?,?,?,?,?,?)"
  ).run(id, product.productName, product.productPrice, product.purchasePrice, product.quantity, product.hasInfiniteQuantity)
}
const stockOf = (id) => db.prepare("SELECT quantity FROM products WHERE _id = ?").get(id).quantity
const item = (fields = {}) => ({ _id: "i1", productId: "p1", quantity: 2, rate: 100, discount: 0, extraDiscount: 0, total: 200, isBonus: false, ...fields })
const bill = (fields = {}) => ({ clientId: "c1", clientName: "Client", billDate: "2026-12-24", totalAmount: 200, items: [item()], ...fields })

beforeEach(() => {
  db = new Database(":memory:")
  createSchema(db)
  store = createBillStore(db)
  addProduct("p1")
})
afterEach(() => db.close())

test("invoice numbers count up from 1", () => {
  assert.deepEqual(store.addBills([bill(), bill()]).map((saved) => saved.billId), [1, 2])
})

test("a cancelled invoice's number is never used again", () => {
  store.addBills([bill()])
  const [latest] = store.addBills([bill()])
  store.cancelBill(latest._id)

  const [next] = store.addBills([bill({ clientName: "Next" })])
  assert.equal(next.billId, 3)
  assert.equal(store.getBill("2").isCancelled, true)
  assert.equal(store.getBill("2").clientName, "Client")
})

test("cancelling returns stock once, and the bill can't be changed afterwards", () => {
  const [saved] = store.addBills([bill()])
  assert.equal(stockOf("p1"), 8)
  store.cancelBill(saved._id)
  assert.equal(stockOf("p1"), 10)

  assert.throws(() => store.cancelBill(saved._id), /already cancelled/)
  assert.throws(() => store.updateBill(saved), /cancelled bill/)
  assert.equal(stockOf("p1"), 10)
})

test("cancelled bills stay in the history but not in totals, reports or the dashboard", () => {
  const [first] = store.addBills([bill(), bill({ items: [item({ quantity: 0.5 })] })])
  store.cancelBill(first._id)

  const page = store.getBills({ limit: 50 })
  assert.equal(page.total, 2)
  assert.equal(page.totalAmount, 50)
  assert.equal(page.overallAmount, 50)
  assert.equal(store.getBills().length, 2, "backups include cancelled bills")
  assert.equal(store.getBills({ excludeCancelled: true }).length, 1)
  assert.equal(store.getDashboardStats().bills, 1)
  assert.equal(store.getDashboardStats().recentBills.length, 1)
})

test("the sales summary has the last 7 days, without cancelled bills", () => {
  const sell = (billDate, quantity) => store.addBills([bill({ billDate, items: [item({ quantity })] })])[0]
  sell("2026-12-18", 1) // a day too early
  sell("2026-12-19", 1)
  sell("2026-12-25", 2)
  sell("2026-12-25", 0.5)
  store.cancelBill(sell("2026-12-25", 1)._id)
  sell("2026-12-26", 1) // tomorrow

  const days = store.getSalesSummary("2026-12-25")
  assert.equal(days.length, 7)
  assert.deepEqual(days[0], { date: "2026-12-19", bills: 1, total: 100 })
  assert.deepEqual(days[1], { date: "2026-12-20", bills: 0, total: 0 })
  assert.deepEqual(days[6], { date: "2026-12-25", bills: 2, total: 250 })
  assert.throws(() => store.getSalesSummary("2026-13-01"), /not valid/)
})

test("a client's last price ignores cancelled bills", () => {
  store.addBills([bill({ billDate: "2026-12-01", items: [item({ rate: 90 })] })])
  const [wrong] = store.addBills([bill({ items: [item({ rate: 5 })] })])
  store.cancelBill(wrong._id)
  assert.equal(store.getClientProduct({ clientId: "c1", productId: "p1" }).rate, 90)
})

test("one bill without enough stock stops the whole batch", () => {
  assert.throws(() => store.addBills([bill(), bill({ items: [item({ quantity: 9 })] })]), /Insufficient stock for p1/)
  assert.equal(stockOf("p1"), 10)
  assert.equal(store.getBills().length, 0)
})

test("editing a bill adjusts stock by the difference, and undoes everything on failure", () => {
  const [saved] = store.addBills([bill()])
  store.updateBill({ ...saved, items: [item({ quantity: 5 })] })
  assert.equal(stockOf("p1"), 5)
  assert.throws(() => store.updateBill({ ...saved, items: [item({ quantity: 11 })] }), /Insufficient stock/)
  assert.equal(stockOf("p1"), 5)
})

test("bonus items leave stock too, and unlimited products never change", () => {
  addProduct("free", { hasInfiniteQuantity: 1, quantity: 0 })
  store.addBills([bill({ items: [item(), item({ _id: "i2", isBonus: true, quantity: 1, total: 0 }), item({ _id: "i3", productId: "free" })] })])
  assert.equal(stockOf("p1"), 7)
  assert.equal(stockOf("free"), 0)
})

test("an item keeps the cost it had when it was sold", () => {
  db.prepare("UPDATE products SET purchasePrice = 60 WHERE _id = 'p1'").run()
  const [saved] = store.addBills([bill()])
  assert.equal(saved.items[0].purchasePrice, 60)

  db.prepare("UPDATE products SET purchasePrice = 80 WHERE _id = 'p1'").run()
  store.updateBill({ ...saved, items: [item({ quantity: 3 })] })
  assert.equal(store.getBill(saved._id).items[0].purchasePrice, 60)
})

test("selling at the purchase price is recorded, but the copies of older versions are removed once", () => {
  db.prepare("UPDATE products SET purchasePrice = 100 WHERE _id = 'p1'").run()
  createSchema(db)
  assert.equal(store.addBills([bill()])[0].items[0].purchasePrice, 100)

  db.prepare("DELETE FROM settings WHERE type = 'purchase-prices-checked'").run() // as before the update
  createSchema(db)
  assert.equal(store.addBills([bill()])[0].items[0].purchasePrice, 0)
})

test("search and date filters", () => {
  store.addBills([bill({ clientName: "Ali", billDate: "2026-12-01" }), bill({ clientName: "Sara" })])
  assert.equal(store.getBills({ search: "ali" }).length, 1)
  assert.deepEqual(store.getBills({ fromDate: "2026-12-24", toDate: "2026-12-24" }).map((row) => row.clientName), ["Sara"])
})

test("a database from an older version keeps its bills and gets the new column", () => {
  const old = new Database(":memory:")
  old.exec(`CREATE TABLE bills(_id TEXT PRIMARY KEY, billId INTEGER, clientId TEXT, clientName TEXT, clientAddress TEXT,
    fieldOfficerId TEXT, salesmanId TEXT, billDate TEXT, totalAmount REAL, items TEXT);
    INSERT INTO bills VALUES('7',7,'c1','Old','','','','2025-01-01',10,'[]')`)
  createSchema(old)
  createSchema(old) // every start runs it again
  const oldStore = createBillStore(old)
  assert.equal(oldStore.getBill("7").isCancelled, false)
  assert.equal(oldStore.addBills([bill()])[0].billId, 8)
  old.close()
})

test("backup and restore gives back the same data", () => {
  const [first] = store.addBills([bill(), bill({ billDate: "2026-01-01" })])
  store.cancelBill(first._id)
  const before = store.getBills()
  const backup = JSON.parse(JSON.stringify({
    products: db.prepare("SELECT * FROM products").all().map((row) => ({ ...row, hasInfiniteQuantity: row.hasInfiniteQuantity === 1 })),
    clients: [{ _id: "c1", clientName: "Client" }],
    bills: before,
    fieldOfficers: [],
    salesmen: [],
  }))

  importAllData(db, backup)
  assert.deepEqual(store.getBills(), before)
  assert.equal(stockOf("p1"), 8)
  assert.equal(store.addBills([bill()])[0].billId, 3)
})

test("a damaged backup changes nothing", () => {
  store.addBills([bill()])
  assert.throws(() => importAllData(db, { products: [] }), /missing/)
  assert.throws(() => importAllData(db, { products: [{ _id: "x", productName: "X" }, { _id: "x", productName: "X" }], clients: [], bills: [], fieldOfficers: [], salesmen: [] }), /twice/)
  assert.equal(store.getBills().length, 1)
  assert.equal(stockOf("p1"), 8)
})

test("amounts are calculated by the backend, and impossible bills are refused", () => {
  assert.equal(store.addBills([bill({ totalAmount: 1, items: [item({ total: 1 })] })])[0].totalAmount, 200)
  const [saved] = store.addBills([bill()])
  for (const changes of [{ items: [] }, { items: [item({ quantity: -500 })] }, { items: [item({ discount: 150 })] }, { billDate: "" }, { clientId: "" }]) {
    assert.throws(() => store.addBills([bill(changes)]), /Please|must be/)
    assert.throws(() => store.updateBill({ ...saved, ...changes }), /Please|must be/)
  }
  assert.equal(stockOf("p1"), 6)
})

test("a product that was unlimited when sold gets no stock back", () => {
  addProduct("u", { hasInfiniteQuantity: 1, quantity: 0 })
  const [saved] = store.addBills([bill({ items: [item({ productId: "u", quantity: 7 })] })])
  db.prepare("UPDATE products SET hasInfiniteQuantity = 0, quantity = 10 WHERE _id = 'u'").run()

  store.updateBill({ ...saved, billDate: "2026-12-25" })
  assert.equal(stockOf("u"), 10, "changing something else takes nothing")
  store.updateBill({ ...saved, items: [item({ productId: "u", quantity: 9 })] })
  assert.equal(stockOf("u"), 8, "only the 2 added ones are taken")
  store.cancelBill(saved._id)
  assert.equal(stockOf("u"), 10)
})

test("a bill saved before stock was remembered still returns all of it", () => {
  const [saved] = store.addBills([bill()])
  db.prepare("UPDATE bills SET stockTaken = NULL").run()
  store.updateBill({ ...saved, items: [item({ quantity: 1 })] })
  assert.equal(stockOf("p1"), 9)
  store.cancelBill(saved._id)
  assert.equal(stockOf("p1"), 10)
})

test("making a bill smaller needs the same permission as cancelling it", () => {
  const clerkStore = createBillStore(db, { canReduceBills: () => false })
  const [saved] = clerkStore.addBills([bill()])
  assert.throws(() => clerkStore.updateBill({ ...saved, items: [item({ quantity: 1 })] }), /only add/)
  assert.throws(() => clerkStore.updateBill({ ...saved, items: [item({ rate: 1 })] }), /only add/)
  assert.throws(() => clerkStore.updateBill({ ...saved, items: [item({ quantity: 1, rate: 500 })] }), /only add/)
  clerkStore.updateBill({ ...saved, clientName: "Other", items: [item({ quantity: 3 })] })
  assert.equal(store.getBill(saved._id).totalAmount, 300)
  assert.equal(stockOf("p1"), 7)
})

test("numbers continue after bills are cleared, and an imported key never blocks new bills", () => {
  store.addBills([bill(), bill()])
  store.keepBillNumber()
  importRecords(db, "bills", [{ _id: "4", billId: 1, billDate: "2026-01-01", items: [] }])
  const saved = store.addBills([bill(), bill()])
  assert.deepEqual(saved.map(({ billId }) => billId), [3, 4])
  assert.equal(store.getBill(saved[1]._id).billId, 4)
  assert.equal(store.getBill("4").billId, 1)
})

test("a wrong, empty or double file replaces nothing", () => {
  addProduct("p2")
  const clients = [{ _id: "c", clientName: "Client", clientNumber: "", clientAddress: "" }]
  const bills = [{ _id: "1", billId: 1, clientName: "Client", items: [] }]
  for (const [kind, file] of [
    ["products", clients], ["products", []], ["products", { products: [] }], ["products", null], ["products", [null]],
    ["clients", bills], ["bills", clients], ["salesmen", clients], ["products", [{ _id: "a", productName: "" }, { _id: "a", productName: "" }]],
  ]) assert.throws(() => importRecords(db, kind, file), /Nothing was changed/)
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM products").get().count, 2)
  assert.throws(() => importAllData(db, { products: [], clients: [], bills: [], fieldOfficers: [], salesmen: [] }), /empty/)
})

test("imported records without an ID each get their own", () => {
  importRecords(db, "products", [{ productName: "A" }, { productName: "B" }])
  const ids = db.prepare("SELECT _id AS id FROM products").all().map(({ id }) => id)
  assert.equal(new Set(ids).size, 2)
  assert.ok(ids.every((id) => id.length > 20))
})

test("purchase prices equal to the selling price are kept from new backups only", () => {
  const product = { _id: "a", productName: "A", productPrice: 50, purchasePrice: 50 }
  importRecords(db, "products", [product, { ...product, _id: "b", hasPurchasePrice: true }])
  assert.deepEqual(db.prepare("SELECT purchasePrice AS price FROM products ORDER BY _id").all().map(({ price }) => price), [0, 50])
})

test("items with missing values are completed when a bill is read", () => {
  importRecords(db, "bills", [{ _id: "1", billId: 1, items: [{ productName: "Old" }, null, { quantity: "2", rate: "10" }] }])
  db.prepare("INSERT INTO bills(_id,billId,items) VALUES('2',2,'[{}]'),('3',3,'null'),('4',4,'{broken')").run()
  assert.deepEqual(store.getBill("1").items.map(({ rate, total }) => [rate, total]), [[0, 0], [10, 20]])
  assert.equal(store.getBill("2").items[0].rate, 0)
  assert.deepEqual([store.getBill("3").items, store.getBill("4").items], [[], []])
})

test("the activity log says who did what to a bill", () => {
  let username = "ali"
  const activity = createActivityLog(db, () => username)
  const logged = createBillStore(db, { recordActivity: activity.record })
  const [saved] = logged.addBills([bill()])
  username = "sara"
  logged.updateBill({ ...saved, clientName: "Other", items: [item({ productName: "Syrup", quantity: 1 })] })
  logged.cancelBill(saved._id)
  assert.throws(() => logged.addBills([bill({ items: [item({ quantity: 99 })] })]))

  assert.deepEqual(activity.listForBill(saved._id).map((entry) => `${entry.username}: ${entry.description}`), [
    "ali: Created bill #1 for Client, total 200.00",
    "sara: Edited bill #1: client Client to Other, total 200.00 to 100.00, Syrup 2 to 1",
    "sara: Cancelled bill #1 for Other, total 100.00",
  ])
  const page = activity.list({ limit: 2 })
  assert.deepEqual([page.data.length, page.total, page.hasMore], [2, 3, true])
  activity.detachBills()
  assert.equal(activity.listForBill(saved._id).length, 0)
  assert.equal(activity.list().total, 3)
})

test("a backup is written before data is replaced, and only the newest are kept", async () => {
  const folder = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "billing-test-")), "backups")
  const backups = createSafetyBackups({ folder, readAllData: () => ({ products: [{ _id: "p1" }] }) })
  for (let i = 0; i < 22; i += 1) {
    assert.equal(backups.saveBefore("import", () => i), i)
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
  const files = fs.readdirSync(folder)
  assert.equal(files.length, 20)
  assert.throws(() => backups.saveBefore("import", () => { throw new Error("Refused") }), /Refused/)
  assert.deepEqual(fs.readdirSync(folder), files, "a refused import does not push out an older backup")
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(folder, files[0]), "utf8")).products, [{ _id: "p1" }])
  fs.rmSync(path.dirname(folder), { recursive: true })
})
