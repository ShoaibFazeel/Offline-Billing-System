// What each permission opens, on the screens and in the backend. A new permission needs a line in OPENS.
const { test, before, after, afterEach } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { ACCESS_RULES } = require("../../services/accessRules.cjs")
const { PERMISSIONS, FULL_ACCESS, hasLevel, normalizePermissions } = require("../../services/permissions.cjs")
const { ROOT, ADMIN, TECH_ADMIN, openApp, keepScreenshot } = require("./app.cjs")

const OPENS = {
  dashboard: { read: { menu: ["Dashboard"] } },
  salesSummary: { read: { menu: ["Dashboard"] } },
  bills: { read: { menu: ["Bill History"] }, write: { menu: ["New Bill", "Bulk Bills", "Bill History"] } },
  cancelInvoices: { write: { menu: ["Bill History"] } },
  reports: { read: { menu: ["Reports"] } },
  inventory: { read: { menu: ["Inventory"] }, write: { menu: ["Inventory"] } },
  profit: { read: { menu: [] }, write: { menu: ["Inventory"] } },
  clients: { read: { menu: ["Clients"] }, write: { menu: ["Clients"] } },
  fieldOfficers: { read: { menu: ["Field Officers"] }, write: { menu: ["Field Officers"] } },
  salesmen: { read: { menu: ["Salesmen"] }, write: { menu: ["Salesmen"] } },
  company: { read: { menu: [], tabs: ["Company"] }, write: { menu: [], tabs: ["Company"] } },
  application: { read: { menu: [], tabs: ["Application"] }, write: { menu: [], tabs: ["Application", "Updates"] } },
  backup: { read: { menu: [], tabs: ["Backup & Restore"] }, write: { menu: [], tabs: ["Backup & Restore"] } },
  clearData: { write: { menu: [], tabs: ["Database"] } },
}
const ALL_PAGES = ["Dashboard", "New Bill", "Bulk Bills", "Bill History", "Inventory", "Clients", "Field Officers", "Salesmen", "Reports"]
const ALL_TABS = ["Company", "Database", "Backup & Restore", "Application", "Updates"]

const ACTIONS = [...fs.readFileSync(path.join(ROOT, "preload.js"), "utf8").matchAll(/^ {2}(\w+): \([^)]*\) =>\s*ipcRenderer\.invoke\("([^"]+)"/gm)]
  .map(([, method, channel]) => ({ method, rule: ACCESS_RULES[channel] }))

let app
let clerk
before(async () => {
  app = await openApp()
  await app.logIn(ADMIN)
  clerk = await app.addUser("clerk", { dashboard: "read" })
  await app.logIn(clerk)
})
after(() => app?.close())
afterEach(keepScreenshot(() => app))

const readMenu = () => app.page.locator("nav a").allInnerTexts()
const readTabs = async () => {
  await app.go("/settings")
  if (!app.page.url().endsWith("#/settings")) return []
  const names = ["Manage Roles", "Bill Design", "Activity", ...ALL_TABS]
  const isShown = await Promise.all(names.map((name) => app.button(name).count()))
  return names.filter((_name, index) => isShown[index])
}
const setPermissions = async (permissions) => {
  await app.call("login", ADMIN)
  const role = (await app.call("getRoles")).find(({ name }) => name === "clerk role")
  await app.call("saveRole", { _id: role._id, name: role.name, permissions })
  await app.logIn(clerk)
}
/** Every action the rules don't allow must be refused, whatever is sent with it */
const checkRefusals = async (permissions, { isAdmin = false } = {}) => {
  const refused = ACTIONS.filter(({ rule }) =>
    Array.isArray(rule) ? !rule.some(([key, level]) => hasLevel(permissions, key, level)) : rule === "techAdmin" || (rule === "admin" && !isAdmin))
  for (const { method } of refused) await assert.rejects(app.call(method), /Your role does not allow this/, method)
  return refused.length
}

test("every permission and level is described in this test", () => {
  const described = Object.entries(OPENS).map(([key, levels]) => [key, ["none", ...Object.keys(levels)]])
  assert.deepEqual(described, PERMISSIONS.map(({ key, levels }) => [key, levels]))
  assert.ok(ACTIONS.length >= Object.keys(ACCESS_RULES).length)
})

for (const { key, label, levels } of PERMISSIONS) {
  for (const level of levels.slice(1)) {
    test(`${label}, ${level}: opens only its own pages, tabs and actions`, async () => {
      const permissions = normalizePermissions({ [key]: level })
      await setPermissions(permissions)
      const { menu, tabs = [] } = OPENS[key][level]
      assert.deepEqual(await readMenu(), menu)
      assert.deepEqual(await readTabs(), tabs)
      assert.ok(await checkRefusals(permissions) > 0)
    })
  }
}

test("a role with no access has only a profile", async () => {
  await setPermissions({})
  assert.deepEqual(await readMenu(), [])
  for (const route of ["/", "/bills", "/inventory", "/settings"]) {
    await app.go(route)
    assert.ok(app.page.url().endsWith("#/profile"), route)
  }
  await checkRefusals(normalizePermissions({}))
})

test("a role with every permission still has no roles, activity or bill design", async () => {
  await setPermissions(FULL_ACCESS)
  assert.deepEqual(await readMenu(), ALL_PAGES)
  assert.deepEqual(await readTabs(), ALL_TABS)
  await checkRefusals(FULL_ACCESS)
})

test("Admin has everything but the bill design, and Tech Admin has that too", async () => {
  await app.logIn(ADMIN)
  assert.deepEqual(await readMenu(), ALL_PAGES)
  assert.deepEqual(await readTabs(), ["Manage Roles", "Activity", ...ALL_TABS])
  assert.equal(await checkRefusals(FULL_ACCESS, { isAdmin: true }), 1)

  await app.logIn(TECH_ADMIN)
  assert.deepEqual(await readMenu(), ALL_PAGES)
  assert.deepEqual(await readTabs(), ["Manage Roles", "Bill Design", "Activity", ...ALL_TABS])
})

test("nothing works before logging in or while locked", async () => {
  const isPublic = ({ rule }) => rule === "public"
  await app.call("lockSession")
  for (const { method } of ACTIONS.filter((action) => !isPublic(action) && action.rule !== "signedIn")) await assert.rejects(app.call(method), /locked/, method)
  await app.call("logout")
  for (const { method } of ACTIONS.filter((action) => !isPublic(action))) await assert.rejects(app.call(method), /log in/, method)
})
