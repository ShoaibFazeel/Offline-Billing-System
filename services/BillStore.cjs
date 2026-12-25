const { randomUUID } = require("crypto")
const { toIsoDate, toBillDate, getBillCalendarDate } = require("./billDates.cjs")
const { calculateBillTotal, calculateItemTotal, completeItems, findBillProblem } = require("./billRules.cjs")

function generateId() {
  return randomUUID()
}

function ensureItemsHaveIds(items) {
  if (!Array.isArray(items)) return []
  return items.map((item) => ({ ...item, _id: item._id || `item_${generateId()}` }))
}

/** Create all tables and indexes, and add columns that older databases don't have yet */
function createSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      _id TEXT PRIMARY KEY,
      productName TEXT NOT NULL,
      productPrice REAL DEFAULT 0,
      purchasePrice REAL DEFAULT 0,
      quantity INTEGER DEFAULT 0,
      hasInfiniteQuantity INTEGER DEFAULT 1,
      companyName TEXT DEFAULT '',
      containerSize TEXT DEFAULT '',
      batchNumber TEXT DEFAULT '',
      codeNumber TEXT DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_products_name ON products(productName);

    CREATE TABLE IF NOT EXISTS clients (
      _id TEXT PRIMARY KEY,
      clientName TEXT NOT NULL,
      clientNumber TEXT DEFAULT '',
      clientAddress TEXT DEFAULT '',
      isFiler INTEGER DEFAULT 0,
      ntnNumber TEXT DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(clientName);

    CREATE TABLE IF NOT EXISTS field_officers (
      _id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phoneNumber TEXT DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_fo_name ON field_officers(name);

    CREATE TABLE IF NOT EXISTS salesmen (
      _id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phoneNumber TEXT DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_sm_name ON salesmen(name);

    CREATE TABLE IF NOT EXISTS bills (
      _id TEXT PRIMARY KEY,
      billId INTEGER,
      clientId TEXT DEFAULT '',
      clientName TEXT DEFAULT '',
      clientAddress TEXT DEFAULT '',
      fieldOfficerId TEXT DEFAULT '',
      salesmanId TEXT DEFAULT '',
      billDate TEXT DEFAULT '',
      totalAmount REAL DEFAULT 0,
      items TEXT DEFAULT '[]',
      isCancelled INTEGER DEFAULT 0,
      stockTaken TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_bills_date ON bills(billDate);
    CREATE INDEX IF NOT EXISTS idx_bills_client ON bills(clientId);
    CREATE INDEX IF NOT EXISTS idx_bills_id ON bills(billId);

    CREATE TABLE IF NOT EXISTS client_products (
      _id TEXT PRIMARY KEY,
      clientId TEXT NOT NULL,
      productId TEXT NOT NULL,
      rate REAL DEFAULT 0,
      discount REAL DEFAULT 0,
      extraDiscount REAL DEFAULT 0,
      lastUsed TEXT DEFAULT ''
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_cp_unique ON client_products(clientId, productId);

    CREATE TABLE IF NOT EXISTS settings (
      type TEXT PRIMARY KEY,
      data TEXT DEFAULT '{}'
    );
  `)

  addMissingColumn(db, "products", "batchNumber", "TEXT DEFAULT ''")
  addMissingColumn(db, "products", "codeNumber", "TEXT DEFAULT ''")
  addMissingColumn(db, "bills", "isCancelled", "INTEGER DEFAULT 0")
  addMissingColumn(db, "bills", "stockTaken", "TEXT")
  removeCopiedPurchasePrices(db)
}

/**
 * Versions up to 1.1.2 had no field for the purchase price and stored a copy of the selling price.
 * Done once, so that a purchase price entered later may be equal to the selling price.
 */
function removeCopiedPurchasePrices(db) {
  const isFirstRun = db.prepare("INSERT OR IGNORE INTO settings(type,data) VALUES('purchase-prices-checked','{}')").run().changes === 1
  if (isFirstRun) db.prepare("UPDATE products SET purchasePrice = 0 WHERE purchasePrice = productPrice").run()
}

function addMissingColumn(db, table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all()
  if (!columns.some(({ name }) => name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
}

/** null when it is missing or damaged, which keeps the rest of a bill readable */
function parseJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/** The quantity of each product, bonus items included */
function countProducts(items) {
  const quantities = new Map()
  for (const { productId, quantity } of items) {
    if (productId) quantities.set(productId, (quantities.get(productId) || 0) + quantity)
  }
  return quantities
}

/** Parse a bill row: inflate items JSON and fix boolean/number fields */
function parseBill(row) {
  if (!row) return null
  return {
    ...row,
    billDate: getBillCalendarDate(row.billDate),
    items: completeItems(parseJson(row.items)),
    stockTaken: parseJson(row.stockTaken),
    totalAmount: Number(row.totalAmount || 0),
    isCancelled: Boolean(row.isCancelled),
  }
}

/**
 * Everything that saves, changes or looks up bills, together with the stock they use.
 * recordActivity(description, billKey) is told about each change. canReduceBills says whether the
 * current user may make a saved bill smaller, which does the same as cancelling part of it.
 */
function createBillStore(db, { recordActivity = () => {}, canReduceBills = () => true } = {}) {
  const run = (sql, params = []) => db.prepare(sql).run(...params)
  const queryAll = (sql, params = []) => db.prepare(sql).all(...params)
  const queryOne = (sql, params = []) => db.prepare(sql).get(...params) || null

  const findBill = (id) => parseBill(queryOne("SELECT * FROM bills WHERE _id = ?", [id]))

  /**
   * Take the stock for the new items out, or return what is no longer needed. A bill remembers how
   * much it took of each product, so a product that was unlimited at the time of sale never gets
   * back stock it did not give. Throws when there is not enough, which rolls the transaction back.
   */
  function moveStock(newItems, originalBill) {
    const before = countProducts(originalBill?.items || [])
    const after = countProducts(newItems)
    // Older bills did not remember it: they took everything
    const takenBefore = originalBill ? originalBill.stockTaken || Object.fromEntries(before) : {}
    const taken = {}

    for (const productId of new Set([...before.keys(), ...after.keys()])) {
      const product = queryOne("SELECT * FROM products WHERE _id = ?", [productId])
      if (!product || product.hasInfiniteQuantity === 1) continue

      const quantityBefore = takenBefore[productId] || 0
      const quantity = Math.max(0, quantityBefore + (after.get(productId) || 0) - (before.get(productId) || 0))
      const required = quantity - quantityBefore
      const available = Number(product.quantity)
      if (required > 0 && required > available) {
        throw new Error(`Insufficient stock for ${product.productName}. Available: ${available}, Required: ${required}`)
      }
      run("UPDATE products SET quantity = ? WHERE _id = ?", [available - required, productId])
      taken[productId] = quantity
    }
    return JSON.stringify(taken)
  }

  /** The bill as it will be stored. Its amounts are calculated here, whatever the screen sent. */
  function checkBill(bill) {
    const checked = { ...bill, billDate: getBillCalendarDate(toBillDate(bill?.billDate)) }
    const problem = findBillProblem(checked)
    if (problem) throw new Error(problem)
    const items = completeItems(ensureItemsHaveIds(bill.items)).map((item) => ({ ...item, total: calculateItemTotal(item) }))
    return { ...checked, items, totalAmount: calculateBillTotal(items) }
  }

  /** Keep each item's cost as it was when sold, so later price changes don't alter past profit */
  function addPurchasePrices(items, originalItems = []) {
    return items.map((item) => {
      const original = originalItems.find((candidate) => candidate._id === item._id && candidate.productId === item.productId)
      if (original?.purchasePrice) return { ...item, purchasePrice: original.purchasePrice }
      const product = queryOne("SELECT purchasePrice FROM products WHERE _id = ?", [item.productId])
      return { ...item, purchasePrice: Number(product?.purchasePrice) || 0 }
    })
  }

  function rememberClientPrices(bill) {
    for (const item of bill.items) {
      if (item.isBonus || !item.productId) continue
      run(
        `INSERT INTO client_products(_id,clientId,productId,rate,discount,extraDiscount,lastUsed) VALUES(?,?,?,?,?,?,?)
         ON CONFLICT(clientId, productId) DO UPDATE SET
           rate = excluded.rate, discount = excluded.discount, extraDiscount = excluded.extraDiscount, lastUsed = excluded.lastUsed`,
        [generateId(), bill.clientId || "", item.productId, item.rate || 0, item.discount || 0, item.extraDiscount || 0, toIsoDate(new Date())]
      )
    }
  }

  /** The highest number ever used. Cancelled bills stay in the table and count too. */
  function getLastBillNumber() {
    const highest = Number(queryOne("SELECT MAX(CAST(billId AS INTEGER)) AS maxId FROM bills")?.maxId || 0)
    return Math.max(highest, Number(queryOne("SELECT data FROM settings WHERE type = 'last-bill-number'")?.data || 0))
  }

  /** Call before bills are deleted or replaced, so that no invoice number is given out twice */
  function keepBillNumber() {
    run("INSERT OR REPLACE INTO settings(type,data) VALUES('last-bill-number',?)", [String(getLastBillNumber())])
  }

  function insertBill(input) {
    const bill = checkBill(input)
    const billId = getLastBillNumber() + 1
    // An imported bill can have this number as its key
    const _id = findBill(String(billId)) ? generateId() : String(billId)
    const items = addPurchasePrices(bill.items)

    run(
      "INSERT INTO bills(_id,billId,clientId,clientName,clientAddress,fieldOfficerId,salesmanId,billDate,totalAmount,items,stockTaken) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
      [
        _id,
        billId,
        bill.clientId,
        bill.clientName || "",
        bill.clientAddress || "",
        bill.fieldOfficerId || "",
        bill.salesmanId || "",
        bill.billDate,
        bill.totalAmount,
        JSON.stringify(items),
        moveStock(items),
      ]
    )
    rememberClientPrices({ ...bill, items })
    recordActivity(`Created bill #${billId} for ${bill.clientName}, total ${bill.totalAmount.toFixed(2)}`, _id)
    return findBill(_id)
  }

  function addBills(bills) {
    if (!Array.isArray(bills) || bills.length === 0) throw new Error("No bills provided to save")
    return db.transaction(() => bills.map(insertBill))()
  }

  function updateBill(input) {
    db.transaction(() => {
      const originalBill = findBill(input?._id)
      if (!originalBill) throw new Error("This bill does not exist")
      if (originalBill.isCancelled) throw new Error("A cancelled bill cannot be changed")

      const bill = checkBill(input)
      if (isSmaller(bill, originalBill) && !canReduceBills()) {
        throw new Error("Your role can only add to a saved bill. To lower it, ask someone who may cancel invoices.")
      }

      const items = addPurchasePrices(bill.items, originalBill.items)
      run(
        "UPDATE bills SET clientId=?,clientName=?,clientAddress=?,fieldOfficerId=?,salesmanId=?,billDate=?,totalAmount=?,items=?,stockTaken=? WHERE _id=?",
        [
          bill.clientId,
          bill.clientName || "",
          bill.clientAddress || "",
          bill.fieldOfficerId || "",
          bill.salesmanId || "",
          bill.billDate,
          bill.totalAmount,
          JSON.stringify(items),
          moveStock(items, originalBill),
          originalBill._id,
        ]
      )
      rememberClientPrices({ ...bill, items })
      recordActivity(`Edited bill #${originalBill.billId}: ${describeChanges(originalBill, bill)}`, originalBill._id)
    })()
  }

  /** Return the stock and leave the bill, with its number, on record */
  function cancelBill(id) {
    db.transaction(() => {
      const bill = findBill(id)
      if (!bill) throw new Error("Bill not found")
      if (bill.isCancelled) throw new Error("Bill is already cancelled")
      moveStock([], bill)
      run("UPDATE bills SET isCancelled = 1 WHERE _id = ?", [id])
      recordActivity(`Cancelled bill #${bill.billId} for ${bill.clientName}, total ${bill.totalAmount.toFixed(2)}`, id)
    })()
  }

  function getBill(id) {
    const bill = findBill(id)
    // Older bills were saved without these details, so take them from the inventory
    for (const item of bill?.items || []) {
      const product = queryOne("SELECT companyName, containerSize, batchNumber, codeNumber FROM products WHERE _id = ?", [item.productId])
      for (const field of ["companyName", "containerSize", "batchNumber", "codeNumber"]) {
        item[field] = item[field] || product?.[field] || ""
      }
    }
    return bill
  }

  /** All matching bills, or with a limit one page of them plus totals. Totals never count cancelled bills. */
  function getBills({ search = "", limit = 0, offset = 0, fromDate = "", toDate = "", excludeCancelled = false } = {}) {
    const calendarDate = "CASE WHEN length(billDate) = 10 THEN DATE(billDate) ELSE DATE(billDate, 'localtime') END"
    const conditions = []
    const params = []
    if (search) {
      conditions.push("(clientName LIKE ? OR CAST(billId AS TEXT) LIKE ?)")
      params.push(`%${search}%`, `%${search}%`)
    }
    if (fromDate) {
      conditions.push(`${calendarDate} >= ?`)
      params.push(fromDate)
    }
    if (toDate) {
      conditions.push(`${calendarDate} <= ?`)
      params.push(toDate)
    }
    if (excludeCancelled) conditions.push("isCancelled = 0")

    const fromWhere = `FROM bills${conditions.length ? ` WHERE ${conditions.join(" AND ")}` : ""}`
    const selectBills = `SELECT * ${fromWhere} ORDER BY billDate DESC, CAST(billId AS INTEGER) DESC`
    if (!(limit > 0)) return queryAll(selectBills, params).map(parseBill)

    const sumActive = "SELECT COALESCE(SUM(CASE WHEN isCancelled = 1 THEN 0 ELSE totalAmount END), 0) AS amount"
    const total = Number(queryOne(`SELECT COUNT(*) AS count ${fromWhere}`, params).count)
    return {
      data: queryAll(`${selectBills} LIMIT ? OFFSET ?`, [...params, limit, offset]).map(parseBill),
      total,
      hasMore: offset + limit < total,
      offset,
      limit,
      totalAmount: Number(queryOne(`${sumActive} ${fromWhere}`, params).amount),
      // All bills, whatever the search and date filters are
      overallAmount: Number(queryOne(`${sumActive} FROM bills`).amount),
    }
  }

  function getLatestBill() {
    return parseBill(queryOne("SELECT * FROM bills WHERE billId IS NOT NULL ORDER BY CAST(billId AS INTEGER) DESC LIMIT 1"))
  }

  /** What the client was last given for a product. excludeBillId skips the bill being edited. */
  function getClientProduct({ clientId, productId, excludeBillId = "" }) {
    const lastItem = queryOne(
      `SELECT item.value AS data
       FROM bills, json_each(CASE WHEN json_valid(bills.items) THEN bills.items ELSE '[]' END) AS item
       WHERE bills.clientId = ? AND bills._id <> ? AND bills.isCancelled = 0
         AND json_extract(item.value, '$.productId') = ?
         AND NOT COALESCE(json_extract(item.value, '$.isBonus'), 0)
       ORDER BY bills.billDate DESC, bills.billId DESC
       LIMIT 1`,
      [clientId, excludeBillId, productId]
    )
    if (lastItem) {
      const { rate, discount, extraDiscount, quantity } = JSON.parse(lastItem.data)
      return {
        rate: Number(rate) || 0,
        discount: Number(discount) || 0,
        extraDiscount: Number(extraDiscount) || 0,
        quantity: Number(quantity) || 0,
      }
    }

    // No bill left to look at: use the stored price history, which has no quantity
    const row = queryOne("SELECT * FROM client_products WHERE clientId=? AND productId=?", [clientId, productId])
    if (!row) return null
    return { ...row, rate: Number(row.rate), discount: Number(row.discount), extraDiscount: Number(row.extraDiscount) }
  }

  function getDashboardStats() {
    const count = (table) => Number(queryOne(`SELECT COUNT(*) AS count FROM ${table}`).count)
    return {
      products: count("products"),
      clients: count("clients"),
      bills: count("bills WHERE isCancelled = 0"),
      recentBills: queryAll(
        "SELECT * FROM bills WHERE isCancelled = 0 ORDER BY billDate DESC, CAST(billId AS INTEGER) DESC LIMIT 5"
      ).map(parseBill),
    }
  }

  return { addBills, updateBill, cancelBill, keepBillNumber, getBill, getBills, getLatestBill, getClientProduct, getDashboardStats }
}

function isSmaller(bill, originalBill) {
  const quantities = countProducts(bill.items)
  return (
    bill.totalAmount < originalBill.totalAmount ||
    [...countProducts(originalBill.items)].some(([productId, quantity]) => (quantities.get(productId) || 0) < quantity)
  )
}

/** For the activity log, such as "total 500.00 to 300.00, Syrup 5 to 3" */
function describeChanges(before, after) {
  const names = new Map([...before.items, ...after.items].map((item) => [item.productId, item.productName]))
  const [quantitiesBefore, quantitiesAfter] = [countProducts(before.items), countProducts(after.items)]
  const values = [
    ["client", before.clientName, after.clientName],
    ["date", before.billDate || "none", after.billDate],
    ["total", before.totalAmount.toFixed(2), after.totalAmount.toFixed(2)],
    ...[...names].map(([productId, name]) => [name, quantitiesBefore.get(productId) || 0, quantitiesAfter.get(productId) || 0]),
  ]
  const changes = values.filter(([, from, to]) => from !== to).map(([name, from, to]) => `${name} ${from} to ${to}`)
  return changes.join(", ") || "no change to client, date, total or quantities"
}

module.exports = { createBillStore, createSchema, ensureItemsHaveIds, generateId }
