const { test, before } = require("node:test")
const assert = require("node:assert/strict")

let reports
before(async () => {
  reports = await import("../src/services/reportData.js")
})

const clients = [
  { _id: "ali", clientName: "Ali Store", clientAddress: "Lahore", clientNumber: "0300" },
  { _id: "sara", clientName: "Sara Mart", clientAddress: "Multan", clientNumber: "0301" },
]
const products = [
  { _id: "syrup", productName: "Syrup", companyName: "Acme", purchasePrice: 60 },
  { _id: "syrup-beta", productName: "Syrup", companyName: "Beta" },
  { _id: "tablet", productName: "Tablet", companyName: "Beta" },
]
const sell = (productId, quantity, changes) => {
  const product = products.find((candidate) => candidate._id === productId)
  return { productId, productName: product?.productName, quantity, rate: 100, total: quantity * 100, ...changes }
}
const bills = [
  { _id: "b1", billId: 1, billDate: "2026-01-05", clientId: "ali", clientName: "Ali Store", salesmanId: "s1", totalAmount: 300, items: [sell("syrup", 3), sell("syrup", 1, { isBonus: true })] },
  { _id: "b2", billId: 12, billDate: "2026-02-05", clientId: "sara", clientName: "Sara Mart", salesmanId: "s2", totalAmount: 400, items: [sell("tablet", 2), sell("syrup-beta", 2)] },
  { _id: "old", billId: null, billDate: "2026-02-06", clientId: null, clientName: "ali store ", totalAmount: 100, items: [sell("deleted", 1, { productName: "tablet" })] },
]
const NO_FILTERS = {
  addressFilter: "", clientFilter: "", companyFilter: "", companyReportFilter: "", fieldOfficerFilter: "", salesmanFilter: "",
  searchTerm: "", selectedCompanyForItem: "", selectedItemName: "", selectedProductId: "", groupBy: "address",
}
const create = (reportType, filters) => reports.createReport({ bills, clients, products }, { ...NO_FILTERS, reportType, ...filters })
const getBillKeys = (report) => report.sales.map((sale) => sale.billKey)

test("the daily report groups bills and adds them up", () => {
  const report = create("daily")
  assert.deepEqual(report.groups.map((group) => [group.groupName, group.totalAmount]), [["Lahore", 300], ["Multan", 400]])
  assert.equal(report.billCount, 2)
  assert.equal(report.totalAmount, 700)
  assert.equal(report.profit, 60) // 300 - 4 x 60
  assert.equal(report.itemsWithoutCost, 2)

  assert.deepEqual(create("daily", { groupBy: "date" }).groups.map((group) => group.groupName), ["2026-01", "2026-02"])
  assert.deepEqual(create("daily", { groupBy: "client" }).groups.map((group) => group.groupName), ["Ali Store", "Sara Mart"])
})

test("every filter narrows the bills down", () => {
  const getInvoices = (filters) => create("daily", filters).groups.flatMap((group) => group.bills.map((bill) => bill.billId))
  assert.deepEqual(getInvoices({ addressFilter: "mult" }), [12])
  assert.deepEqual(getInvoices({ salesmanFilter: "s1" }), [1])
  assert.deepEqual(getInvoices({ clientFilter: "sara" }), [12])
  assert.deepEqual(getInvoices({ searchTerm: "2" }), [12])
  assert.deepEqual(getInvoices({ companyFilter: "acme" }), [1])
  assert.deepEqual(getInvoices({ fieldOfficerFilter: "nobody" }), [])
})

test("the item report has one product, with free bonus items, and the key that opens its bill", () => {
  const report = create("item", { selectedProductId: "syrup" })
  assert.deepEqual(report.sales.map((sale) => [sale.billKey, sale.billId, sale.quantity, sale.total]), [["b1", 1, 3, 300], ["b1", 1, 1, 0]])
  assert.deepEqual([report.totalQuantity, report.totalAmount, report.invoiceCount], [4, 300, 1])
  assert.deepEqual(create("item").sales, [])
})

test("the item company report takes one company, or all of them", () => {
  assert.deepEqual(getBillKeys(create("itemCompany", { selectedItemName: "syrup", selectedCompanyForItem: "Beta" })), ["b2"])
  assert.deepEqual(getBillKeys(create("itemCompany", { selectedItemName: "syrup" })), ["b1", "b1", "b2"])
  assert.deepEqual(getBillKeys(create("itemCompany", { selectedItemName: "unknown" })), [])
})

test("the company report includes old bills and deleted products", () => {
  const report = create("company", { companyReportFilter: "beta" })
  assert.deepEqual(getBillKeys(report), ["b2", "b2", "old"])
  assert.equal(create("company", { companyReportFilter: "beta", clientFilter: "ali" }).sales[0].billKey, "old")

  const groups = reports.groupSalesByClient(report.sales)
  assert.deepEqual(groups.map((group) => [group.clientName, group.invoiceCount, group.totalAmount]), [["ali store ", 1, 100], ["Sara Mart", 1, 400]])
})

test("an item without a stored total gets it from its price and discounts", () => {
  const items = [sell("syrup", 2, { total: undefined, discount: 10, extraDiscount: 5 })]
  const report = reports.createReport({ bills: [{ ...bills[0], items }], clients, products }, { ...NO_FILTERS, reportType: "item", selectedProductId: "syrup" })
  assert.equal(report.totalAmount, 171)
})
