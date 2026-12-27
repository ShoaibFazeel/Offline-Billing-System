// The four sales reports, their totals, profit and PDFs
const { test, before, after, afterEach } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const { ADMIN, openApp, addSampleRecords, keepScreenshot } = require("./app.cjs")

let app
let page
before(async () => {
  app = await openApp()
  page = app.page
  await app.logIn(ADMIN)
  const { syrup, tablet, sara, item, bill } = await addSampleRecords(app)
  const billDate = await page.evaluate(() => new Date().toLocaleDateString("en-CA"))
  await app.call("addBill", bill([item(syrup, 3), item(tablet, 1, { isBonus: true })], { billDate }))
  await app.call("addBill", bill([item(tablet, 4)], { billDate, clientId: sara._id, clientName: sara.clientName, clientAddress: sara.clientAddress }))
  const cancelled = await app.call("addBill", bill([item(syrup, 1)], { billDate }))
  await app.call("cancelBill", cancelled._id)
  await app.call("addBill", bill([item(syrup, 1)], { billDate: "2026-01-05" })) // outside the default dates
  await app.reload()
  await app.go("/reports")
})
after(() => app?.close())
afterEach(keepScreenshot(() => app))

const generate = () => app.button("Generate Report").click()
const checkPdfs = async () => {
  const file = await app.download(() => app.button("Generate PDF").click())
  assert.equal(fs.readFileSync(file, "latin1").slice(0, 5), "%PDF-")
  fs.rmSync(file)
  const opened = (await app.testLog()).opened.length
  await app.button("Print Report").click()
  await page.waitForTimeout(1000)
  assert.equal((await app.testLog()).opened.length, opened + 1)
}

test("daily sales: today's bills without cancelled ones, with profit", async () => {
  await generate()
  await page.locator("dl > div", { hasText: /^Total Invoices2$/ }).waitFor() // the label and its number
  await page.getByText("PKR 500.00").first().waitFor()
  await app.button("Show profit").click()
  await page.getByText("PKR 120.00").waitFor() // 3 x 100 - 3 x 60. Tablet has no known cost.
  await page.getByText(/2 sold items have no purchase price/).waitFor()
  await checkPdfs()
})

test("item report: one product", async () => {
  await app.button("Item Report").click()
  await generate()
  await app.button("Generate PDF").click()
  await page.getByText("Please select a product first").waitFor()
  await app.pick("Select or search product...", "syr")
  await generate()
  await page.getByText("Grand Total Quantity").waitFor()
  await app.row("Ali Store").getByText("PKR 300.00").waitFor()
  assert.equal(await app.row("Sara Mart").count(), 0)
  await checkPdfs()
})

test("item company report: one product of one company", async () => {
  await app.button("Item Company Report").click()
  await app.pick("Select or search item, company, or quantity...", "tab")
  await generate()
  await app.row("Sara Mart").waitFor()
  await checkPdfs()
})

test("company report: everything sold of a company", async () => {
  await app.button("Company Report").click()
  await generate()
  await page.getByText("Please select a company first").first().waitFor()
  await page.getByPlaceholder(/company/i).first().fill("Beta")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await generate()
  await app.row("Tablet").first().waitFor()
  assert.equal(await app.row("Syrup").count(), 0)
  await checkPdfs()
})

test("View opens the bill from every report", async () => {
  const checkView = async (row) => {
    await row.getByRole("link", { name: "View" }).click()
    await page.getByRole("heading", { name: /^Bill #\d+/ }).waitFor()
    await page.getByTitle("Back to History").click()
    await generate() // the filters are still there
  }
  await checkView(app.row("Tablet").first())
  await app.button("Item Company Report").click()
  await generate()
  await checkView(app.row("Sara Mart").first())
  await app.button("Item Report").click()
  await generate()
  await checkView(app.row("Ali Store").first())
  await app.row("Ali Store").first().waitFor()
})

test("a user without profit access gets the report without profit", async () => {
  const reader = await app.addUser("reader", { reports: "read" })
  await app.logIn(reader)
  await app.go("/reports")
  await app.button("Daily Sale Report").click()
  await generate()
  await page.locator("dl > div", { hasText: /^Total Invoices2$/ }).waitFor() // the label and its number
  assert.equal(await page.getByText("Profit", { exact: true }).count(), 0)
})

test("no screen reported an error", () => assert.deepEqual(app.errors, []))
