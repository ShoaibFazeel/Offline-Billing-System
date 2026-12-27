const { test, before } = require("node:test")
const assert = require("node:assert/strict")
const { PDFDocument, StandardFonts } = require("pdf-lib")

const FONTS = { helvetica: "Helvetica", times: "TimesRoman", courier: "Courier" }

let layout, designs, defaults, data, types, editing
let measure
before(async () => {
  const load = (name) => import(`../src/printing/${name}.js`)
  ;[layout, designs, defaults, data, types, editing] = await Promise.all(["layout", "designs", "defaultDesigns", "documentData", "documentTypes", "editing"].map(load))
  const pdfDoc = await PDFDocument.create()
  const fonts = {}
  for (const [family, name] of Object.entries(FONTS)) fonts[family] = await pdfDoc.embedFont(StandardFonts[name])
  measure = (text, fontKey, size) => fonts[fontKey.split("-")[0]].widthOfTextAtSize(text, size)
})

const rowsOf = (count, height = 10) => Array.from({ length: count }, () => ({ type: "item", height }))
const layOut = (documentType, printer, itemCount, change = (design) => design) => {
  const design = change(designs.checkDesign(documentType, defaults.createDefaultDesign(documentType, printer)))
  return layout.layoutDocument(design, data.createSampleData(documentType, {}, itemCount), measure)
}
const textsOf = (page) => page.operations.filter(({ kind }) => kind === "text").map(({ text }) => text)

test("the last item moves to the next page with the totals when they don't fit under it", () => {
  // 10 rows fill a page; totals take the space of 3 rows
  const room = (pageIndex, isLast) => (isLast ? 70 : 100)
  assert.deepEqual(layout.splitRows(rowsOf(7), room), [[0, 7]])
  assert.deepEqual(layout.splitRows(rowsOf(8), room), [[0, 7], [7, 8]])
  assert.deepEqual(layout.splitRows(rowsOf(10), room), [[0, 9], [9, 10]])
  assert.deepEqual(layout.splitRows(rowsOf(11), room), [[0, 10], [10, 11]])
  assert.deepEqual(layout.splitRows(rowsOf(20), room), [[0, 10], [10, 19], [19, 20]])
})

test("a maximum number of rows per page is kept", () => {
  assert.deepEqual(layout.splitRows(rowsOf(5), () => 1000, 2), [[0, 2], [2, 4], [4, 5]])
})

test("impossible sizes still end, with every row on exactly one page", () => {
  for (const room of [() => 0, () => -50, (page, isLast) => (isLast ? -1 : 25)]) {
    const pages = layout.splitRows(rowsOf(7), room)
    assert.deepEqual(pages.flatMap(([start, end]) => Array.from({ length: end - start }, (_, index) => start + index)), [0, 1, 2, 3, 4, 5, 6])
  }
})

test("a group name is never the last row of a page", () => {
  const rows = [...rowsOf(3), { type: "group", height: 10 }, ...rowsOf(2)]
  assert.deepEqual(layout.splitRows(rows, () => 40), [[0, 3], [3, 6]])
})

test("bills of any length keep the totals with at least one item, inside the page", () => {
  for (let count = 1; count <= 60; count += 1) {
    const pages = layOut("invoice", "normal", count)
    assert.equal(pages.reduce((sum, page) => sum + page.rowCount, 0), count)
    pages.forEach((page, index) => {
      assert.ok(page.rowCount > 0, `page ${index + 1} of a bill with ${count} items is empty`)
      assert.equal(textsOf(page).includes("Gross Amount"), index === pages.length - 1)
      for (const box of page.boxes) assert.ok(box.y >= -1 && box.y + box.h <= page.height + 1)
      const footer = page.operations.find(({ text }) => text === "General Warranty:")
      assert.ok(page.tableEnd < footer.y, "items must stay above the footer")
    })
  }
})

test("the first page's space is used by later pages", () => {
  const pages = layOut("invoice", "normal", 60)
  const [first, second] = pages.map((page) => page.boxes.find(({ id }) => id === "table").y)
  assert.ok(second < first)
  assert.ok(textsOf(pages[0]).includes("Company Name"))
  assert.ok(!textsOf(pages[1]).includes("Company Name"))
  assert.ok(textsOf(pages[1]).some((text) => text.startsWith("Invoice #:")))
  assert.ok(textsOf(pages[1]).includes("Page No: 2"))
})

test("continuous paper is one page that grows with the bill, fixed length is not", () => {
  const [short] = layOut("invoice", "thermal", 2)
  const long = layOut("invoice", "thermal", 40)
  assert.equal(long.length, 1)
  assert.ok(long[0].height > short.height * 3)
  assert.ok(Math.abs(short.width - 80 * layout.POINTS_PER_MM) < 0.01)

  const fixed = layOut("invoice", "thermal", 40, (design) => ({ ...design, page: { ...design.page, continuous: false } }))
  assert.ok(fixed.length > 1)
  assert.ok(fixed.every((page) => page.height === fixed[0].height && page.rowCount > 0))
})

test("every default template fits its page and shows all rows", () => {
  for (const documentType of Object.keys(types.DOCUMENT_TYPES)) {
    for (const printer of ["normal", "thermal"]) {
      for (const count of [1, 45]) {
        for (const page of layOut(documentType, printer, count)) {
          assert.ok(!textsOf(page).some((text) => /\{\w+\}/.test(text)), `${documentType} ${printer} has an unknown value`)
          for (const box of page.boxes) {
            assert.ok(box.x >= -0.1 && box.x + box.w <= page.width + 0.1 && box.y + box.h <= page.height + 0.1, `${documentType} ${printer}: ${box.id} is outside the page`)
          }
        }
      }
    }
  }
})

test("a long product name makes its row taller", () => {
  const [page] = layOut("invoice", "thermal", 2)
  const [onlyShort] = layOut("invoice", "thermal", 1)
  const table = (value) => value.boxes.find(({ id }) => id === "table").h
  assert.ok(table(page) > table(onlyShort) * 1.5)
})

test("a text whose values are all empty is left out", () => {
  assert.equal(layout.fillText("Phone: {phone}", { phone: "" }), null)
  assert.equal(layout.fillText("{name} {phone}", { name: "Ali", phone: "" }), "Ali ")
  assert.equal(layout.fillText("Thank you {unknown}", {}), "Thank you {unknown}")
})

test("unusable designs fall back to the default, and a design file can be read back", () => {
  const settings = designs.completeSettings({ invoice: { printer: "thermal", normal: { broken: true } } })
  assert.equal(settings.invoice.printer, "thermal")
  assert.deepEqual(settings.invoice.normal, defaults.createDefaultDesign("invoice", "normal"))
  assert.equal(settings.dailyReport.printer, "normal")
  assert.deepEqual(designs.readDesignFile(designs.toDesignFile(settings)), designs.completeSettings(settings))
  assert.throws(() => designs.readDesignFile("{}"), /does not contain/)
  assert.throws(() => designs.readDesignFile("not json"), /does not contain/)
})

test("width and height change together only when that is switched on", () => {
  const start = designs.checkDesign("invoice", defaults.createDefaultDesign("invoice", "normal"))
  const withText = (changes) => ({ ...start, elements: [{ ...start.elements[0], id: "a", x: 10, y: 10, w: 40, h: 10, size: 10, follow: false, ...changes }] })
  const free = editing.resizeItem(withText({ keepRatio: false }), "a", "e", 20, 0).elements[0]
  assert.deepEqual([free.w, free.h, free.size], [60, 10, 10])
  const locked = editing.resizeItem(withText({ keepRatio: true }), "a", "e", 20, 0).elements[0]
  assert.deepEqual([locked.w, locked.h, locked.size], [60, 15, 15])
  const fromCorner = editing.resizeItem(withText({ keepRatio: true }), "a", "nw", 20, 0).elements[0]
  assert.deepEqual([fromCorner.x, fromCorner.y, fromCorner.w, fromCorner.h], [30, 15, 20, 5])
})

test("changing a column width leaves the table width alone", () => {
  const design = defaults.createDefaultDesign("invoice", "normal")
  const total = ({ table }) => Math.round(table.columns.reduce((sum, { width }) => sum + width, 0) * 10) / 10
  const changed = editing.resizeColumn(design, 1, -10)
  assert.equal(total(changed), total(design))
  assert.ok(changed.table.columns[1].width < design.table.columns[1].width)
  assert.ok(editing.resizeColumn(design, 1, -5000).table.columns[1].width > 0)
})

test("a column can show several values, without the separators of empty ones", () => {
  const fill = (text, cells) => layout.fillCellText(text, { a: "Acme", b: "", c: "30s", bonus: "-", ...cells })
  assert.equal(fill("{a} - {c}"), "Acme - 30s")
  assert.equal(fill("{a} - {b}"), "Acme")
  assert.equal(fill("{b} - {c}"), "30s")
  assert.equal(fill("{a} - {b} - {c}"), "Acme - 30s")
  assert.equal(fill("{a} ({b})"), "Acme")
  assert.equal(fill("({b} - {c})"), "(30s)")
  assert.equal(fill("{a}\nBatch: {b}\nPack: {c}"), "Acme\nPack: 30s")
  assert.equal(fill("{c} + {bonus}"), "30s")
  assert.equal(fill("{bonus}"), "-")
  assert.equal(fill("{b}"), "")
  assert.equal(fill("{unknown}"), "{unknown}")
})

test("own columns are printed and kept in a saved design", () => {
  const add = (design) => designs.checkDesign("invoice", {
    ...design,
    table: { ...design.table, columns: [{ key: "custom-1", label: "Details", text: "{productName}\n{company} / {batchNumber}", width: 60 }, { key: "custom-1", label: "Twice" }, { key: "nonsense" }] },
  })
  const design = add(defaults.createDefaultDesign("invoice", "normal"))
  assert.deepEqual(design.table.columns.map(({ key }) => key), ["custom-1"])
  const texts = textsOf(layOut("invoice", "normal", 1, add)[0])
  for (const text of ["Details", "Cough Syrup", "Acme Pharma / B-100"]) assert.ok(texts.includes(text), text)
})

test("the text shown for a standard column prints the same as the column itself", (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-24T10:00:00") }) // the time of printing is on the page
  const withTexts = (design) => ({ ...design, table: { ...design.table, columns: design.table.columns.map((column) => ({ ...column, text: types.getColumnText(column) })) } })
  assert.deepEqual(layOut("invoice", "normal", 6, withTexts), layOut("invoice", "normal", 6))
})

test("discount and extra discount can be shown apart and add up", () => {
  const item = { productId: "p", productName: "Syrup", quantity: 10, rate: 100, discount: 10, extraDiscount: 5, total: 855 }
  const { rows, fields } = data.createInvoiceData({ bill: { billId: 1, billDate: "2026-12-24", items: [item], totalAmount: 855 } })
  const { cells } = rows[0]
  assert.deepEqual([cells.regularDiscountPercent, cells.extraDiscountPercent, cells.discountPercent], ["10%", "5%", "10+5%"])
  assert.deepEqual([cells.regularDiscountAmount, cells.extraDiscountAmount, cells.discountAmount], ["100.00", "45.00", "145.00"])
  assert.deepEqual([fields.regularDiscountAmount, fields.extraDiscountAmount, fields.discountAmount], ["100.00", "45.00", "145.00"])
})

test("example bonus items come on top of the paid ones", () => {
  const { rows } = data.createSampleData("invoice", {}, 3, 2)
  assert.deepEqual(rows.map(({ cells }) => cells.total === "Free"), [false, true, false, true, false])
  assert.equal(rows[1].cells.bonus, 1)
})

test("every column that can be chosen has a value in the data", () => {
  for (const [documentType, { columns }] of Object.entries(types.DOCUMENT_TYPES)) {
    const row = data.createSampleData(documentType, {}, 1).rows.find(({ type }) => type === "item")
    for (const key of Object.keys(columns)) assert.ok(Object.hasOwn(row.cells, key), `${documentType}: ${key}`)
  }
})

test("a page can start empty and get a table afterwards", () => {
  for (const printer of ["normal", "thermal"]) {
    const empty = layOut("invoice", printer, 40, editing.clearDesign)
    assert.equal(empty.length, 1)
    assert.deepEqual([empty[0].operations, empty[0].boxes], [[], []])
    assert.ok(empty[0].height > 0)

    const [page] = layOut("invoice", printer, 2, (design) => editing.showTable(editing.clearDesign(design), 30))
    const table = page.boxes.find(({ id }) => id === "table")
    assert.equal(page.rowCount, 2)
    assert.ok(Math.abs(table.y - 30 * layout.POINTS_PER_MM) < 0.1 && table.y + table.h <= page.height)
  }
})

test("printed amounts keep the paisa, and gross - discount = total", () => {
  const print = (items) => {
    const totalAmount = items.reduce((sum, item) => sum + item.total, 0)
    return data.createInvoiceData({ bill: { billId: 1, billDate: "2026-12-24", items, totalAmount } })
  }
  const item = { productId: "p", productName: "Syrup", quantity: 1, rate: 33.45, total: 33.45 }
  const three = print([item, item, item])
  assert.deepEqual(three.rows.map(({ cells }) => [cells.rate, cells.total]), Array(3).fill(["33.45", "33.45"]))
  assert.equal(three.fields.totalAmount, "100.35")

  const { fields } = print([
    { ...item, quantity: 5, rate: 100, discount: 10, extraDiscount: 5, total: 427.5 },
    { ...item, quantity: 3, rate: 12.5, discount: 10, extraDiscount: 5, total: 32.06 },
    { ...item, isBonus: true, total: 0 },
  ])
  assert.deepEqual([fields.grossAmount, fields.discountAmount, fields.totalAmount], ["537.50", "77.94", "459.56"])
})
