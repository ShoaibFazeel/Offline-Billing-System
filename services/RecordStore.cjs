const { randomUUID } = require("crypto")
const { createQueries } = require("./Database.cjs")

const readPerson = (person) => ({ name: person.name || "", phoneNumber: person.phoneNumber || "" })

const readClient = (client) => ({
  clientName: client.clientName || "",
  clientNumber: client.clientNumber || "",
  clientAddress: client.clientAddress || "",
  isFiler: client.isFiler ? 1 : 0,
  ntnNumber: client.ntnNumber || "",
})

const parseClient = (row) => ({ ...row, isFiler: row.isFiler === 1 })

const parseProduct = (row) => ({
  ...row,
  productPrice: Number(row.productPrice || 0),
  purchasePrice: Number(row.purchasePrice || 0),
  quantity: Number(row.quantity || 0),
  hasInfiniteQuantity: row.hasInfiniteQuantity === 1,
})

function readAmount(value, label) {
  const amount = Number(value || 0)
  if (!Number.isFinite(amount) || amount < 0) throw new Error(`The ${label} cannot be negative`)
  return amount
}

const describeStock = (product) => (product.hasInfiniteQuantity ? "unlimited" : String(product.quantity))

/**
 * Products, clients, field officers and salesmen.
 * recordActivity(description) is told about each delete and each change of a product.
 * canSetPurchasePrice says whether the current user may enter purchase prices.
 */
function createRecordStore(db, { recordActivity = () => {}, canSetPurchasePrice = () => true } = {}) {
  const { run, queryAll, queryOne, insertRow, updateRow } = createQueries(db)

  /** All rows, or with a limit one page of them plus the total */
  function queryPage({ table, where = "", params = [], orderBy, parse, limit = 0, offset = 0 }) {
    const select = `SELECT * FROM ${table} ${where} ORDER BY ${orderBy}`
    if (!(limit > 0)) return queryAll(select, params).map(parse)
    const { total } = queryOne(`SELECT COUNT(*) AS total FROM ${table} ${where}`, params)
    const data = queryAll(`${select} LIMIT ? OFFSET ?`, [...params, limit, offset]).map(parse)
    return { data, total, hasMore: offset + limit < total, offset, limit }
  }

  /**
   * What every kind of record can do. read makes the values to store from what a screen sent, and
   * parse makes a record for the screens from a row.
   */
  function createTable({ table, label, nameColumn, searchColumns, read, parse = (row) => row }) {
    const get = (id) => {
      const row = queryOne(`SELECT * FROM ${table} WHERE _id = ?`, [id])
      return row && parse(row)
    }

    const list = ({ search = "", limit, offset } = {}) =>
      queryPage({
        table,
        where: search ? `WHERE ${searchColumns.map((column) => `${column} LIKE ?`).join(" OR ")}` : "",
        params: search ? searchColumns.map(() => `%${search}%`) : [],
        orderBy: nameColumn,
        parse,
        limit,
        offset,
      })

    function add(input) {
      const _id = input._id || randomUUID()
      insertRow(table, { _id, ...read(input) })
      return get(_id)
    }

    const update = (input) => updateRow(table, input._id, read(input))

    function remove(id) {
      const record = get(id)
      if (!record) return
      run(`DELETE FROM ${table} WHERE _id = ?`, [id])
      recordActivity(`Deleted ${label} ${record[nameColumn]}`)
    }

    return { list, get, add, update, remove }
  }

  /** The values to store for a product from the form, or an error for the user */
  function readProduct(product) {
    const productName = String(product?.productName ?? "").trim()
    if (!productName) throw new Error("Please enter a product name")
    return {
      productName,
      productPrice: readAmount(product.productPrice, "price"),
      // Left out for other users: the stored one stays
      ...(canSetPurchasePrice() && { purchasePrice: readAmount(product.purchasePrice, "purchase price") }),
      quantity: readAmount(product.quantity, "quantity"),
      hasInfiniteQuantity: product.hasInfiniteQuantity === false ? 0 : 1,
      companyName: product.companyName || "",
      containerSize: product.containerSize || "",
      batchNumber: product.batchNumber || "",
      codeNumber: product.codeNumber || "",
    }
  }

  function createProducts() {
    const table = createTable({
      table: "products",
      label: "product",
      nameColumn: "productName",
      searchColumns: ["productName", "companyName", "codeNumber"],
      read: readProduct,
      parse: parseProduct,
    })

    function add(input) {
      const product = table.add(input)
      recordActivity(`Added product ${product.productName}, price ${product.productPrice.toFixed(2)}, stock ${describeStock(product)}`)
      return product
    }

    function update(input) {
      const before = table.get(input._id)
      if (!before) throw new Error("This product does not exist")
      table.update(input)
      const after = table.get(input._id)
      const changes = [
        ["name", before.productName, after.productName],
        ["price", before.productPrice.toFixed(2), after.productPrice.toFixed(2)],
        ["stock", describeStock(before), describeStock(after)],
      ].filter(([, from, to]) => from !== to).map(([name, from, to]) => `${name} ${from} to ${to}`)
      recordActivity(`Changed product ${before.productName}${changes.length ? `: ${changes.join(", ")}` : ""}`)
    }

    /** Products with limited stock that have this many or fewer left, the lowest first */
    const listLowStock = ({ threshold = 50, limit, offset } = {}) =>
      queryPage({
        table: "products",
        where: "WHERE hasInfiniteQuantity = 0 AND quantity <= ?",
        params: [threshold],
        orderBy: "quantity, productName",
        parse: parseProduct,
        limit,
        offset,
      })

    return { ...table, add, update, listLowStock }
  }

  return {
    products: createProducts(),
    clients: createTable({
      table: "clients",
      label: "client",
      nameColumn: "clientName",
      searchColumns: ["clientName", "clientNumber", "clientAddress"],
      read: readClient,
      parse: parseClient,
    }),
    fieldOfficers: createTable({
      table: "field_officers",
      label: "field officer",
      nameColumn: "name",
      searchColumns: ["name", "phoneNumber"],
      read: readPerson,
    }),
    salesmen: createTable({
      table: "salesmen",
      label: "salesman",
      nameColumn: "name",
      searchColumns: ["name", "phoneNumber"],
      read: readPerson,
    }),
  }
}

module.exports = { createRecordStore }
