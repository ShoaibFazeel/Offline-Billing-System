// Starting, protecting the window, and data files that are old, edited or damaged
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { execFileSync, spawn } = require("node:child_process")
const fs = require("node:fs")
const path = require("node:path")
const electronPath = require("electron")
const { ROOT, ADMIN, openApp, addSampleRecords, createDataFolder, deleteDataFolder, eventually } = require("./app.cjs")

const getDatabase = (folder) => path.join(folder, "billing_system.sqlite")

/** Run code on the closed database file. Electron runs it, as better-sqlite3 is built for Electron. */
const editDatabase = (folder, code) => {
  const script = `const Database = require(${JSON.stringify(path.join(ROOT, "node_modules/better-sqlite3"))});
    const db = new Database(${JSON.stringify(getDatabase(folder))}); ${code}; db.close()`
  execFileSync(electronPath, ["-e", script], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } })
}
const startCopy = (folder) => {
  const child = spawn(electronPath, [ROOT, `--user-data-dir=${folder}`], { env: { ...process.env, NODE_ENV: "production" } })
  const output = { text: "" }
  child.stderr.on("data", (data) => {
    output.text += data
  })
  return { child, output }
}

test("data stays after closing, and a second copy on the same data closes itself", async () => {
  const folder = createDataFolder()
  try {
    const app = await openApp({ folder })
    await app.logIn(ADMIN)
    await addSampleRecords(app)
    const { child } = startCopy(folder)
    const code = await new Promise((resolve) => {
      const timer = setTimeout(() => {
        child.kill()
        resolve("still open")
      }, 10000)
      child.on("exit", (exitCode) => {
        clearTimeout(timer)
        resolve(exitCode)
      })
    })
    assert.equal(code, 0)
    assert.equal((await app.call("getProducts")).length, 2)
    await app.close({ keepFolder: true })

    const again = await openApp({ folder })
    assert.equal(await again.call("getSession"), null, "a login ends with the app")
    await again.logIn(ADMIN)
    assert.equal((await again.call("getClients")).length, 2)
    await again.close({ keepFolder: true })
  } finally {
    deleteDataFolder(folder)
  }
})

test("a database of an older version opens, and the default logins never come back", async () => {
  const folder = createDataFolder()
  try {
    editDatabase(folder, `
      db.exec("CREATE TABLE bills (_id TEXT PRIMARY KEY, billId INTEGER, clientId TEXT, clientName TEXT, clientAddress TEXT, fieldOfficerId TEXT, salesmanId TEXT, billDate TEXT, totalAmount REAL, items TEXT)");
      db.prepare("INSERT INTO bills VALUES('7',7,'c','Old Client','','','','2025-01-02T00:00:00.000Z',50,?)").run(JSON.stringify([{ productName: "Old", quantity: 1, rate: 50, total: 50 }]))`)
    const app = await openApp({ folder })
    await app.logIn(ADMIN)
    const [old] = await app.call("getBills")
    assert.deepEqual([old.billId, old.clientName, old.totalAmount, old.items.length], [7, "Old Client", 50, 1])
    await app.go("/bill/7")
    await app.page.getByText("Old Client").first().waitFor()
    await app.close({ keepFolder: true })

    editDatabase(folder, 'db.exec("DELETE FROM users")')
    const edited = await openApp({ folder })
    await assert.rejects(edited.call("login", { username: "admin", password: "admin" }), /missing/)
    await edited.close({ keepFolder: true })
  } finally {
    deleteDataFolder(folder)
  }
})

test("a damaged database is reported and left alone", async () => {
  const folder = createDataFolder()
  const content = "this is not a database".repeat(500)
  fs.writeFileSync(getDatabase(folder), content)
  const { child, output } = startCopy(folder)
  try {
    await eventually(() => assert.match(output.text, /The app could not start/), 15000)
    assert.equal(child.exitCode, null, "it waits with a message")
    assert.equal(fs.readFileSync(getDatabase(folder), "utf8"), content)
  } finally {
    child.kill()
    await new Promise((resolve) => (child.exitCode === null && child.signalCode === null ? child.on("exit", resolve) : resolve()))
    deleteDataFolder(folder)
  }
})

test("the window shows only the app, and File > Refresh loads it again", async () => {
  const app = await openApp()
  const start = app.page.url()
  assert.equal(await app.page.evaluate(() => String(window.open("https://example.com"))), "null")
  await app.page.evaluate(() => {
    window.location.href = "https://example.com"
  })
  await app.page.waitForTimeout(500)
  assert.equal(app.page.url(), start)
  const inlineScriptRan = await app.page.evaluate(() => {
    const script = document.createElement("script")
    script.textContent = "window.inlineScriptRan = true"
    document.body.append(script)
    return window.inlineScriptRan === true
  })
  assert.equal(inlineScriptRan, false)

  await app.page.evaluate(() => {
    window.isOldPage = true
  })
  await app.electron.evaluate(({ Menu }) => Menu.getApplicationMenu().items[0].submenu.items[0].click())
  await eventually(async () => assert.equal(await app.page.evaluate(() => window.isOldPage), undefined))
  await app.close()
})
