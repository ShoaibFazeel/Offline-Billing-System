// The bill designer of Tech Admin
const { test, before, after, afterEach } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const { ADMIN, TECH_ADMIN, openApp, addSampleRecords, eventually, keepScreenshot } = require("./app.cjs")

let app
let page
let preview
let panel
let billRoute
before(async () => {
  app = await openApp()
  page = app.page
  preview = page.locator("[data-testid=design-page-1]")
  panel = page.locator("aside")
  await app.logIn(ADMIN)
  const { syrup, item, bill } = await addSampleRecords(app)
  billRoute = `/bill/${(await app.call("addBill", bill(Array.from({ length: 7 }, () => item(syrup, 1)))))._id}`
  await app.logIn(TECH_ADMIN)
})
after(() => app?.close())
afterEach(keepScreenshot(() => app))

const field = (label) => panel.getByLabel(label, { exact: true })
const readNumber = async (label) => {
  await page.waitForTimeout(80)
  return Number(await field(label).inputValue())
}
const openEditor = async (printer) => {
  await app.go("/settings")
  await app.button("Bill Design").click()
  await page.locator("[data-document=invoice]").getByRole("button", { name: `Edit ${printer} design` }).click()
  await preview.locator("text").first().waitFor()
}
const checkText = (text) => eventually(async () => assert.ok((await preview.locator("svg text").allTextContents()).join(" ").includes(text), text))
const save = async () => {
  await page.keyboard.press("Escape")
  await app.button("Save").click()
  await page.getByText("Design saved").first().waitFor()
}

test("things on the page move by dragging and with the arrow keys, and can be undone", async () => {
  await openEditor("normal")
  await page.getByLabel("Snap in line").uncheck()
  const box = await preview.locator('[data-design-id="default-0"]').boundingBox()
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.click(x, y)
  const left = await readNumber("From left (mm)")
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 40, y + 30, { steps: 4 })
  await page.mouse.up()
  const moved = await readNumber("From left (mm)")
  assert.ok(moved > left + 3)
  await page.keyboard.press("ArrowRight")
  assert.ok((await readNumber("From left (mm)")) > moved)
  await page.keyboard.press("Control+z")
  await page.keyboard.press("Control+z")
  assert.equal(await readNumber("From left (mm)"), left)
})

test("a text and a ready-made column are printed on real bills", async () => {
  await page.keyboard.press("Escape")
  await page.getByRole("tab", { name: "Add" }).click()
  await panel.getByRole("button", { name: "Text", exact: true }).click()
  await panel.locator("textarea").fill("THANK YOU {clientName}")
  await checkText("THANK YOU Sample Client Store")
  await page.getByRole("tab", { name: "Add" }).click()
  await app.button("Change the item table").click()
  await field("Add a ready-made column").selectOption("batchNumber")
  await checkText("Batch")
  await panel.getByLabel("Most rows per page").fill("5")
  await page.getByLabel("Items in the example").fill("11")
  await eventually(async () => assert.equal(await page.locator("[data-testid^=design-page]").count(), 3))
  await save()
  assert.equal((await app.call("getPrintDesigns")).invoice.normal.table.maxRows, 5)
  await app.button("← Back").click()

  await app.go(billRoute)
  const file = await app.download(() => page.getByText("Download PDF").click())
  assert.equal(fs.readFileSync(file, "latin1").slice(0, 5), "%PDF-")
  fs.rmSync(file)
})

test("an empty page can get its own table and columns", async () => {
  await openEditor("normal")
  await app.button("Empty page").click()
  await eventually(async () => assert.equal(await preview.locator("svg text").count(), 0))
  await panel.getByRole("button", { name: "Extra discount", exact: true }).click()
  await checkText("Extra discount")
  await page.getByRole("tab", { name: "Add" }).click()
  await app.button("Item table").dragTo(preview, { targetPosition: { x: 200, y: 150 } })
  await checkText("Description")
  await app.button("New column with your own values").click()
  const column = panel.locator("details[open]")
  await column.getByLabel("Heading", { exact: true }).fill("Details")
  await column.getByLabel("Shows").fill("{productName}\n{company} / {packSize}")
  await checkText("Details")
  await save()
  await app.button("← Back").click()
})

test("a thermal design warns when something is outside the page, and unsaved work asks before closing", async () => {
  await openEditor("thermal")
  await page.getByRole("tab", { name: "Page" }).click()
  await app.button("58 mm").click()
  await page.getByText("Something is outside the page").first().waitFor()
  await app.button("Fit to page width").click()
  await eventually(async () => assert.equal(await page.getByText("Something is outside the page").count(), 0))

  const editor = page.getByRole("dialog", { name: "Design editor" })
  app.state.acceptDialogs = false
  await app.button("← Back").click()
  await page.waitForTimeout(200)
  assert.equal(await editor.count(), 1)
  app.state.acceptDialogs = true
  await app.button("← Back").click()
  await eventually(async () => assert.equal(await editor.count(), 0))
})

test("the chosen printer decides which design a bill uses", async () => {
  await page.getByLabel("Printer for Bill").selectOption("thermal")
  await eventually(async () => assert.equal((await app.call("getPrintDesigns")).invoice.printer, "thermal"))
  await app.go(billRoute)
  await app.download(() => page.getByText("Download PDF").click())
})

test("no screen reported an error", () => assert.deepEqual(app.errors, []))
