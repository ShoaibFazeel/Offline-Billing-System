// Checks that a feature is connected everywhere it has to be. AGENTS.md explains each step.
const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const Database = require("better-sqlite3")
const { ACCESS_RULES } = require("../services/accessRules.cjs")
const { createAccounts } = require("../services/Accounts.cjs")
const { createActivityLog } = require("../services/ActivityLog.cjs")
const { createSchema } = require("../services/BillStore.cjs")
const { KINDS } = require("../services/RecordImporter.cjs")
const { PERMISSIONS, FULL_ACCESS, normalizePermissions } = require("../services/permissions.cjs")

const ROOT = path.join(__dirname, "..")
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8")
const findAll = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1])
const sorted = (values) => [...new Set(values)].sort()

const preload = read("preload.js")
const appScreens = read("src/App.js")
const pageAccess = [...read("src/services/access.js").matchAll(/path: "([^"]+)", permission: "([^"]+)", level: "([^"]+)"/g)]
  .map(([, route, permission, level]) => ({ route, permission, level }))

test("the screens can call exactly the actions that have an access rule", () => {
  assert.deepEqual(sorted(findAll(preload, /invoke\("([^"]+)"/g)), sorted(Object.keys(ACCESS_RULES)))
})

test("every permission is complete and is checked by the backend", () => {
  const main = read("main.js")
  const usedInRules = new Set(Object.values(ACCESS_RULES).filter(Array.isArray).flat().map(([key]) => key))
  for (const { key, group, label, description, levels } of PERMISSIONS) {
    assert.ok(group && label && description, `${key} needs a group, label and description for the role form`)
    assert.equal(levels[0], "none", key)
    assert.ok(usedInRules.has(key) || main.includes(`can("${key}"`), `nothing in the backend checks "${key}"`)
  }
})

test("a new permission is off for every role, and on for Admin and Tech Admin", () => {
  const db = new Database(":memory:")
  createSchema(db)
  const accounts = createAccounts(db)
  accounts.login({ username: "admin", password: "admin" })
  accounts.updateOwnAccount({ currentPassword: "admin", newPassword: "admin-secret" })
  const roleId = accounts.saveRole({ name: "Everything", permissions: FULL_ACCESS })
  const findPermissions = () => accounts.getRoles().find((role) => role._id === roleId).permissions

  for (const { key, levels } of PERMISSIONS) {
    // A role saved before this permission existed has no value for it
    const { [key]: _missing, ...older } = FULL_ACCESS
    db.prepare("UPDATE roles SET permissions = ? WHERE _id = ?").run(JSON.stringify(older), roleId)
    assert.equal(normalizePermissions({})[key], "none", key)
    // One that another permission requires comes back with that permission
    const isRequired = PERMISSIONS.some(({ requires }) => Object.values(requires || {}).some((needed) => key in needed))
    if (!isRequired) assert.equal(findPermissions()[key], "none", key)
    assert.equal(accounts.can(key, levels.at(-1)), true, `Admin has ${key}`)
  }

  accounts.login({ username: "Shoaib", password: "techadmin" })
  accounts.updateOwnAccount({ currentPassword: "techadmin", newPassword: "tech-secret" })
  for (const { key, levels } of PERMISSIONS) assert.equal(accounts.can(key, levels.at(-1)), true, `Tech Admin has ${key}`)
  db.close()
})

test("every page is protected and every menu link leads to a page", () => {
  const OPEN_PAGES = ["/settings", "/profile"] // Settings checks its own tabs, and everyone has a profile
  const routes = [...appScreens.matchAll(/<Route path="([^"]+)" element=\{(?:<Page path="([^"]+)">)?/g)]
  assert.ok(routes.length > 5)
  for (const [, route, protectedAs] of routes) {
    if (OPEN_PAGES.includes(route)) continue
    assert.ok(pageAccess.some((page) => page.route === protectedAs), `${route} needs <Page path> with an entry in PAGE_ACCESS`)
  }
  assert.deepEqual(sorted(findAll(appScreens, /<NavLink to="([^"]+)"/g)), sorted(pageAccess.map(({ route }) => route)))
  for (const { route, permission, level } of pageAccess) {
    assert.ok(PERMISSIONS.find(({ key }) => key === permission)?.levels.includes(level), route)
  }
})

test("every table is in the backup, or is left out on purpose", () => {
  const NOT_IN_BACKUP = {
    roles: "each computer has its own logins",
    users: "each computer has its own logins",
    activity_log: "it describes this computer's users",
    settings: "only the company and application settings are in it",
    client_products: "made again from the bills",
  }
  const db = new Database(":memory:")
  createSchema(db)
  createAccounts(db)
  createActivityLog(db, () => "")
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map(({ name }) => name)
  db.close()
  const inBackup = Object.values(KINDS).map(({ table }) => table)
  assert.deepEqual(sorted(tables), sorted([...inBackup, ...Object.keys(NOT_IN_BACKUP)]))
})

test("every backend file is packed into the installer", () => {
  const { build } = JSON.parse(read("package.json"))
  assert.ok(build.files.includes("services/*.cjs"))
  for (const file of ["main.js", "preload.js", ...fs.readdirSync(path.join(ROOT, "services")).map((name) => `services/${name}`)]) {
    assert.ok(file.endsWith(".js") || file.endsWith(".cjs"), `${file} would not be packed`)
    for (const required of findAll(read(file), /require\("(\.[^"]+)"\)/g)) {
      const target = path.posix.join(path.posix.dirname(file), required)
      assert.match(target, /^services\/[^/]+\.cjs$/, `${file} needs ${required}`)
    }
  }
})

test("every backend action is used in a test of the real app", () => {
  const folder = path.join(__dirname, "e2e")
  const tests = fs.readdirSync(folder).filter((name) => name.endsWith(".test.cjs")).map((name) => read(`tests/e2e/${name}`)).join("\n")
  const FROM_THE_BANNER = ["onUpdateStatus", "installUpdate"] // tested by clicking the update banner
  const missing = findAll(preload, /^ {2}(\w+): \(/gm).filter((method) => !tests.includes(`"${method}"`) && !FROM_THE_BANNER.includes(method))
  assert.deepEqual(missing, [], "add a test for these in tests/e2e")
})

test("the files named in AGENTS.md exist", () => {
  const files = findAll(read("AGENTS.md"), /`((?:src|services|tests|scripts|\.github)\/[\w./-]+|main\.js|preload\.js|index\.html)`/g)
  assert.ok(files.length > 10)
  for (const file of files) assert.ok(fs.existsSync(path.join(ROOT, file)), file)
})
