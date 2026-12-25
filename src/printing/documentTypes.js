/** What each kind of PDF can show: its values, for use as {name} in a text, and its table columns */

const COMPANY_FIELDS = {
  companyName: "Company name",
  companyAddress: "Company address",
  ownerName: "Owner name",
  ownerPhone: "Owner phone",
  managerName: "Manager name",
  managerPhone: "Manager phone",
}
const PRINT_FIELDS = {
  printDay: "Print day",
  printDate: "Print date",
  printTime: "Print time",
  page: "Page number",
  pages: "Number of pages",
}
const REPORT_FIELDS = { dateFrom: "From date", dateTo: "To date" }
const TOTAL_FIELDS = { recordCount: "Number of records", totalQuantity: "Total quantity", totalAmount: "Total amount" }

const column = (label, width, align = "left") => ({ label, width, align })
const saleColumns = {
  invoiceNo: column("Bill #", 19),
  date: column("Date", 23),
  party: column("Party Name", 46),
  phone: column("Phone", 26),
  address: column("Address", 32),
  quantity: column("Qty", 11, "right"),
  rate: column("Rate", 13, "right"),
  discount: column("Disc %", 13, "right"),
  regularDiscount: column("Disc %", 13, "right"),
  extraDiscount: column("Extra %", 13, "right"),
  bonus: column("Bns", 9, "right"),
  amount: column("Amount", 18, "right"),
}
const saleColumnNames = {
  discount: "Discount with extra discount",
  regularDiscount: "Discount without extra discount",
  extraDiscount: "Extra discount",
  bonus: "Bonus quantity (also counted in Qty)",
}

export const DOCUMENT_TYPES = {
  invoice: {
    label: "Bill",
    fields: {
      ...COMPANY_FIELDS,
      invoiceNo: "Invoice number",
      billDate: "Bill date",
      clientName: "Client name",
      clientAddress: "Client address",
      clientPhone: "Client phone",
      clientNtn: "Client NTN",
      partyStatus: "Filer status",
      officerName: "Field officer",
      officerPhone: "Field officer phone",
      salesmanName: "Salesman",
      salesmanPhone: "Salesman phone",
      grossAmount: "Gross amount",
      discountAmount: "Total discount",
      regularDiscountAmount: "Discount without extra",
      extraDiscountAmount: "Extra discount",
      totalAmount: "Total amount",
      itemCount: "Number of items",
      totalQuantity: "Total quantity",
      ...PRINT_FIELDS,
    },
    columns: {
      number: column("S#", 7),
      product: column("Description", 69),
      productName: column("Product", 50),
      company: column("Company", 28),
      packSize: column("Pack", 18),
      batchNumber: column("Batch", 18),
      codeNumber: column("Code", 18),
      quantity: column("Qty", 8, "right"),
      bonus: column("Bns", 8, "right"),
      rate: column("Rate", 14, "right"),
      discount: column("Disc", 14, "right"),
      discountPercent: column("Disc %", 14, "right"),
      discountAmount: column("Disc Amt", 14, "right"),
      regularDiscountPercent: column("Disc %", 14, "right"),
      regularDiscountAmount: column("Disc Amt", 14, "right"),
      extraDiscountPercent: column("Extra %", 14, "right"),
      extraDiscountAmount: column("Extra Amt", 14, "right"),
      total: column("Net Total", 17, "right"),
    },
    columnNames: {
      number: "Serial number",
      product: "Product with company and pack",
      productName: "Product name only",
      company: "Company",
      packSize: "Pack size",
      batchNumber: "Batch number",
      codeNumber: "Code number",
      quantity: "Quantity",
      bonus: "Bonus quantity",
      rate: "Rate",
      discount: "Discount with extra (% or amount, as chosen on the bill)",
      discountPercent: "Discount with extra, in %",
      discountAmount: "Discount with extra, amount",
      regularDiscountPercent: "Discount without extra, in %",
      regularDiscountAmount: "Discount without extra, amount",
      extraDiscountPercent: "Extra discount in %",
      extraDiscountAmount: "Extra discount amount",
      total: "Net total",
    },
  },
  dailyReport: {
    label: "Daily Sale Report",
    fields: { ...COMPANY_FIELDS, ...REPORT_FIELDS, recordCount: "Number of invoices", totalAmount: "Total amount", ...PRINT_FIELDS },
    columns: {
      invoiceNo: column("Invoice No.", 21),
      date: column("Date", 20),
      party: column("Party Name", 49),
      address: column("Address", 35),
      amount: column("Amount", 25, "right"),
    },
  },
  itemReport: {
    label: "Item Report",
    fields: { ...COMPANY_FIELDS, ...REPORT_FIELDS, productName: "Product", productCompany: "Product company", packing: "Pack size", ...TOTAL_FIELDS, ...PRINT_FIELDS },
    columnNames: saleColumnNames,
    columns: {
      ...saleColumns,
      invoiceNo: column("Invoice No.", 18),
      date: column("Date", 19),
      party: column("Party Name", 46),
      address: column("Address", 20),
      quantity: column("Qty", 9, "right"),
      amount: column("Amount", 19, "right"),
    },
  },
  itemCompanyReport: {
    label: "Item Company Report",
    fields: { ...COMPANY_FIELDS, ...REPORT_FIELDS, itemName: "Item", itemCompany: "Item company", ...TOTAL_FIELDS, ...PRINT_FIELDS },
    columns: saleColumns,
    columnNames: saleColumnNames,
  },
  companyReport: {
    label: "Company Item Report",
    fields: { ...COMPANY_FIELDS, ...REPORT_FIELDS, itemName: "Item", itemCompany: "Item company", ...TOTAL_FIELDS, ...PRINT_FIELDS },
    columns: { ...saleColumns, productName: column("Product", 36) },
    columnNames: saleColumnNames,
  },
}

export const getColumnName = (documentType, key) =>
  DOCUMENT_TYPES[documentType].columnNames?.[key] || DOCUMENT_TYPES[documentType].columns[key].label

/** Columns made in the design screen: only their text says what they show */
export const isCustomColumn = (key) => /^custom-[\w-]{1,60}$/.test(key)

/** What a column shows, written as the text that gives the same result */
export const getColumnText = ({ key, text }) => text ?? (key === "product" ? "{productName}\n{company} - {packSize}" : isCustomColumn(key) ? "" : `{${key}}`)

/** The values that the text of a column can contain, as [key, name] pairs */
export const getColumnValues = (documentType) =>
  Object.keys(DOCUMENT_TYPES[documentType].columns).filter((key) => key !== "product").map((key) => [key, getColumnName(documentType, key)])
