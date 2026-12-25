// The figures of the sales reports, from the bills of the chosen dates. data is { bills, clients, products }.
import { calculateBillProfit, calculateItemTotal, roundMoney } from "./billItems.js"

const normalize = (text) => (text || "").trim().toLowerCase()
const sumOf = (records, getValue) => records.reduce((sum, record) => sum + getValue(record), 0)
const indexById = (records) => new Map(records.map((record) => [record._id, record]))

const getAddress = (bill, client) => bill.clientAddress || client?.clientAddress || ""
const getName = (bill, client) => bill.clientName || client?.clientName || ""

/** The bills that match the filters all reports have, each with its client. The client can be deleted. */
function findBills({ bills, clients }, filters) {
  const clientsById = indexById(clients)
  const chosenClient = clientsById.get(filters.clientFilter)

  // Very old bills only have the name of their client
  const matchesClient = (bill) =>
    !filters.clientFilter ||
    bill.clientId === filters.clientFilter ||
    (!bill.clientId && chosenClient && normalize(bill.clientName) === normalize(chosenClient.clientName))

  return bills
    .map((bill) => ({ bill, client: clientsById.get(bill.clientId) }))
    .filter(
      ({ bill, client }) =>
        matchesClient(bill) &&
        getAddress(bill, client).toLowerCase().includes(filters.addressFilter.toLowerCase()) &&
        (!filters.salesmanFilter || bill.salesmanId === filters.salesmanFilter) &&
        (!filters.fieldOfficerFilter || bill.fieldOfficerId === filters.fieldOfficerFilter) &&
        String(bill.billId ?? "").includes(filters.searchTerm),
    )
}

/** Tells whether a sold item is from this company, also when its product was deleted since */
function createCompanyMatcher(products, companyName) {
  const productsById = indexById(products)
  const companyProducts = products.filter((product) => normalize(product.companyName) === normalize(companyName))
  const ids = new Set(companyProducts.map((product) => product._id))
  const names = new Set(companyProducts.map((product) => normalize(product.productName)))
  return (item) => ids.has(item.productId) || (!productsById.has(item.productId) && names.has(normalize(item.productName)))
}

/** Tells whether a sold item has this name. Without a company, the one of every company counts. */
function createItemMatcher(products, itemName, companyName) {
  const productsById = indexById(products)
  const name = normalize(itemName)
  const matchesCompany = (product) => !companyName || normalize(product?.companyName) === normalize(companyName)
  const ids = new Set(
    products.filter((product) => normalize(product.productName) === name && matchesCompany(product)).map((product) => product._id),
  )
  if (ids.size === 0) return () => false
  return (item) =>
    ids.has(item.productId) || (normalize(item.productName) === name && matchesCompany(productsById.get(item.productId)))
}

// ── Daily report: one row for each bill ─────────────────────────

const GROUP_NAMES = {
  address: (bill, client) => getAddress(bill, client) || "Unknown Address",
  client: (bill, client) => getName(bill, client) || "Unknown",
  /** Year and month. Nothing for a bill without a valid date. */
  date: (bill) => {
    const date = new Date(bill.billDate)
    return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 7)
  },
}

/** Collects records under the key that getKey gives. Those without a key are left out. */
function groupRecords(records, getKey) {
  const groups = new Map()
  for (const record of records) {
    const key = getKey(record)
    if (!key) continue
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(record)
  }
  return groups
}

function createDailyReport(data, filters) {
  const isFromCompany = filters.companyFilter ? createCompanyMatcher(data.products, filters.companyFilter) : null
  const found = findBills(data, filters).filter(({ bill }) => bill.clientId && (!isFromCompany || bill.items.some(isFromCompany)))

  const groups = [...groupRecords(found, ({ bill, client }) => GROUP_NAMES[filters.groupBy](bill, client))]
    .sort(([nameA], [nameB]) => nameA.localeCompare(nameB))
    .map(([groupName, members]) => ({
      groupName,
      bills: members.map(({ bill, client }) => ({
        ...bill,
        clientName: getName(bill, client) || "Unknown",
        clientAddress: getAddress(bill, client) || "Unknown",
      })),
      totalAmount: sumOf(members, ({ bill }) => bill.totalAmount || 0),
    }))

  const productsById = indexById(data.products)
  const profits = found.map(({ bill }) => calculateBillProfit(bill, productsById))
  return {
    groups,
    billCount: found.length,
    totalAmount: roundMoney(sumOf(found, ({ bill }) => bill.totalAmount || 0)),
    profit: roundMoney(sumOf(profits, ({ profit }) => profit)),
    itemsWithoutCost: sumOf(profits, ({ itemsWithoutCost }) => itemsWithoutCost),
  }
}

// ── Item reports: one row for each sold item ────────────────────

/** Which sold items belong in a report. Nothing as long as the user has not chosen what to report on. */
function createReportMatcher(reportType, products, filters) {
  if (reportType === "item" && filters.selectedProductId) return (item) => item.productId === filters.selectedProductId
  if (reportType === "itemCompany" && filters.selectedItemName) {
    return createItemMatcher(products, filters.selectedItemName, filters.selectedCompanyForItem)
  }
  if (reportType === "company" && filters.companyReportFilter) return createCompanyMatcher(products, filters.companyReportFilter)
  return () => false
}

function createSale(item, bill, client) {
  const sale = {
    billKey: bill._id,
    billId: bill.billId || bill._id,
    billDate: bill.billDate,
    clientId: bill.clientId,
    clientName: getName(bill, client) || "Unknown",
    clientAddress: getAddress(bill, client) || "Unknown",
    clientPhone: client?.clientNumber || "N/A",
    productName: item.productName || "Unknown Item",
    quantity: Number(item.quantity) || 0,
    rate: Number(item.rate) || 0,
    discount: Number(item.discount) || 0,
    extraDiscount: Number(item.extraDiscount) || 0,
    isBonus: Boolean(item.isBonus),
  }
  // Bonus items are free, whatever total older bills stored for them
  return { ...sale, total: (!sale.isBonus && Number(item.total)) || calculateItemTotal(sale) }
}

const summarizeSales = (sales) => ({
  sales,
  invoiceCount: new Set(sales.map((sale) => sale.billKey)).size,
  totalQuantity: sumOf(sales, (sale) => sale.quantity),
  totalAmount: roundMoney(sumOf(sales, (sale) => sale.total)),
})

function createSalesReport(reportType, data, filters) {
  const isReported = createReportMatcher(reportType, data.products, filters)
  const sales = findBills(data, filters).flatMap(({ bill, client }) =>
    bill.items.filter(isReported).map((item) => createSale(item, bill, client)),
  )
  return summarizeSales(sales)
}

/** Splits the company report by client, in the order of their names */
export function groupSalesByClient(sales) {
  const groups = groupRecords(sales, (sale) => sale.clientId || `${sale.clientName}_${sale.clientAddress}`)
  return [...groups.values()]
    .map((clientSales) => {
      const { clientName, clientPhone, clientAddress } = clientSales[0]
      return { clientName, clientPhone, clientAddress, ...summarizeSales(clientSales) }
    })
    .sort((first, second) => first.clientName.localeCompare(second.clientName))
}

/** filters are those of useReportFilters. The daily report has groups of bills, the others have sales. */
export const createReport = (data, filters) =>
  filters.reportType === "daily" ? createDailyReport(data, filters) : createSalesReport(filters.reportType, data, filters)
