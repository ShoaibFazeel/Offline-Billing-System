const { test, beforeEach, afterEach } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const Database = require("better-sqlite3")
const { createSchema } = require("../services/Database.cjs")
const { createAccounts } = require("../services/Accounts.cjs")
const { ACCESS_RULES } = require("../services/accessRules.cjs")
const { PERMISSIONS, NO_ACCESS, FULL_ACCESS, changePermission, normalizePermissions } = require("../services/permissions.cjs")

let db
let accounts

const open = (oldLogin) => {
  db = new Database(":memory:")
  createSchema(db)
  if (oldLogin) db.prepare("INSERT INTO settings(type,data) VALUES('credentials',?)").run(JSON.stringify(oldLogin))
  accounts = createAccounts(db)
}
const logInAsAdmin = () => {
  accounts.login({ username: "admin", password: "admin" })
  accounts.updateOwnAccount({ currentPassword: "admin", newPassword: "admin-secret" })
}
/** Creates a role with one user who has already chosen their own password, and logs in as them */
const logInWithRole = (permissions) => {
  logInAsAdmin()
  const roleId = accounts.saveRole({ name: "Cashier", permissions })
  const userId = accounts.addUser({ username: "Ali", password: "first-pass", roleId })
  accounts.login({ username: "Ali", password: "first-pass" })
  accounts.updateOwnAccount({ currentPassword: "first-pass", newPassword: "own-pass" })
  return { roleId, userId }
}
const isAllowed = (channel) => {
  try {
    accounts.authorize(ACCESS_RULES[channel])
    return true
  } catch {
    return false
  }
}

beforeEach(() => open())
afterEach(() => db.close())

test("the first logins must choose a new password before doing anything else", () => {
  for (const login of [{ username: "Shoaib", password: "techadmin" }, { username: "ADMIN", password: "admin" }]) {
    assert.equal(accounts.login(login).mustChangePassword, true)
    assert.equal(isAllowed("get-bills"), false)
    assert.equal(isAllowed("get-roles"), false)
    assert.throws(() => accounts.updateOwnAccount({ currentPassword: login.password }), /new password/)
    assert.throws(() => accounts.updateOwnAccount({ currentPassword: login.password, newPassword: "short" }), /6 characters/)
    accounts.updateOwnAccount({ currentPassword: login.password, newPassword: "my-own-secret" })
    assert.equal(isAllowed("get-bills"), true)
    assert.equal(isAllowed("get-roles"), true)
  }
})

test("an admin login changed in an older version is kept, and its plain text copy is removed", () => {
  db.close()
  open({ username: " Bilal ", password: "abc" })
  assert.equal(accounts.login({ username: "bilal", password: "abc" }).mustChangePassword, false)
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM settings WHERE type = 'credentials'").get().count, 0)
  assert.equal(JSON.stringify(db.prepare("SELECT * FROM users").all()).includes("abc\""), false)
})

test("an old admin called like the Tech Admin keeps the name", () => {
  db.close()
  open({ username: "shoaib", password: "abc" })
  assert.equal(accounts.login({ username: "shoaib", password: "abc" }).roleName, "Admin")
  assert.equal(accounts.login({ username: "techadmin", password: "techadmin" }).isTechAdmin, true)
})

test("opening the database again keeps users and passwords", () => {
  logInAsAdmin()
  const reopened = createAccounts(db)
  assert.equal(reopened.getSession(), null)
  assert.throws(() => reopened.login({ username: "admin", password: "admin" }), /Wrong/)
  assert.equal(reopened.login({ username: "admin", password: "admin-secret" }).isAdmin, true)
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM users").get().count, 2)
})

test("nothing but the login works without logging in", () => {
  const open = Object.keys(ACCESS_RULES).filter(isAllowed)
  assert.deepEqual(open.sort(), ["get-app-config", "get-company-name", "get-session", "login", "logout", "unlock-session"])
  logInAsAdmin()
  accounts.logout()
  assert.equal(isAllowed("get-bills"), false)
  assert.throws(() => accounts.login({ username: "admin", password: "admin" }), /Wrong/)
  assert.throws(() => accounts.login({ username: "admin" }), /Wrong/)
  assert.throws(() => accounts.login(), /Wrong/)
})

test("a role can do exactly what it was given", () => {
  logInWithRole({ inventory: "read", bills: "write" })
  for (const channel of ["get-products", "add-bill", "update-bill", "get-clients", "open-pdf"]) assert.equal(isAllowed(channel), true, channel)
  for (const channel of ["add-product", "cancel-bill", "add-client", "get-dashboard-stats", "export-data", "import-bills", "clear-bills", "update-company-info", "get-roles", "save-role", "add-user"]) {
    assert.equal(isAllowed(channel), false, channel)
  }
  assert.equal(accounts.can("profit", "read"), false)
})

test("every user has their own theme, and the login page keeps the last one", () => {
  assert.equal(accounts.getLastTheme(), "light")
  logInWithRole({ bills: "read" })
  assert.equal(accounts.getSession().theme, "light")
  assert.equal(accounts.setOwnTheme("dark").theme, "dark")
  assert.throws(() => accounts.setOwnTheme("pink"), /light or the dark/)
  accounts.login({ username: "admin", password: "admin-secret" })
  assert.deepEqual([accounts.getSession().theme, accounts.getLastTheme()], ["light", "light"])
  accounts.login({ username: "Ali", password: "own-pass" })
  accounts.logout()
  assert.equal(accounts.getLastTheme(), "dark")
})

test("users of a database from before the themes get the light one", () => {
  db.exec("ALTER TABLE users DROP COLUMN theme")
  accounts = createAccounts(db)
  assert.equal(accounts.login({ username: "admin", password: "admin" }).theme, "light")
})

test("a role with full access still cannot manage roles and users", () => {
  logInWithRole(FULL_ACCESS)
  const blocked = Object.keys(ACCESS_RULES).filter((channel) => !isAllowed(channel))
  assert.deepEqual(blocked, Object.keys(ACCESS_RULES).filter((channel) => ["admin", "techAdmin"].includes(ACCESS_RULES[channel])))
})

test("changes to a role or user apply to someone who is logged in", () => {
  const { roleId, userId } = logInWithRole({ clients: "write" })
  assert.equal(isAllowed("add-client"), true)
  db.prepare("UPDATE roles SET permissions = '{}' WHERE _id = ?").run(roleId)
  assert.equal(isAllowed("add-client"), false)
  db.prepare("UPDATE users SET isActive = 0 WHERE _id = ?").run(userId)
  assert.equal(accounts.getSession(), null)
})

test("an admin manages users, who choose a new password after a reset", () => {
  const { userId } = logInWithRole({ clients: "read" })
  accounts.login({ username: "admin", password: "admin-secret" })
  accounts.updateUser({ _id: userId, isActive: false })
  assert.throws(() => accounts.login({ username: "Ali", password: "own-pass" }), /turned off/)

  accounts.login({ username: "admin", password: "admin-secret" })
  accounts.updateUser({ _id: userId, isActive: true })
  accounts.resetUserPassword({ _id: userId, password: "reset-pass" })
  assert.throws(() => accounts.login({ username: "Ali", password: "own-pass" }), /Wrong/)
  assert.equal(accounts.login({ username: "Ali", password: "reset-pass" }).mustChangePassword, true)
})

test("usernames and role names are unique, whatever the capitals", () => {
  const { roleId } = logInWithRole({ clients: "read" })
  assert.throws(() => accounts.addUser({ username: "ALI", password: "first-pass", roleId }), /already used/)
  assert.throws(() => accounts.updateOwnAccount({ username: "Admin", currentPassword: "own-pass" }), /already used/)
  assert.throws(() => accounts.saveRole({ name: "cashier", permissions: {} }), /already exists/)
  assert.throws(() => accounts.saveRole({ name: "ADMIN", permissions: {} }), /already exists/)
})

test("a role is deleted only when it has no users", () => {
  const { roleId, userId } = logInWithRole({ clients: "read" })
  accounts.login({ username: "admin", password: "admin-secret" })
  assert.throws(() => accounts.deleteRole(roleId), /Move or delete/)
  accounts.updateUser({ _id: userId, roleId: "admin" })
  accounts.deleteRole(roleId)
  assert.deepEqual(accounts.getRoles().map((role) => role.name), ["Admin"])
})

test("an admin cannot see or change the Tech Admin, the built-in roles or their own access", () => {
  logInAsAdmin()
  const techAdminId = db.prepare("SELECT _id FROM users WHERE roleId = 'tech-admin'").get()._id
  const ownId = accounts.getSession().userId
  assert.equal(JSON.stringify(accounts.getRoles()).includes("Shoaib"), false)
  for (const _id of [techAdminId, ownId]) {
    assert.throws(() => accounts.updateUser({ _id, isActive: false }))
    assert.throws(() => accounts.resetUserPassword({ _id, password: "new-secret" }))
    assert.throws(() => accounts.deleteUser(_id))
  }
  assert.throws(() => accounts.addUser({ username: "Eve", password: "first-pass", roleId: "tech-admin" }))
  for (const _id of ["admin", "tech-admin"]) {
    assert.throws(() => accounts.saveRole({ _id, name: "Other", permissions: {} }))
    assert.throws(() => accounts.deleteRole(_id))
  }
})

test("the Tech Admin can reset the Admin's password", () => {
  accounts.login({ username: "Shoaib", password: "techadmin" })
  accounts.updateOwnAccount({ currentPassword: "techadmin", newPassword: "my-own-secret" })
  const [admin] = accounts.getRoles()[0].users
  accounts.resetUserPassword({ _id: admin._id, password: "forgotten" })
  assert.equal(accounts.login({ username: "admin", password: "forgotten" }).mustChangePassword, true)
})

test("permissions that need others are kept consistent", () => {
  const withCancel = changePermission(NO_ACCESS, "cancelInvoices", "write")
  assert.equal(withCancel.bills, "read")
  assert.equal(changePermission(withCancel, "bills", "none").cancelInvoices, "none")
  const withPrices = changePermission(NO_ACCESS, "profit", "write")
  assert.equal(withPrices.inventory, "write")
  assert.equal(changePermission(withPrices, "inventory", "read").profit, "read")
  assert.deepEqual(normalizePermissions({ reports: "write", unknown: "write", clients: "admin" }), NO_ACCESS)
  assert.deepEqual(normalizePermissions(FULL_ACCESS), FULL_ACCESS)
})

test("every backend action has an access rule with real permissions", () => {
  const source = fs.readFileSync(path.join(__dirname, "../main.js"), "utf8")
  // Imports and clears are listed in objects: "import-products": "products"
  const channels = [...source.matchAll(/^handle\("([^"]+)"|^  "((?:import|clear)-[a-z-]+)": /gm)].map((match) => match[1] || match[2])
  assert.deepEqual(channels.sort(), Object.keys(ACCESS_RULES).sort())
  assert.equal((source.match(/ipcMain\.(handle|on)\(/g) || []).length, 1)
  for (const rule of Object.values(ACCESS_RULES).filter(Array.isArray)) {
    for (const [key, level] of rule) assert.ok(PERMISSIONS.find((permission) => permission.key === key).levels.includes(level))
  }
})

test("only Tech Admin can change the bill designs, and everyone can print with them", () => {
  open()
  logInAsAdmin()
  assert.equal(isAllowed("save-print-designs"), false)
  assert.equal(isAllowed("get-print-designs"), true)
  accounts.login({ username: "Shoaib", password: "techadmin" })
  assert.equal(isAllowed("save-print-designs"), false, "not before the first password is changed")
  accounts.updateOwnAccount({ currentPassword: "techadmin", newPassword: "tech-secret" })
  assert.equal(isAllowed("save-print-designs"), true)
  accounts.logout()
  assert.equal(isAllowed("get-print-designs"), false)
})

test("wrong passwords make the wait longer, also after a restart", () => {
  let time = Date.parse("2026-12-24T10:00:00Z")
  const openAgain = () => createAccounts(db, { now: () => time })
  logInAsAdmin()
  let app = openAgain()
  const guess = () => app.login({ username: "admin", password: "guess" })
  const logIn = () => app.login({ username: "admin", password: "admin-secret" })

  for (let i = 0; i < 5; i += 1) assert.throws(guess, /Wrong username/)
  assert.throws(logIn, /30 seconds/)
  app = openAgain()
  assert.throws(logIn, /Too many/)

  time += 30_000
  assert.throws(guess, /Wrong username/)
  assert.throws(logIn, /60 seconds/)

  time += 60_000
  assert.equal(logIn().isAdmin, true)
  assert.throws(guess, /Wrong username/, "a correct password starts the count again")

  for (let i = 0; i < 20; i += 1) {
    time += 15 * 60_000
    assert.throws(guess, /Wrong username/)
  }
  time -= 365 * 24 * 60 * 60_000
  assert.throws(logIn, /15 minutes/, "a clock that was turned back does not lock for a year")
})

test("unknown usernames count as wrong passwords", () => {
  for (let i = 0; i < 5; i += 1) assert.throws(() => accounts.login({ username: `user${i}`, password: "x" }), /Wrong/)
  assert.throws(() => accounts.login({ username: "admin", password: "admin" }), /Too many/)
})

test("nothing works while the app is locked", () => {
  logInAsAdmin()
  accounts.lock()
  assert.equal(accounts.getSession().isLocked, true)
  assert.throws(() => accounts.authorize(ACCESS_RULES["get-bills"]), /locked/)
  assert.throws(() => accounts.authorize(ACCESS_RULES["update-own-account"]), /locked/)
  assert.throws(() => accounts.unlock("guess"), /Wrong password/)
  assert.equal(accounts.unlock("admin-secret").isLocked, false)
  assert.equal(isAllowed("get-bills"), true)
  accounts.logout()
  accounts.lock()
  assert.equal(accounts.unlock("admin-secret"), null)
})

test("deleting users from the file does not bring the default logins back", () => {
  logInAsAdmin()
  db.prepare("DELETE FROM users").run()
  accounts = createAccounts(db)
  assert.throws(() => accounts.login({ username: "admin", password: "admin" }), /missing/)
})
