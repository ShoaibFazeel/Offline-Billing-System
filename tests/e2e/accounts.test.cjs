// Login, first passwords, roles, users, profile and the lock screen
const { test, before, after, afterEach } = require("node:test")
const assert = require("node:assert/strict")
const { ADMIN, TECH_ADMIN, openApp, addSampleRecords, keepScreenshot, eventually } = require("./app.cjs")

let app
let page
before(async () => {
  app = await openApp()
  page = app.page
})
after(() => app?.close())
afterEach(keepScreenshot(() => app))

const enterLogin = async (username, password) => {
  await page.locator("#username").fill(username)
  await page.locator("#password").fill(password)
  await app.button("Log In").click()
}
const chooseFirstPassword = async (current, next) => {
  await page.locator("#currentPassword").fill(current)
  await page.locator("#newPassword").fill(next)
  await page.locator("#repeatedPassword").fill(next)
  await app.button("Save and Continue").click()
  await page.getByLabel("Your account").waitFor()
}
const chooseFromAccount = async (item) => {
  await page.getByLabel("Your account").click()
  await page.getByText(item, { exact: true }).click()
}

test("the login page shows the name of the business", async () => {
  await page.getByRole("heading", { name: "Offline Billing" }).waitFor() // before one is entered
  assert.equal(await app.call("getCompanyName"), "")
})

test("a wrong password is refused", async () => {
  await enterLogin(ADMIN.username, "nope")
  await page.getByText("Wrong username or password").waitFor()
})

test("Tech Admin and Admin must choose their own password first", async () => {
  for (const { username, firstPassword, password } of [TECH_ADMIN, ADMIN]) {
    await enterLogin(username, firstPassword)
    await page.getByText("Choose a new password").waitFor()
    await assert.rejects(app.call("getProducts"), /new password/)
    await chooseFirstPassword(firstPassword, password)
    await chooseFromAccount("Log Out")
  }
  await enterLogin(ADMIN.username, ADMIN.password)
  await page.getByLabel("Your account").waitFor()
})

test("the role form keeps permissions consistent, and starts with no access", async () => {
  await chooseFromAccount("Settings")
  await app.button("Add New Role").click()
  const select = (key) => page.locator(`#permission-${key}`)
  const values = await page.locator("select[id^=permission-]").evaluateAll((selects) => selects.map(({ value }) => value))
  assert.ok(values.length > 10 && values.every((value) => value === "none"))

  await select("cancelInvoices").selectOption("write")
  assert.equal(await select("bills").inputValue(), "read")
  await select("bills").selectOption("none")
  assert.equal(await select("cancelInvoices").inputValue(), "none")

  await page.locator("#roleName").fill("Cashier")
  await select("bills").selectOption("write")
  await app.button("Create Role").click()
  await page.getByRole("heading", { name: "Cashier" }).waitFor()
})

test("an admin adds a user, and does not see the Tech Admin", async () => {
  await page.locator("#newUserName").fill("Ali")
  await page.locator("#newUserPassword").fill("first-pass")
  await app.button("Add User").click()
  await page.getByText("Must set new password").waitFor()
  assert.equal(await app.button("Delete Role").isDisabled(), true)
  assert.equal(await page.getByText(TECH_ADMIN.username).count(), 0)
  await chooseFromAccount("Log Out")
})

test("the user logs in, sees only their pages and changes their own name", async () => {
  await enterLogin("ali", "first-pass")
  await page.getByText("Choose a new password").waitFor()
  await chooseFirstPassword("first-pass", "own-secret")
  assert.deepEqual(await page.locator("nav a").allInnerTexts(), ["New Bill", "Bulk Bills", "Bill History"])
  await chooseFromAccount("My Profile")
  await page.locator("#ownUsername").fill("Ali Raza")
  await page.locator("#currentPassword").fill("own-secret")
  await app.button("Save Changes").click()
  await page.getByText("Your account was updated").first().waitFor()
  await chooseFromAccount("Log Out")
  await enterLogin("Ali Raza", "own-secret")
  await page.getByLabel("Your account").waitFor()
  await chooseFromAccount("Log Out")
})

test("each user gets their own theme when they log in", async () => {
  const isDark = () => page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches)
  const expectDark = (expected) => eventually(async () => assert.equal(await isDark(), expected))
  await enterLogin("Ali Raza", "own-secret")
  await chooseFromAccount("My Profile")
  await expectDark(false)
  await app.button("Dark").click()
  await expectDark(true)
  assert.equal(await app.button("Dark").getAttribute("aria-pressed"), "true")
  await chooseFromAccount("Log Out")
  await enterLogin(ADMIN.username, ADMIN.password)
  await page.getByLabel("Your account").waitFor()
  await expectDark(false)
  await chooseFromAccount("Log Out")
  await enterLogin("Ali Raza", "own-secret")
  await page.getByLabel("Your account").waitFor()
  await expectDark(true)
  await assert.rejects(app.call("setOwnTheme", "pink"), /light or the dark/)
  await chooseFromAccount("Log Out")
})

test("an admin turns off, resets and deletes a user, then the role", async () => {
  await enterLogin(ADMIN.username, ADMIN.password)
  await page.getByLabel("Your account").waitFor()
  await chooseFromAccount("Settings")
  await app.button(/^Cashier/).click()
  await app.button("Turn Off").click()
  await page.getByText("Turned off", { exact: true }).waitFor()
  await app.button("Reset Password").click()
  await page.getByLabel("Temporary Password").fill("temp-pass")
  await app.button("Reset").click()
  await page.getByText("Password reset").waitFor()
  await app.button("Delete").click()
  await app.button("Yes, delete user").click()
  await page.getByText("Users (0)").waitFor()
  await app.button("Delete Role").click()
  await app.button("Yes, delete role").click()
  await page.getByText("Role deleted").waitFor()
})

test("the app locks after 15 minutes without use and keeps a half-made bill", async () => {
  await addSampleRecords(app)
  await app.go("/bill/new")
  await app.pick("Search client", "ali")
  await app.enterItem("syr", 3)
  await page.keyboard.press("Control+Enter")
  await page.keyboard.press("Escape")
  await app.row("Syrup").waitFor()

  const waitMinutes = (minutes) => page.evaluate((ms) => {
    const now = Date.now
    Date.now = () => now() + ms
    window.dispatchEvent(new MouseEvent("mousemove"))
  }, minutes * 60000)
  await waitMinutes(14)
  await page.waitForTimeout(300)
  assert.equal(await page.locator("#unlock-password").count(), 0)

  await waitMinutes(16)
  await page.locator("#unlock-password").waitFor({ timeout: 15000 })
  assert.equal(await app.row("Syrup").isVisible(), false)
  await page.keyboard.press("Control+s")
  await assert.rejects(app.call("getBills"), /locked/)
  await page.locator("#unlock-password").fill("nope")
  await page.keyboard.press("Enter")
  await page.getByText("Wrong password").waitFor()
  await page.locator("#unlock-password").fill(ADMIN.password)
  await page.keyboard.press("Enter")
  await app.row("Syrup").waitFor()
  assert.deepEqual(await app.call("getBills"), [])
})

test("after 5 wrong passwords even the right one has to wait", async () => {
  for (let i = 0; i < 5; i += 1) await assert.rejects(app.call("login", { username: "admin", password: `guess${i}` }), /Wrong/)
  await assert.rejects(app.call("login", { username: "admin", password: ADMIN.password }), /Too many/)
})
