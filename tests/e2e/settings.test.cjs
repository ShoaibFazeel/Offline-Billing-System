// The Settings tabs that change or replace data
const { test, before, after, afterEach } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { ADMIN, openApp, addSampleRecords, eventually, keepScreenshot } = require("./app.cjs")

let app
let page
let records
before(async () => {
  app = await openApp()
  page = app.page
  await app.logIn(ADMIN)
  records = await addSampleRecords(app)
  await app.call("addBill", records.bill([records.item(records.syrup, 2)]))
})
after(() => app?.close())
afterEach(keepScreenshot(() => app))

const openTab = async (name) => {
  await app.go("/settings")
  await app.button(name).click()
}

test("company information is saved and shown on the dashboard", async () => {
  await openTab("Company")
  await page.locator("#companyName").fill("New Name Traders")
  await page.locator("#managerName").fill("Manager")
  await page.locator("#managerPhone").fill("0344")
  await app.button(/^Save Company/).click()
  await eventually(async () => assert.equal((await app.call("getCompanyInfo")).companyName, "New Name Traders"))
  await app.go("/")
  await page.getByText("New Name Traders").first().waitFor()
})

test("application settings are saved", async () => {
  await openTab("Application")
  await app.button("Save Application Settings").click()
  await page.getByText("Application configuration saved successfully").waitFor()
})

test("each export button downloads its records", async () => {
  await openTab("Backup & Restore")
  for (const [name, count] of [["Export Products", 2], ["Export Clients", 2], ["Export Bills", 1], ["Export Field Officers", 1], ["Export Salesmen", 1]]) {
    const file = await app.download(() => app.button(name).click())
    assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).length, count, name)
    fs.rmSync(file)
  }
})

test("a full backup survives clearing everything", async () => {
  const before = await app.call("exportData", "all")
  const file = await app.download(() => app.button("Export All Data").click())

  await openTab("Database")
  await app.button("Clear All Data").click()
  await page.getByText("All data has been deleted").waitFor()
  assert.deepEqual(await app.call("getBills"), [])

  await openTab("Backup & Restore")
  await app.chooseFile(() => app.button("Import All Data").click(), file)
  await page.getByText("All data imported successfully").waitFor()
  assert.deepEqual(await app.call("exportData", "all"), before)
})

test("a wrong file changes nothing, and saying no changes nothing", async () => {
  const products = await app.call("getProducts")
  const write = (name, content) => {
    const file = path.join(app.folder, name)
    fs.writeFileSync(file, content)
    return file
  }
  await app.chooseFile(() => app.button("Import Products").click(), write("clients.json", '[{"clientName":"A"}]'))
  await page.getByText("does not contain products").waitFor()
  await app.chooseFile(() => app.button("Import Products").click(), write("broken.json", "{"))
  await page.getByText("This is not a backup file").waitFor()

  app.state.acceptDialogs = false
  const asked = app.dialogs.length
  await app.chooseFile(() => app.button("Import Products").click(), write("products.json", '[{"productName":"Only one"}]'))
  await eventually(() => assert.equal(app.dialogs.length, asked + 1))
  await openTab("Database")
  await app.button("Clear Products").click()
  await eventually(() => assert.equal(app.dialogs.length, asked + 2))
  app.state.acceptDialogs = true
  assert.deepEqual(await app.call("getProducts"), products)
})

test("each clear button deletes only its records, after saving a backup", async () => {
  const countBackups = () => fs.readdirSync(path.join(app.folder, "backups")).length
  for (const [name, method] of [["Clear Salesmen", "getSalesmen"], ["Clear Field Officers", "getFieldOfficers"], ["Clear Bills", "getBills"], ["Clear Clients", "getClients"], ["Clear Products", "getProducts"]]) {
    const backups = countBackups()
    assert.ok((await app.call(method)).length > 0, name)
    await app.button(name).click()
    await eventually(async () => assert.deepEqual(await app.call(method), [], name))
    assert.equal(countBackups(), backups + 1, name)
  }
})

test("the activity tab lists what was done", async () => {
  await openTab("Activity")
  for (const text of ["Deleted all products", "Imported a full backup", "Created bill #1 for Ali Store"]) await page.getByText(text).first().waitFor()
})

test("the updates tab checks for updates", async () => {
  await openTab("Updates")
  await app.button("Check for Updates").click()
  await page.getByText(/Checking for updates/).first().waitFor()
})

test("no screen reported an error, apart from the refused files", () => {
  assert.deepEqual(app.errors.filter((error) => !error.startsWith("Error parsing or importing data")), [])
})
