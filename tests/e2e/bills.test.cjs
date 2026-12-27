// Making, editing, printing and cancelling bills on the screens
const { test, before, after, afterEach } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const { ADMIN, openApp, addSampleRecords, eventually, keepScreenshot } = require("./app.cjs")

let app
let page
let records
before(async () => {
  app = await openApp()
  page = app.page
  await app.logIn(ADMIN)
  records = await addSampleRecords(app)
})
after(() => app?.close())
afterEach(keepScreenshot(() => app))

const getBills = () => app.call("getBills")
const getStock = async () => (await app.call("getProducts", { search: "Syrup" }))[0].quantity

const addItem = async (product, quantity) => {
  await app.enterItem(product, quantity)
  await page.keyboard.press("Control+Enter")
  await page.keyboard.press("Escape")
}
const startBill = async (client = "ali") => {
  await app.go("/bill/new")
  await app.pick("Search client", client)
  await app.pick("Search field officer", "off")
  await app.pick("Search salesman", "sal")
}
const changeQuantity = async (quantity) => {
  await app.button("Edit").first().click()
  await page.locator("#item-quantity").fill(String(quantity))
  await page.keyboard.press("Control+Enter")
  await page.keyboard.press("Escape")
}

test("a new bill has today's date", async () => {
  await app.go("/bill/new")
  const today = await page.evaluate(() => new Date().toLocaleDateString("en-CA"))
  assert.equal(await page.locator("input[type=date]").first().inputValue(), today)
})

test("a date is chosen from the calendar, with the mouse or the keyboard", async () => {
  const field = page.locator("#billDate")
  const calendar = page.getByRole("dialog", { name: "Choose a date" })
  await field.fill("2026-01-31")
  await app.button("Open calendar").click()
  await calendar.getByRole("button", { name: "Next month" }).click()
  await calendar.getByText("February 2026").waitFor()
  await calendar.getByRole("button", { name: "14 February 2026" }).click()
  assert.equal(await field.inputValue(), "2026-02-14")
  assert.equal(await calendar.count(), 0)

  await app.button("Open calendar").click()
  await eventually(async () => assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "14 February 2026"))
  await page.keyboard.press("ArrowDown")
  await eventually(async () => assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "21 February 2026"))
  await page.keyboard.press("Enter")
  assert.equal(await field.inputValue(), "2026-02-21")

  await app.button("Open calendar").click()
  await calendar.getByText("February 2026").click()
  await calendar.getByRole("button", { name: "Next year" }).click()
  await calendar.getByRole("button", { name: "May" }).click()
  await calendar.getByText("May 2027").waitFor()
  await page.keyboard.press("Escape")
  assert.equal(await calendar.count(), 0)
  assert.equal(await field.inputValue(), "2026-02-21", "Escape changes nothing")

  await app.button("Open calendar").click()
  await calendar.getByRole("button", { name: "Today" }).click()
  assert.equal(await field.inputValue(), await page.evaluate(() => new Date().toLocaleDateString("en-CA")))
})

test("a bill without a client or products is refused", async () => {
  await page.keyboard.press("Control+s")
  await page.locator("[role=status]").first().waitFor()
  assert.equal((await getBills()).length, 0)
})

test("a bill with a bonus item, made with the keyboard, is saved once", async () => {
  await startBill()
  await app.enterItem("syr", 3)
  await page.keyboard.press("Control+b")
  await app.waitForFocus("input:not(#item-quantity)")
  await page.keyboard.type("tab")
  await page.keyboard.press("Enter")
  await app.waitForFocus("#bonus-quantity-0")
  await page.keyboard.type("2")
  await page.keyboard.press("Control+Enter")
  await page.keyboard.press("Escape")
  await page.keyboard.press("Control+s")
  await page.keyboard.press("Control+s")
  await page.waitForURL(/#\/bill\/1$/)

  const bills = await getBills()
  assert.equal(bills.length, 1)
  assert.equal(bills[0].totalAmount, 300)
  assert.deepEqual(bills[0].items.map((item) => [item.productName, item.quantity, item.isBonus, item.total]), [["Syrup", 3, false, 300], ["Tablet", 2, true, 0]])
  assert.equal(await getStock(), 17)
})

test("editing changes the total and stock, and shows in the bill's history", async () => {
  await page.getByText("Edit Bill").click()
  await changeQuantity(5)
  await page.keyboard.press("Control+s")
  await page.getByText("total 300.00 to 500.00").waitFor()
  assert.deepEqual([(await getBills())[0].totalAmount, await getStock()], [500, 15])
})

test("discarding an edit keeps the bill", async () => {
  await page.getByText("Edit Bill").click()
  await app.button("Remove").first().click()
  await page.getByText("Discard Changes").click()
  await page.getByText("Edit Bill").waitFor()
  assert.equal((await getBills())[0].items.length, 2)
})

test("changing the client offers the prices that client last paid", async () => {
  const { sara, syrup, bill, item } = records
  await app.call("addBill", bill([item(syrup, 1, { rate: 90, discount: 10 })], { clientId: sara._id, clientName: sara.clientName }))
  await startBill("ali")
  await addItem("syr", 1)
  await page.getByText("PKR 100.00").first().waitFor()
  await app.pick("Search client", "sara")
  assert.match(await app.answer(true), /^Use the prices of Sara Mart/)
  await page.getByText("PKR 81.00").first().waitFor()
})

test("leaving a half-made bill asks first", async () => {
  await page.getByTitle("Clients", { exact: true }).click()
  assert.equal(await app.answer(false), "Leave without saving?")
  await page.getByTitle("Clients", { exact: true }).click()
  await page.getByRole("alertdialog").waitFor()
  await page.keyboard.press("Control+s") // must not reach the bill behind the question
  await page.keyboard.press("Escape")
  await page.getByRole("alertdialog").waitFor({ state: "detached" })
  assert.match(page.url(), /#\/bill\/new$/)

  await app.electron.evaluate(({ app: electronApp }) => {
    globalThis.testLog.boxAnswer = 0 // stay
    electronApp.quit()
  })
  await eventually(async () => assert.equal((await app.testLog()).boxes.length, 1))
  assert.equal(await page.locator("tr", { hasText: "Syrup" }).count(), 1, "the bill is still there")

  await page.getByTitle("Clients", { exact: true }).click()
  await app.answer(true)
  await page.waitForURL(/#\/clients$/)
})

test("PDF: download, and open in the PDF viewer", async () => {
  await app.go("/bill/1")
  const file = await app.download(() => page.getByText("Download PDF").click())
  assert.equal(fs.readFileSync(file, "latin1").slice(0, 5), "%PDF-")
  await page.getByText("Print PDF").click()
  await eventually(async () => assert.match((await app.testLog()).opened.at(-1), /opened-pdfs.+\.pdf$/))
})

test("cancelling returns the stock and closes the bill for editing", async () => {
  const before = await getStock()
  await app.button("Cancel Invoice").click()
  await app.button("Yes, cancel invoice").click()
  await page.getByText("This invoice was cancelled").waitFor()
  assert.equal(await getStock(), before + 5)
  assert.equal(await page.getByText("Edit Bill").count(), 0)
})

test("bill history: search, dates, hidden revenue and cancelling", async () => {
  await app.call("addBill", records.bill([records.item(records.syrup, 1)], { billDate: "2026-11-02" }))
  await app.go("/")
  await app.go("/bills")
  await app.row("#1").getByText("Cancelled").waitFor()
  await app.row("#3").waitFor()

  const search = page.getByPlaceholder("Type party name or invoice number...")
  await search.fill("sara")
  await eventually(async () => assert.deepEqual([await app.row("#2").count(), await app.row("#3").count()], [1, 0]))
  await search.fill("")
  await page.locator("input[name=to]").fill("2026-11-30")
  await eventually(async () => assert.deepEqual([await app.row("#3").count(), await app.row("#2").count()], [1, 0]))
  await app.button("Reset Filters").click()
  await app.row("#2").waitFor()

  await app.button("Show total revenue").click()
  await app.button("Hide total revenue").getByText("PKR 181.00").waitFor()

  await app.row("#3").getByRole("button", { name: "Cancel Invoice" }).click()
  await app.button("Yes, cancel invoice").click()
  await app.row("#3").getByText("Cancelled").waitFor()
  await app.row("#2").getByRole("link").first().click()
  await page.waitForURL(/#\/bill\/2$/)
})

test("bulk bills: stock is checked over the whole batch, which is saved once with one date", async () => {
  const { syrup } = records
  await app.call("updateProduct", { ...syrup, quantity: 20 })
  await app.reload()
  await app.go("/bills/bulk")
  await app.pick("Search Field Officer", "off")
  await app.pick("Search Salesman", "sal")

  const queueBill = async (client, quantity) => {
    await page.keyboard.press("Control+Shift+B")
    await page.waitForTimeout(300)
    await app.pick("Search client", client)
    await app.enterItem("syr", quantity)
    await page.keyboard.press("Control+Enter")
    await page.waitForTimeout(250)
    await page.keyboard.press("Control+Shift+Enter")
    await page.waitForTimeout(250)
    await page.keyboard.press("Control+Enter")
    await page.waitForTimeout(250)
  }
  await queueBill("ali", 12)
  await queueBill("sara", 12)
  await page.getByText("2 bills").first().waitFor()
  await page.keyboard.press("Control+s")
  await page.getByText(/Batch requires 24/).waitFor()

  await app.button("Edit").nth(1).click()
  await app.row("Syrup").last().getByRole("button", { name: "Edit" }).click()
  await page.locator("#item-quantity").fill("4")
  await page.keyboard.press("Control+Enter")
  await page.keyboard.press("Escape")
  await page.waitForTimeout(250)
  await page.keyboard.press("Control+Enter")

  await page.locator("input[type=date]").first().fill("2026-12-20")
  const before = (await getBills()).length
  await page.keyboard.press("Control+s")
  await page.getByRole("alertdialog").waitFor()
  await page.evaluate(() => {
    const confirm = [...document.querySelectorAll("[role=alertdialog] button")].pop()
    confirm.click()
    confirm.click()
  })
  await page.getByText(/Successfully saved 2/).waitFor()
  const batch = (await getBills()).filter(({ billDate }) => billDate === "2026-12-20")
  assert.deepEqual(batch.map(({ totalAmount }) => totalAmount).sort((a, b) => a - b), [324, 1200])
  assert.deepEqual([(await getBills()).length, await getStock()], [before + 2, 4])
})

test("no screen reported an error", () => assert.deepEqual(app.errors, []))
