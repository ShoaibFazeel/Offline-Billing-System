import { calculateItemTotal, roundMoney } from "../../services/billRules.cjs"
import configService from "../services/ConfigService.js"

const oneLine = (value) => String(value ?? "").replace(/[\r\n]+/g, " ").trim()
const formatAmount = (value) => roundMoney(value || 0).toFixed(2)
const formatOptionalAmount = (value) => (value ? formatAmount(value) : "-")
const upperCase = (value) => oneLine(value).toUpperCase()

/** Values that every document can show */
function getCommonFields(companyInfo) {
  const now = new Date()
  return {
    companyName: oneLine(companyInfo?.companyName) || "Company Name",
    companyAddress: oneLine(companyInfo?.companyAddress) || "Address",
    ownerName: oneLine(companyInfo?.ownerName),
    ownerPhone: oneLine(companyInfo?.ownerPhone),
    managerName: oneLine(companyInfo?.managerName),
    managerPhone: oneLine(companyInfo?.managerPhone),
    printDay: configService.formatDate(now, { weekday: "short" }),
    printDate: configService.formatDate(now),
    printTime: configService.formatTime(now, { hour12: true }),
  }
}

/** An item's amounts in whole paisa, so that gross - discount = total on every line and for the bill */
function getItemAmounts(item) {
  const gross = roundMoney(item.quantity * item.rate)
  const discount = roundMoney(gross - calculateItemTotal(item))
  const extraDiscount = roundMoney(item.quantity * item.rate * (1 - (item.discount || 0) / 100) * ((item.extraDiscount || 0) / 100))
  return { gross, discount, extraDiscount, regularDiscount: roundMoney(discount - extraDiscount) }
}
const getDiscountPercent = ({ discount, extraDiscount }) =>
  extraDiscount ? `${discount || 0}+${extraDiscount}%` : discount ? `${discount}%` : "-"

export function createInvoiceData({ bill, client, companyInfo, fieldOfficer, salesman, products = [], showDiscountAsAmount = false }) {
  const productsById = new Map(products.map((product) => [product._id, product]))
  const paidItems = bill.items.filter((item) => !item.isBonus)
  const sum = (items, getValue) => items.reduce((total, item) => total + getValue(item), 0)

  const rows = bill.items.flatMap((item, index) => {
    if (!item.productName) return []
    const product = productsById.get(item.productId) || {}
    const company = oneLine(product.companyName)
    const packSize = oneLine(product.containerSize)
    const discountPercent = getDiscountPercent(item)
    const amounts = item.isBonus ? {} : getItemAmounts(item)
    const discountAmount = formatOptionalAmount(amounts.discount)
    const productName = oneLine(item.productName)
    return {
      type: "item",
      cells: {
        number: index + 1,
        product: { text: productName, note: [company, packSize].filter(Boolean).join(" - ") },
        productName,
        company,
        packSize,
        batchNumber: oneLine(product.batchNumber),
        codeNumber: oneLine(product.codeNumber),
        quantity: item.isBonus ? "-" : item.quantity,
        bonus: item.isBonus ? item.quantity : "-",
        rate: formatAmount(item.rate),
        discount: showDiscountAsAmount ? discountAmount : discountPercent,
        discountPercent,
        discountAmount,
        regularDiscountPercent: item.discount ? `${item.discount}%` : "-",
        regularDiscountAmount: formatOptionalAmount(amounts.regularDiscount),
        extraDiscountPercent: item.extraDiscount ? `${item.extraDiscount}%` : "-",
        extraDiscountAmount: formatOptionalAmount(amounts.extraDiscount),
        total: item.isBonus ? "Free" : formatAmount(item.total),
      },
    }
  })

  const sumAmounts = (name) => formatAmount(sum(paidItems, (item) => getItemAmounts(item)[name]))

  // The client, officer and salesman may have been deleted since the bill was made
  return {
    rows,
    fields: {
      ...getCommonFields(companyInfo),
      invoiceNo: bill.billId || bill._id,
      billDate: configService.formatDate(bill.billDate),
      clientName: oneLine(client?.clientName || bill.clientName) || "N/A",
      clientAddress: oneLine(client?.clientAddress || bill.clientAddress) || "N/A",
      clientPhone: oneLine(client?.clientNumber),
      clientNtn: oneLine(client?.ntnNumber),
      partyStatus: client ? (client.isFiler ? "FILER" : "NON FILER") : "N/A",
      officerName: oneLine(fieldOfficer?.name) || "N/A",
      officerPhone: oneLine(fieldOfficer?.phoneNumber),
      salesmanName: oneLine(salesman?.name) || "N/A",
      salesmanPhone: oneLine(salesman?.phoneNumber),
      grossAmount: sumAmounts("gross"),
      discountAmount: sumAmounts("discount"),
      regularDiscountAmount: sumAmounts("regularDiscount"),
      extraDiscountAmount: sumAmounts("extraDiscount"),
      totalAmount: formatAmount(bill.totalAmount),
      itemCount: rows.length,
      totalQuantity: sum(bill.items, (item) => Number(item.quantity) || 0),
    },
  }
}

const getReportFields = (companyInfo, dateFilter) => ({
  ...getCommonFields(companyInfo),
  dateFrom: dateFilter.from ? configService.formatDate(dateFilter.from) : "All",
  dateTo: dateFilter.to ? configService.formatDate(dateFilter.to) : "All",
})

/** groups: [{ groupName, bills }], with clientName and clientAddress filled in on each bill */
export function createDailyReportData({ groups, companyInfo, dateFilter }) {
  const sumBills = (bills) => bills.reduce((sum, bill) => sum + (bill.totalAmount || 0), 0)
  const bills = groups.flatMap((group) => group.bills)
  return {
    fields: { ...getReportFields(companyInfo, dateFilter), recordCount: bills.length, totalAmount: formatAmount(sumBills(bills)) },
    rows: groups.flatMap((group) => [
      { type: "group", text: oneLine(group.groupName) },
      ...group.bills.map((bill) => ({
        type: "item",
        cells: {
          invoiceNo: `#${String(bill.billId || bill._id).substring(0, 10)}`,
          date: configService.formatDate(bill.billDate),
          party: upperCase(bill.clientName),
          address: upperCase(bill.clientAddress),
          amount: formatAmount(bill.totalAmount),
        },
      })),
      { type: "subtotal", text: `Subtotal (${group.bills.length} invoices):`, cells: { amount: formatAmount(sumBills(group.bills)) } },
    ]),
  }
}

/** Reports with one row for each sold item. details are the values that only this report has. */
export function createSalesReportData({ sales, details, companyInfo, dateFilter }) {
  const getAmount = (sale) => sale.total ?? sale.amount ?? 0
  return {
    fields: {
      ...getReportFields(companyInfo, dateFilter),
      ...Object.fromEntries(Object.entries(details).map(([key, value]) => [key, oneLine(value)])),
      recordCount: sales.length,
      totalQuantity: sales.reduce((sum, sale) => sum + sale.quantity, 0),
      totalAmount: formatAmount(sales.reduce((sum, sale) => sum + getAmount(sale), 0)),
    },
    rows: sales.map((sale) => ({
      type: "item",
      cells: {
        invoiceNo: `#${String(sale.billId).substring(0, 10)}`,
        date: configService.formatDate(sale.billDate),
        party: upperCase(sale.clientName),
        phone: oneLine(sale.clientPhone),
        address: upperCase(sale.clientAddress),
        productName: oneLine(sale.productName),
        quantity: sale.quantity,
        rate: sale.rate,
        discount: sale.extraDiscount ? `${sale.discount}+${sale.extraDiscount}%` : `${sale.discount || 0}%`,
        regularDiscount: `${sale.discount || 0}%`,
        extraDiscount: `${sale.extraDiscount || 0}%`,
        bonus: sale.isBonus ? sale.quantity : "-",
        amount: sale.isBonus ? "Free" : formatAmount(getAmount(sale)),
      },
    })),
  }
}

// ── Example data for the design screen ───────────────────────────

const SAMPLE_PRODUCTS = [
  ["Cough Syrup", "Acme Pharma", "120ml", 150],
  ["Vitamin C Tablets with Zinc and Rose Hip Extract, Sugar Free, Family Pack", "Healthy Life Laboratories", "30s", 480],
  ["Herbal Tonic", "Beta Labs", "", 220],
  ["Pain Relief Gel", "Acme Pharma", "50g", 95],
]

/** bonusCount: free items, which come on top of itemCount. As on a real bill, each follows a paid item. */
export function createSampleData(documentType, companyInfo, itemCount, bonusCount = 0) {
  const createItem = (index, isBonus) => {
    const [productName, companyName, containerSize, rate] = SAMPLE_PRODUCTS[index % SAMPLE_PRODUCTS.length]
    const quantity = isBonus ? 1 : (index % 5) + 1
    const discount = !isBonus && index % 3 === 0 ? 10 : 0
    const extraDiscount = !isBonus && index % 2 === 0 ? 5 : 0
    const total = isBonus ? 0 : quantity * rate * (1 - discount / 100) * (1 - extraDiscount / 100)
    return { productId: `sample-${index}`, productName, companyName, containerSize, batchNumber: `B-${100 + index}`, codeNumber: `C-${200 + index}`, rate, quantity, discount, extraDiscount, total, isBonus }
  }
  const items = Array.from({ length: Math.max(itemCount, bonusCount) }, (_, index) => [
    ...(index < itemCount ? [createItem(index, false)] : []),
    ...(index < bonusCount ? [createItem(index, true)] : []),
  ]).flat()
  const today = configService.getTodayIsoDate()
  const client = { clientName: "Sample Client Store", clientAddress: "Main Bazaar, Lahore", clientNumber: "0300-0000000", ntnNumber: "1234567-8", isFiler: true }

  if (documentType === "invoice") {
    return createInvoiceData({
      bill: { billId: 1024, billDate: today, items, totalAmount: items.reduce((sum, item) => sum + item.total, 0) },
      client,
      companyInfo,
      fieldOfficer: { name: "Sample Officer", phoneNumber: "0301-0000000" },
      salesman: { name: "Sample Salesman", phoneNumber: "0302-0000000" },
      products: items.map((item) => ({ ...item, _id: item.productId })),
      showDiscountAsAmount: true,
    })
  }

  const dateFilter = { from: today, to: today }
  const sales = items.map((item, index) => ({ ...item, ...client, clientPhone: client.clientNumber, billId: 1001 + index, billDate: today, totalAmount: item.total }))
  if (documentType === "dailyReport") {
    const middle = Math.ceil(sales.length / 2)
    const groups = [{ groupName: "Lahore", bills: sales.slice(0, middle) }, { groupName: "Multan", bills: sales.slice(middle) }]
    return createDailyReportData({ groups: groups.filter((group) => group.bills.length > 0), companyInfo, dateFilter })
  }
  return createSalesReportData({
    sales,
    details: { productName: "Cough Syrup", productCompany: "Acme Pharma", packing: "120ml", itemName: "Cough Syrup", itemCompany: "Acme Pharma" },
    companyInfo,
    dateFilter,
  })
}
