// Dashboard, inventory, clients, field officers and salesmen on the screens
const { test, before, after, afterEach } = require("node:test")
const assert = require("node:assert/strict")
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

test("dashboard: company, counts, low stock and recent invoices", async () => {
  await app.call("addBill", records.bill([records.item(records.syrup, 2)]))
  await app.reload()
  await app.go("/")
  await page.getByText("Test Company").first().waitFor()
  await app.row("Syrup").getByText("18 units").waitFor()
  await app.row("Ali Store").waitFor()
  await page.locator("#threshold").fill("5")
  await eventually(async () => assert.equal(await app.row("Syrup").count(), 0))
  await page.locator("#threshold").fill("50")
  await app.row("Syrup").getByRole("link", { name: "Update Stock" }).click()
  await page.locator("#quantity").waitFor()
  assert.equal(await page.locator("#quantity").inputValue(), "18")
  await page.keyboard.press("Escape")
  await page.getByPlaceholder(/search/i).first().fill("") // the page remembers its search
})

test("dashboard: sales of today, only for users who may see them", async () => {
  const billDate = await page.evaluate(() => new Date().toLocaleDateString("en-CA"))
  await app.call("addBill", records.bill([records.item(records.tablet, 3)], { billDate }))
  await app.reload()
  await app.go("/")
  const today = page.locator("section", { hasText: "Sales today" })
  await today.getByText("PKR 150.00").waitFor()
  await today.getByText("From 1 bill").waitFor()
  await page.getByText("Last 7 days").waitFor()

  const clerk = await app.addUser("dashboard-clerk", { dashboard: "read", bills: "write" })
  await app.logIn(clerk)
  await page.getByText("Make a bill").waitFor()
  assert.equal(await page.getByText("Sales today").count(), 0)
  assert.equal(await page.getByRole("link", { name: "Update Stock" }).count(), 0)
  await app.logIn(ADMIN)
})

test("inventory: add, change a sold-out product, copy without closing, and delete", async () => {
  await app.go("/inventory")
  await app.button("Add New Product").click()
  await page.locator("#productName").fill("Cream")
  await page.locator("#productPrice").fill("10")
  await page.locator("#purchasePrice").fill("7.25")
  await page.keyboard.press("Control+s")
  await app.row("Cream").waitFor()

  const [cream] = await app.call("getProducts", { search: "Cream" })
  assert.deepEqual([cream.productPrice, cream.purchasePrice], [10, 7.25])
  await app.call("updateProduct", { ...cream, hasInfiniteQuantity: false, quantity: 0 })
  await app.reload()
  await app.row("Cream").getByRole("button", { name: "Edit" }).click()
  await page.locator("#productPrice").fill("12.5")
  await page.keyboard.press("Control+c")
  await page.waitForTimeout(200)
  assert.equal(await page.locator("#productPrice").count(), 1, "Ctrl+C must not close the window")
  await app.button("Update Product").click()
  await eventually(async () => assert.equal((await app.call("getProducts", { search: "Cream" }))[0].productPrice, 12.5))

  await app.row("Cream").getByRole("button", { name: "Delete" }).click()
  await app.row("Cream").getByRole("button", { name: "Confirm" }).click()
  await eventually(async () => assert.equal(await app.row("Cream").count(), 0))
  assert.deepEqual(await app.call("getProducts", { search: "Cream" }), [])
})

test("clients: a filer needs an NTN, and records can be found, changed and deleted", async () => {
  await app.go("/clients")
  await app.button("Add New Client").click()
  await page.locator("#clientName").fill("Corner Shop")
  await page.locator("#clientNumber").fill("0355")
  await page.locator("#clientAddress").fill("Quetta")
  await page.getByText("Registered Tax Filer").click()
  await app.button("Add Client").click()
  assert.deepEqual(await app.call("getClients", { search: "Corner" }), [], "the NTN is missing")
  await page.locator("#ntnNumber").fill("7654321")
  await app.button("Add Client").click()
  await app.row("Corner Shop").waitFor()

  const search = page.getByPlaceholder("Search clients by name")
  await search.fill("quetta")
  await eventually(async () => assert.equal(await app.row("Ali Store").count(), 0))
  await app.row("Corner Shop").getByRole("button", { name: "Edit" }).click()
  await page.locator("#clientName").fill("Corner Market")
  await app.button("Update Client").click()
  await app.row("Corner Market").getByRole("button", { name: "Delete" }).click()
  await app.row("Corner Market").getByRole("button", { name: "Cancel" }).click()
  await app.row("Corner Market").getByRole("button", { name: "Delete" }).click()
  await app.row("Corner Market").getByRole("button", { name: "Confirm" }).click()
  await eventually(async () => assert.deepEqual(await app.call("getClients", { search: "Corner" }), []))
})

for (const { route, add, list, search } of [
  { route: "/field-officers", add: "Add Field Officer", list: "getFieldOfficers", search: "Search field officers" },
  { route: "/salesmen", add: "Add New Salesman", list: "getSalesmen", search: "Search salesmen" },
]) {
  test(`${route}: add, find, change and delete`, async () => {
    await app.go(route)
    await app.button(add).click()
    await page.locator("#name").fill("Bilal")
    await page.locator("#phoneNumber").fill("0366")
    await page.keyboard.press("Enter")
    await app.row("Bilal").first().waitFor()

    await page.getByPlaceholder(search).fill("0366")
    await eventually(async () => assert.equal(await page.locator("tbody tr").count(), 1))
    await app.row("Bilal").getByRole("button", { name: "Edit" }).click()
    await page.locator("#name").fill("Bilal Khan")
    await page.keyboard.press("Enter")
    await eventually(async () => assert.equal((await app.call(list, { search: "0366" }))[0].name, "Bilal Khan"))

    await app.row("Bilal Khan").getByRole("button", { name: "Delete" }).click()
    await app.row("Bilal Khan").getByRole("button", { name: "Confirm" }).click()
    await eventually(async () => assert.deepEqual(await app.call(list, { search: "0366" }), []))
  })
}

test("long lists load more when asked", async () => {
  const products = Array.from({ length: 60 }, (_, index) => ({ productName: `Item ${String(index).padStart(2, "0")}`, productPrice: 1, quantity: 1 }))
  await app.call("importProducts", products)
  await app.reload()
  await app.go("/inventory")
  await app.row("Item 00").waitFor()
  assert.equal(await app.row("Item 59").count(), 0)
  await app.button("Load More Products").click()
  await app.row("Item 59").waitFor()
})

test("a user with read-only access has no buttons to change records", async () => {
  const viewer = await app.addUser("viewer", { inventory: "read", clients: "read", fieldOfficers: "read", salesmen: "read" })
  await app.logIn(viewer)
  for (const [route, name] of [["/inventory", "Item 00"], ["/clients", "Ali Store"], ["/field-officers", "Officer One"], ["/salesmen", "Sales One"]]) {
    await app.go(route)
    await app.row(name).waitFor()
    assert.equal(await app.button(/^(Edit|Delete|Add New.*)$/).count(), 0, route)
    await page.keyboard.press("Control+a")
    assert.equal(await page.locator("form").count(), 0, `${route}: Ctrl+A opens nothing`)
  }
})

test("no screen reported an error", () => assert.deepEqual(app.errors, []))
