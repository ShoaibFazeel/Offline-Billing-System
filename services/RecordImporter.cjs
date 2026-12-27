const { randomUUID } = require("crypto")
const { ensureItemsHaveIds } = require("./BillStore.cjs")
const { completeItems, toNumber } = require("./billRules.cjs")
const { toBillDate, toIsoDate } = require("./billDates.cjs")
const { createSettingsStore } = require("./SettingsStore.cjs")

const text = (value) => (value === null || value === undefined ? "" : String(value))

const readPerson = (person) => ({ name: text(person.name), phoneNumber: text(person.phoneNumber) })

/**
 * Every kind of record that can be imported. identify tells it from the other kinds, so that the
 * wrong file is refused before anything is replaced.
 */
const KINDS = {
  products: {
    table: "products",
    label: "products",
    identify: (record) => "productName" in record,
    read: (product) => ({
      productName: text(product.productName),
      productPrice: toNumber(product.productPrice),
      purchasePrice: readPurchasePrice(product),
      quantity: toNumber(product.quantity),
      hasInfiniteQuantity: product.hasInfiniteQuantity === false ? 0 : 1,
      companyName: text(product.companyName),
      containerSize: text(product.containerSize),
      batchNumber: text(product.batchNumber),
      codeNumber: text(product.codeNumber),
    }),
  },
  clients: {
    table: "clients",
    label: "clients",
    identify: (record) => "clientName" in record && !("items" in record),
    read: (client) => ({
      clientName: text(client.clientName),
      clientNumber: text(client.clientNumber),
      clientAddress: text(client.clientAddress),
      isFiler: client.isFiler ? 1 : 0,
      ntnNumber: text(client.ntnNumber),
    }),
  },
  fieldOfficers: { table: "field_officers", label: "field officers", identify: (record) => "name" in record, read: readPerson },
  salesmen: { table: "salesmen", label: "salesmen", identify: (record) => "name" in record, read: readPerson },
  bills: {
    table: "bills",
    label: "bills",
    identify: (record) => Array.isArray(record.items) && ("billId" in record || "billDate" in record),
    read: (bill) => ({
      billId: toNumber(bill.billId) || null,
      clientId: text(bill.clientId),
      clientName: text(bill.clientName),
      clientAddress: text(bill.clientAddress),
      fieldOfficerId: text(bill.fieldOfficerId),
      salesmanId: text(bill.salesmanId),
      billDate: toBillDate(bill.billDate),
      totalAmount: toNumber(bill.totalAmount),
      items: JSON.stringify(ensureItemsHaveIds(completeItems(bill.items))),
      isCancelled: bill.isCancelled ? 1 : 0,
      stockTaken: bill.stockTaken && typeof bill.stockTaken === "object" ? JSON.stringify(bill.stockTaken) : null,
    }),
  },
}

/** Backups of versions up to 1.1.2 hold a copy of the selling price where nobody entered a purchase price */
function readPurchasePrice(product) {
  const purchasePrice = toNumber(product.purchasePrice)
  return purchasePrice === toNumber(product.productPrice) && !product.hasPurchasePrice ? 0 : purchasePrice
}

/** The rows to store, or an error for the user when the file is not a list of this kind */
function readRecords(kind, records) {
  const { label, identify, read } = KINDS[kind]
  if (!Array.isArray(records)) throw new Error(`This file does not contain a list of ${label}. Nothing was changed.`)
  const ids = new Set()
  return records.map((record) => {
    if (!record || typeof record !== "object" || !identify(record)) {
      throw new Error(`This file does not contain ${label}. Nothing was changed.`)
    }
    const row = { _id: text(record._id || (kind === "bills" ? record.billId : "")) || randomUUID(), ...read(record) }
    if (ids.has(row._id)) throw new Error(`This file has the same record twice (${row._id}). Nothing was changed.`)
    ids.add(row._id)
    return row
  })
}

function replaceRows(db, kind, rows) {
  const { table } = KINDS[kind]
  db.prepare(`DELETE FROM ${table}`).run()
  if (rows.length === 0) return
  const columns = Object.keys(rows[0])
  const insert = db.prepare(`INSERT INTO ${table}(${columns}) VALUES(${columns.map((column) => `@${column}`)})`)
  for (const row of rows) insert.run(row)
}

/** Replace all records of one kind. Returns how many there are now. */
function importRecords(db, kind, records) {
  const rows = readRecords(kind, records)
  if (rows.length === 0) throw new Error("This file is empty. Nothing was changed.")
  db.transaction(() => replaceRows(db, kind, rows))()
  return rows.length
}

/** Replace everything with a full backup. Users, roles and bill designs are not part of one. */
function importAllData(db, data) {
  const kinds = Object.keys(KINDS)
  if (!data || typeof data !== "object" || kinds.some((kind) => !Array.isArray(data[kind]))) {
    throw new Error("This file is not a full backup: one or more kinds of records are missing. Nothing was changed.")
  }
  if (kinds.every((kind) => data[kind].length === 0)) throw new Error("This backup is empty. Nothing was changed.")
  if (data.clientProducts !== undefined && !Array.isArray(data.clientProducts)) {
    throw new Error("Backup collection 'clientProducts' must be an array")
  }
  for (const key of ["companyInfo", "appConfig"]) {
    if (data[key] !== undefined && (!data[key] || typeof data[key] !== "object" || Array.isArray(data[key]))) {
      throw new Error(`Backup ${key} is invalid`)
    }
  }

  const rowsByKind = Object.fromEntries(kinds.map((kind) => [kind, readRecords(kind, data[kind])]))
  db.transaction(() => {
    for (const kind of kinds) replaceRows(db, kind, rowsByKind[kind])

    db.prepare("DELETE FROM client_products").run()
    const insertHistory = db.prepare(
      `INSERT OR REPLACE INTO client_products(_id,clientId,productId,rate,discount,extraDiscount,lastUsed)
       VALUES(@_id,@clientId,@productId,@rate,@discount,@extraDiscount,@lastUsed)`
    )
    for (const history of data.clientProducts || getClientPrices(rowsByKind.bills)) {
      insertHistory.run({
        _id: text(history._id) || randomUUID(),
        clientId: text(history.clientId),
        productId: text(history.productId),
        rate: toNumber(history.rate),
        discount: toNumber(history.discount),
        extraDiscount: toNumber(history.extraDiscount),
        lastUsed: toIsoDate(history.lastUsed),
      })
    }

    const settings = createSettingsStore(db)
    if (data.companyInfo !== undefined) settings.saveCompanyInfo(data.companyInfo)
    if (data.appConfig !== undefined) settings.saveAppConfig(data.appConfig)
  })()
}

/** What each client paid for each product, oldest first so that the latest price is kept */
function getClientPrices(bills) {
  return bills
    .filter((bill) => bill.clientId && !bill.isCancelled)
    .sort((a, b) => a.billDate.localeCompare(b.billDate))
    .flatMap((bill) =>
      JSON.parse(bill.items)
        .filter((item) => item.productId && !item.isBonus)
        .map(({ productId, rate, discount, extraDiscount }) => ({
          clientId: bill.clientId, productId, rate, discount, extraDiscount, lastUsed: bill.billDate,
        }))
    )
}

module.exports = { KINDS, importRecords, importAllData }
