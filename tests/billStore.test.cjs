const { test, beforeEach, afterEach } = require("node:test")
const assert = require("node:assert/strict")
const Database = require("better-sqlite3")
const { createBillStore, createSchema } = require("../services/BillStore.cjs")
const { importAllData } = require("../services/JsonBackupImporter.cjs")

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
  const [first] = store.addBills([bill(), bill({ totalAmount: 50 })])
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

test("a purchase price copied from the selling price counts as not entered", () => {
  db.prepare("UPDATE products SET purchasePrice = 100 WHERE _id = 'p1'").run()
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
  assert.equal(oldStore.addBills([bill({ items: [] })])[0].billId, 8)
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
  assert.throws(() => importAllData(db, { products: [{ _id: "x" }, { _id: "x" }], clients: [], bills: [], fieldOfficers: [], salesmen: [] }))
  assert.equal(store.getBills().length, 1)
  assert.equal(stockOf("p1"), 8)
})
