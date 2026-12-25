import { DOCUMENT_TYPES } from "./documentTypes.js"

/**
 * The designs a new installation starts with. The normal ones are written in points, with texts
 * placed by their baseline, to match the PDFs the app made before designs could be changed.
 */
const toMm = (points) => Math.round((points / 72) * 2540) / 100

const BLACK = "#000000"
const ITALIC = { family: "times", italic: true }
const BOLD_ITALIC = { family: "times", italic: true, bold: true }
const BOLD = { family: "helvetica", bold: true }

const baseElement = {
  text: "", src: "", pages: "every", follow: false, keepRatio: false, size: 9, family: "helvetica", bold: false,
  italic: false, align: "left", fit: true, color: BLACK, fill: "", thickness: 0.5, dashed: false,
}
const withIds = (elements) => elements.map((element, index) => ({ id: `default-${index}`, ...baseElement, ...element }))

const textAt = (text, x, baseline, w, size, style = {}) => ({
  type: "text", text, size, x: toMm(x), y: Math.max(0, toMm(baseline - size * 0.82)), w: toMm(w), h: toMm(size * 1.2), ...style,
})
const lineAt = (x, y, w, thickness, style = {}) => ({ type: "line", x: toMm(x), y: toMm(y), w: toMm(w), h: 0, thickness, ...style })
const boxAt = (x, y, w, h, style = {}) => ({ type: "box", x: toMm(x), y: toMm(y), w: toMm(w), h: toMm(h), thickness: 1, ...style })

const baseTable = {
  size: 8, headerSize: 8, family: "times", italic: true, color: BLACK, thickness: 1, lines: "header", dashed: false,
  rowPadding: 0.45, maxRows: 0, showHeader: true, moveUp: true,
}
const pickColumns = (documentType, changes) =>
  Object.entries(changes).map(([key, change]) => ({ key, bold: false, size: 0, ...DOCUMENT_TYPES[documentType].columns[key], ...change }))

const OWNER = "Owner: {ownerName} {ownerPhone}"
const center = { ...BOLD, align: "center" }
const first = { pages: "first" }
const last = { pages: "last" }
const totals = { pages: "last", follow: true }

function createInvoice() {
  const height = 595.3
  const info = (text, x, baseline, w, size, style) => textAt(text, x, baseline, w, size, style)
  const totalCell = (label, value, x) => [
    textAt(label, 155 + x + 4, 13, 56, 8, { ...ITALIC, ...totals }),
    textAt(value, 155 + x + 4, 30, 54, 9, { ...ITALIC, ...totals }),
  ]
  const warranty = (text, x, fromBottom, w, size, style) => textAt(text, x, height - fromBottom, w, size, style)
  return {
    page: { width: toMm(410), height: toMm(height), continuous: false, margin: 4 },
    table: {
      ...baseTable, x: toMm(15), y: toMm(104), w: toMm(380), h: toMm(400), size: 10, headerSize: 10, thickness: 0.5, rowPadding: 0.15,
      columns: pickColumns("invoice", {
        number: { width: 6.5, bold: true }, product: { width: 68, bold: true, size: 8 }, quantity: { width: 9.5 }, bonus: { width: 8 },
        rate: { width: 13 }, discount: { width: 13 }, total: { width: 16 },
      }),
    },
    elements: withIds([
      textAt("{companyName}", 15, 18, 380, 15, { ...center, ...first }),
      textAt("{companyAddress}", 15, 31, 380, 9, { ...center, ...first }),
      textAt(OWNER, 15, 43, 380, 9, { ...center, ...first }),
      lineAt(35, 48, 340, 1, first),
      info("Invoice #:   {invoiceNo}", 15, 58, 250, 10, BOLD_ITALIC),
      info("Name:", 15, 68, 48, 10, BOLD_ITALIC),
      info("{clientName}", 65, 68, 205, 9, BOLD_ITALIC),
      info("Address:", 15, 78, 48, 10, ITALIC),
      info("{clientAddress}", 65, 78, 205, 9, ITALIC),
      info("Phone:   {clientPhone}", 15, 88, 255, 10, ITALIC),
      info("F. Officer:   {officerName}  {officerPhone}", 15, 99, 215, 8, ITALIC),
      info("Date:    {billDate}", 275, 58, 120, 9, ITALIC),
      info("Print (Day - Date - Time)", 275, 71, 120, 9, ITALIC),
      info("{printDay} - {printDate} - {printTime}", 275, 82, 120, 9, ITALIC),
      info("Salesman:   {salesmanName}  {salesmanPhone}", 235, 99, 160, 8, ITALIC),
      textAt("Party Status: {partyStatus}", 15, 16, 138, 10, { ...BOLD_ITALIC, ...totals }),
      boxAt(155, 3, 240, 35, { fill: "#f7f7f7", ...totals }),
      lineAt(155, 18, 240, 0.5, totals),
      ...totalCell("Gross Amount", "{grossAmount}", 0),
      ...totalCell("Advance Tax", "0.00", 60),
      ...totalCell("Discount", "{discountAmount}", 120),
      ...totalCell("TOTAL AMOUNT", "{totalAmount}", 174),
      lineAt(15, height - 108, 380, 0.5, last),
      lineAt(15, height - 107, 380, 0.5, last),
      lineAt(23, height - 103, 62, 0.5, last),
      lineAt(103, height - 103, 62, 0.5, last),
      textAt("Prepared By", 25, height - 94, 65, 9, { ...ITALIC, ...last }),
      textAt("Checked By", 105, height - 94, 65, 9, { ...ITALIC, ...last }),
      textAt("TOTAL AMOUNT:   {totalAmount}", 235, height - 94, 139, 9, { ...BOLD_ITALIC, ...last, align: "right" }),
      boxAt(15, height - 89, 380, 46),
      warranty("General Warranty:", 20, 80, 72, 8, BOLD),
      warranty("under alternative medicine & health products (enlistment) Rules 2014", 92, 80, 298, 7, BOLD),
      warranty("We as the authorised distributors/agents and on behalf of the Principals/Manufacturer hereby give warranty that the", 21, 72, 370, 6),
      warranty("supplied alternative medicines & health products mentioned herein do not contravene any provision of the prevailing DRAP Act & rules", 21, 64, 370, 6),
      warranty("Note:", 20, 55, 22, 8, BOLD),
      warranty("(A) For dated (expired) items, Please inform 6 months before actual expiry date.", 42, 55, 350, 6),
      warranty("(B) This warranty does not apply to the ayurvedic, general items, unani, food items mentioned in this cash memo/invoice.", 42, 48, 350, 6),
      warranty("Designed By: Shoaib Fazeel Butt - 24/7 Hours Help Line (0347-8405935, 0307-6341160)", 15, 35, 310, 8, ITALIC),
      warranty("Page No: {page}", 330, 33, 51, 8, { ...ITALIC, align: "right" }),
    ]),
  }
}

/** Company name and title, which all report PDFs start with */
const reportHeader = (title, { x, w, nameSize, textSize, titleSize }) => {
  const nameBaseline = x + 2
  const address = nameBaseline + nameSize
  const owner = address + textSize * 1.5
  return {
    titleBaseline: owner + 19,
    elements: [
      textAt("{companyName}", x, nameBaseline, w, nameSize, { ...center, ...first }),
      textAt("{companyAddress}", x, address, w, textSize, { ...center, ...first }),
      textAt(OWNER, x, owner, w, textSize, { ...center, ...first }),
      lineAt(x, owner + 3, w, 1, first),
      lineAt(x, owner + 5, w, 1, first),
      textAt(title, x, owner + 19, w, titleSize, { ...center, ...first }),
    ],
  }
}

const createSmallReport = (documentType, title, details, columns, footer) => {
  const { elements, titleBaseline } = reportHeader(title, { x: 20, w: 370, nameSize: 14, textSize: 8, titleSize: 12 })
  const tableTop = titleBaseline + 6 + details.length * 11
  return {
    page: { width: toMm(410), height: toMm(595.3), continuous: false, margin: 8 },
    table: { ...baseTable, x: toMm(20), y: toMm(tableTop), w: toMm(370), h: toMm(545 - tableTop), columns: pickColumns(documentType, columns) },
    elements: withIds([
      ...elements,
      ...details.map(({ text, ...style }, index) => textAt(text, 20, titleBaseline + 14 + index * 11, 370, 8.5, { ...first, ...style })),
      ...footer,
    ]),
  }
}

const createSaleReport = (documentType, title, columns) => {
  const { elements, titleBaseline } = reportHeader(title, { x: 25, w: 545.3, nameSize: 15, textSize: 8.5, titleSize: 13 })
  const tableTop = titleBaseline + 34
  return {
    page: { width: 210, height: 297, continuous: false, margin: 8 },
    table: { ...baseTable, x: toMm(25), y: toMm(tableTop), w: toMm(545.3), h: toMm(782 - tableTop), size: 7.5, rowPadding: 0.75, columns: pickColumns(documentType, columns) },
    elements: withIds([
      ...elements,
      textAt("Item: {itemName}  |  Company: {itemCompany}  |  Date: {dateFrom} to {dateTo}", 25, titleBaseline + 16, 545.3, 9, { ...BOLD_ITALIC, ...first }),
      textAt("Total ({recordCount} records):   Quantity {totalQuantity}   |   Amount {totalAmount}", 25, 16, 543, 9, { ...BOLD_ITALIC, ...totals, align: "right" }),
    ]),
  }
}

const smallText = { size: 7 }
const NORMAL_DESIGNS = {
  invoice: createInvoice,
  dailyReport: () =>
    createSmallReport("dailyReport", "Daily Sale Report", [{ text: "Period: {dateFrom} to {dateTo}", ...ITALIC }], { invoiceNo: {}, party: smallText, address: smallText, amount: {} }, [
      textAt("Grand Total ({recordCount} invoices):   {totalAmount}", 20, 16, 368, 10, { ...BOLD_ITALIC, ...totals, align: "right" }),
    ]),
  itemReport: () =>
    createSmallReport(
      "itemReport",
      "Item Report",
      [{ text: "Product: {productName} ({productCompany})", ...BOLD_ITALIC }, { text: "Packing : {packing}", ...ITALIC }],
      { invoiceNo: {}, date: {}, party: smallText, address: { ...smallText, width: 26 }, quantity: {}, amount: {} },
      [
        textAt("Grand Total ({recordCount} records):", 21, 16, 170, 10, { ...BOLD_ITALIC, ...totals }),
        textAt("Quantity {totalQuantity}   |   Amount {totalAmount}", 195, 16, 193, 10, { ...BOLD_ITALIC, ...totals, align: "right" }),
      ],
    ),
  itemCompanyReport: () =>
    createSaleReport("itemCompanyReport", "Item Company Report", { invoiceNo: {}, date: {}, party: smallText, phone: smallText, address: smallText, quantity: {}, rate: {}, discount: {}, amount: {} }),
  companyReport: () =>
    createSaleReport("companyReport", "Company Item Report", { invoiceNo: {}, date: {}, party: smallText, phone: smallText, address: smallText, quantity: {}, rate: {}, discount: {}, amount: {} }),
}

// ── Thermal: 80 mm paper, as long as the bill ────────────────────

const RECEIPT = { x: 4, w: 72 }
const LINE = 4 // mm for each line of text

function createReceipt(documentType, title, details, columns, totalLines) {
  const text = (value, y, style = {}) => ({ type: "text", text: value, ...RECEIPT, y, h: LINE, size: 8, ...style })
  const headerHeight = 21
  const tableTop = headerHeight + details.length * LINE + 1.5
  return {
    page: { width: 80, height: 200, continuous: true, margin: 4 },
    table: {
      ...baseTable, ...RECEIPT, y: tableTop, h: Math.max(30, 175 - tableTop), size: 8, family: "helvetica", italic: false, thickness: 0.5, dashed: true, rowPadding: 0.5,
      columns: pickColumns(documentType, columns),
    },
    elements: withIds([
      text("{companyName}", 3, { ...center, ...first, size: 13, h: 6 }),
      text("{companyAddress}", 9.5, { ...first, align: "center" }),
      text(title, 14.5, { ...center, ...first, size: 9 }),
      { type: "line", ...RECEIPT, y: 19.5, h: 0, dashed: true, ...first },
      ...details.map((detail, index) => text(detail, headerHeight + index * LINE, first)),
      ...totalLines.map((line, index) => text(line, 1.5 + index * LINE * 1.2, { ...totals, align: "right", bold: index === totalLines.length - 1, size: index === totalLines.length - 1 ? 10 : 8, h: LINE * 1.15 })),
      text("Printed {printDate} {printTime}", 3.5 + totalLines.length * LINE * 1.2, { ...totals, align: "center", size: 7 }),
    ]),
  }
}

const REPORT_PERIOD = "{dateFrom} to {dateTo}"
const REPORT_TOTALS = ["Quantity: {totalQuantity}", "Total: {totalAmount}"]
const THERMAL_DESIGNS = {
  invoice: () =>
    createReceipt(
      "invoice",
      "Invoice #{invoiceNo}",
      ["Date: {billDate}", "Client: {clientName}", "Address: {clientAddress}", "Salesman: {salesmanName} {salesmanPhone}"],
      { product: { width: 32, label: "Item" }, quantity: { width: 8 }, bonus: { width: 8 }, rate: { width: 13 }, total: { width: 15, label: "Total" } },
      ["Gross: {grossAmount}", "Discount: {discountAmount}", "TOTAL: {totalAmount}"],
    ),
  dailyReport: () =>
    createReceipt("dailyReport", "Daily Sale Report", [REPORT_PERIOD], { invoiceNo: { width: 14, label: "Inv." }, party: { width: 38 }, amount: { width: 20 } }, ["Invoices: {recordCount}", "Total: {totalAmount}"]),
  itemReport: () =>
    createReceipt("itemReport", "Item Report", [REPORT_PERIOD, "{productName} ({productCompany})"], { invoiceNo: { width: 14, label: "Inv." }, party: { width: 30 }, quantity: { width: 10 }, amount: { width: 18 } }, REPORT_TOTALS),
  itemCompanyReport: () =>
    createReceipt("itemCompanyReport", "Item Company Report", [REPORT_PERIOD, "{itemName} - {itemCompany}"], { invoiceNo: { width: 14, label: "Inv." }, party: { width: 30 }, quantity: { width: 10 }, amount: { width: 18 } }, REPORT_TOTALS),
  companyReport: () =>
    createReceipt("companyReport", "Company Item Report", [REPORT_PERIOD, "{itemCompany}"], { invoiceNo: { width: 14, label: "Inv." }, productName: { width: 30 }, quantity: { width: 10 }, amount: { width: 18 } }, REPORT_TOTALS),
}

export const createDefaultDesign = (documentType, printer) => (printer === "thermal" ? THERMAL_DESIGNS : NORMAL_DESIGNS)[documentType]()
