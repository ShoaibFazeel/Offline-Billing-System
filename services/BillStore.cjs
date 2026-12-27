const { randomUUID } = require("crypto")
const { toIsoDate, toBillDate, getBillCalendarDate } = require("./billDates.cjs")
const { calculateBillTotal, calculateItemTotal, completeItems, findBillProblem, isCalendarDate, roundMoney } = require("./billRules.cjs")
const { createQueries } = require("./Database.cjs")
const { createSettingsStore } = require("./SettingsStore.cjs")

const LAST_BILL_NUMBER = "last-bill-number"
/** The day of a bill in SQL. Old bills can have a time too. */
const CALENDAR_DATE = "CASE WHEN length(billDate) = 10 THEN DATE(billDate) ELSE DATE(billDate, 'localtime') END"
// Older bills were saved without these details
const PRODUCT_DETAILS = ["companyName", "containerSize", "batchNumber", "codeNumber"]

function ensureItemsHaveIds(items) {
  if (!Array.isArray(items)) return []
  return items.map((item) => ({ ...item, _id: item._id || `item_${randomUUID()}` }))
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
  const { run, queryAll, queryOne, insertRow, updateRow } = createQueries(db)
  const settings = createSettingsStore(db)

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
        [randomUUID(), bill.clientId || "", item.productId, item.rate || 0, item.discount || 0, item.extraDiscount || 0, toIsoDate(new Date())]
      )
    }
  }

  /** The highest number ever used. Cancelled bills stay in the table and count too. */
  function getLastBillNumber() {
    const highest = Number(queryOne("SELECT MAX(CAST(billId AS INTEGER)) AS maxId FROM bills")?.maxId || 0)
    return Math.max(highest, Number(settings.read(LAST_BILL_NUMBER) || 0))
  }

  /** Call before bills are deleted or replaced, so that no invoice number is given out twice */
  const keepBillNumber = () => settings.save(LAST_BILL_NUMBER, getLastBillNumber())

  /** Only after all bills are deleted: the next one gets number 1 */
  const restartBillNumbers = () => settings.remove(LAST_BILL_NUMBER)

  /** The values of a checked bill that a new and a changed bill store in the same way */
  const toBillRow = (bill, items, originalBill) => ({
    clientId: bill.clientId,
    clientName: bill.clientName || "",
    clientAddress: bill.clientAddress || "",
    fieldOfficerId: bill.fieldOfficerId || "",
    salesmanId: bill.salesmanId || "",
    billDate: bill.billDate,
    totalAmount: bill.totalAmount,
    items: JSON.stringify(items),
    stockTaken: moveStock(items, originalBill),
  })

  function insertBill(input) {
    const bill = checkBill(input)
    const billId = getLastBillNumber() + 1
    // An imported bill can have this number as its key
    const _id = findBill(String(billId)) ? randomUUID() : String(billId)
    const items = addPurchasePrices(bill.items)

    insertRow("bills", { _id, billId, ...toBillRow(bill, items) })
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
      updateRow("bills", originalBill._id, toBillRow(bill, items, originalBill))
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
    for (const item of bill?.items || []) {
      const product = queryOne(`SELECT ${PRODUCT_DETAILS} FROM products WHERE _id = ?`, [item.productId])
      for (const field of PRODUCT_DETAILS) item[field] = item[field] || product?.[field] || ""
    }
    return bill
  }

  /** All matching bills, or with a limit one page of them plus totals. Totals never count cancelled bills. */
  function getBills({ search = "", limit = 0, offset = 0, fromDate = "", toDate = "", excludeCancelled = false } = {}) {
    const conditions = []
    const params = []
    if (search) {
      conditions.push("(clientName LIKE ? OR CAST(billId AS TEXT) LIKE ?)")
      params.push(`%${search}%`, `%${search}%`)
    }
    if (fromDate) {
      conditions.push(`${CALENDAR_DATE} >= ?`)
      params.push(fromDate)
    }
    if (toDate) {
      conditions.push(`${CALENDAR_DATE} <= ?`)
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

  /** The sales of each of the last 7 days, the oldest first. today is a date like 2026-12-25. */
  function getSalesSummary(today) {
    if (!isCalendarDate(today)) throw new Error("The date is not valid")
    const days = Array.from({ length: 7 }, (_day, index) => {
      const date = new Date(`${today}T00:00:00Z`)
      date.setUTCDate(date.getUTCDate() - 6 + index)
      return date.toISOString().slice(0, 10)
    })
    const rows = queryAll(
      `SELECT ${CALENDAR_DATE} AS date, COUNT(*) AS bills, SUM(totalAmount) AS total FROM bills
       WHERE isCancelled = 0 AND ${CALENDAR_DATE} BETWEEN ? AND ? GROUP BY 1`,
      [days[0], today]
    )
    const byDate = new Map(rows.map((row) => [row.date, row]))
    return days.map((date) => ({ date, bills: byDate.get(date)?.bills || 0, total: roundMoney(byDate.get(date)?.total || 0) }))
  }

  return {
    addBills, updateBill, cancelBill, getBill, getBills, getLatestBill, getClientProduct, getDashboardStats, getSalesSummary,
    keepBillNumber, restartBillNumbers,
  }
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

module.exports = { createBillStore, ensureItemsHaveIds }
