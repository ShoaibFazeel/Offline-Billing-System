// Opens the real app for a test, always with its own empty data folder, never the user's data
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { _electron } = require("playwright-core")
const electronPath = require("electron")

const ROOT = path.join(__dirname, "../..")
const FAILURES = path.join(__dirname, "failures")
const ADMIN = { username: "admin", firstPassword: "admin", password: "admin-secret" }
const TECH_ADMIN = { username: "Shoaib", firstPassword: "techadmin", password: "tech-secret" }

const createDataFolder = () => fs.mkdtempSync(path.join(os.tmpdir(), "billing-e2e-"))
const deleteDataFolder = (folder) => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })

/** Try again until it passes, for results that show up a moment later */
async function eventually(check, timeout = 8000) {
  const end = Date.now() + timeout
  for (;;) {
    try {
      return await check()
    } catch (error) {
      if (Date.now() > end) throw error
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }
}

async function openApp({ folder = createDataFolder(), env = {} } = {}) {
  const electron = await _electron.launch({
    executablePath: electronPath,
    args: [ROOT, `--user-data-dir=${folder}`],
    colorScheme: null, // or Playwright would keep the app light
    env: { ...process.env, NODE_ENV: "production", ...env },
  })
  try {
    return await prepareApp(electron, folder)
  } catch (error) {
    electron.process().kill() // or the test would wait for it
    throw error
  }
}

async function prepareApp(electron, folder) {
  const usedFolder = await electron.evaluate(({ app }) => app.getPath("userData"))
  if (path.relative(usedFolder, folder) !== "") throw new Error(`The app must not use ${usedFolder} in a test`)

  // Nothing leaves the app: no PDF viewer, no message box that waits for a person, no update check
  await electron.evaluate(({ app, dialog, session, shell }, downloadFolder) => {
    globalThis.testLog = { opened: [], boxes: [], downloads: [], boxAnswer: 1, installed: 0 }
    shell.openPath = async (file) => {
      globalThis.testLog.opened.push(file)
      return ""
    }
    dialog.showMessageBoxSync = (...args) => {
      globalThis.testLog.boxes.push(args.at(-1).message)
      return globalThis.testLog.boxAnswer
    }
    session.defaultSession.on("will-download", (_event, item) => {
      // Each in a new file: under Playwright, replacing an existing one fails
      const { downloads } = globalThis.testLog
      const result = { file: `${downloadFolder}/${downloads.length + 1}-${item.getFilename()}`, state: "started" }
      downloads.push(result)
      item.setSavePath(result.file)
      item.once("done", (_doneEvent, state) => {
        result.state = state
      })
    })
    const { autoUpdater } = process.getBuiltinModule("module").createRequire(`${app.getAppPath()}/main.js`)("electron-updater")
    globalThis.autoUpdater = autoUpdater
    autoUpdater.checkForUpdatesAndNotify = async () => null
    autoUpdater.quitAndInstall = () => {
      globalThis.testLog.installed += 1
    }
  }, folder)

  const page = await electron.firstWindow()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()))
  page.on("dialog", (dialog) => {
    // The app asks in its own window. See answer below.
    if (dialog.type() !== "beforeunload") errors.push(`Plain pop-up: ${dialog.message()}`)
    dialog.accept().catch(() => {})
  })
  // Messages slide over the buttons at the top right. A person waits, a test clicks through them.
  await page.addInitScript(() => {
    const styles = new CSSStyleSheet()
    styles.replaceSync("[style*=\"z-index: 9999\"] * { pointer-events: none !important }")
    document.adoptedStyleSheets = [styles]
  })
  await page.reload()
  await page.waitForFunction(() => window.api)

  /** Call a backend action the way the screens do. Throws the message a user would see. */
  const call = async (method, ...args) => {
    const result = await page.evaluate(async ([name, values]) => {
      try {
        return { value: await window.api[name](...values) }
      } catch (error) {
        return { error: error.message.replace(/^Error invoking remote method '[^']+': \w*Error: /, "") }
      }
    }, [method, args])
    if (result.error !== undefined) throw new Error(result.error)
    return result.value
  }

  const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" })
  const row = (text) => page.locator("tr", { hasText: text })
  const go = async (route) => {
    await page.evaluate((hash) => {
      window.location.hash = hash
    }, `#${route}`)
    await page.waitForTimeout(300)
  }
  const reload = async () => {
    await page.reload()
    await page.waitForFunction(() => window.api)
  }

  /** Log in without the screens, choosing a new password the first time */
  const logIn = async ({ username, password, firstPassword }) => {
    await call("logout")
    const isFirst = firstPassword !== undefined && (await call("login", { username, password: firstPassword }).then(() => true, () => false))
    if (isFirst) await call("updateOwnAccount", { currentPassword: firstPassword, newPassword: password })
    else await call("login", { username, password })
    await reload()
    await page.getByLabel("Your account").waitFor()
  }

  /** Create a role with one user, as an admin who is logged in */
  const addUser = async (username, permissions) => {
    const roleId = await call("saveRole", { name: `${username} role`, permissions })
    await call("addUser", { username, password: "first-pass", roleId })
    return { username, firstPassword: "first-pass", password: "own-secret" }
  }

  const pick = async (placeholder, text) => {
    await page.getByPlaceholder(placeholder).first().fill(text)
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
  }

  /** Answer the question that the app asks, and return its title */
  const answer = async (isYes) => {
    const dialog = page.getByRole("alertdialog")
    const title = await dialog.getByRole("heading").innerText()
    await dialog.getByRole("button").nth(isYes ? -1 : 1).click()
    await dialog.waitFor({ state: "detached" })
    return title
  }

  const waitForFocus = (selector) => page.waitForFunction((target) => document.activeElement?.matches(target), selector)

  /** Open the item window of a bill, choose a product and type its quantity. The window stays open. */
  const enterItem = async (product, quantity) => {
    await page.keyboard.press("Control+Shift+A")
    await waitForFocus('[placeholder^="Type product name"]')
    await pick("Type product name", product)
    await waitForFocus("#item-quantity") // the client's last price is loaded by then
    await page.keyboard.type(String(quantity))
  }

  const testLog = () => electron.evaluate(() => globalThis.testLog)

  /** The path of the file that the click downloads */
  const download = async (click) => {
    const count = (await testLog()).downloads.length
    await click()
    return eventually(async () => {
      const result = (await testLog()).downloads[count]
      if (result?.state !== "completed") throw new Error(`The download is ${result?.state || "not started"}`)
      return result.file
    })
  }

  const chooseFile = async (click, file) => {
    const chooser = page.waitForEvent("filechooser")
    await click()
    await (await chooser).setFiles(file)
  }

  /** Close the app. The folder can stay for a test that opens it again. */
  const close = async ({ keepFolder = false } = {}) => {
    await electron.evaluate(() => {
      globalThis.testLog.boxAnswer = 1 // leave without saving
    })
    await electron.close()
    if (!keepFolder) deleteDataFolder(folder)
  }

  return { electron, page, folder, errors, call, button, row, go, reload, logIn, addUser, pick, answer, waitForFocus, enterItem, download, chooseFile, testLog, close }
}

/** The records most tests need. Syrup has limited stock and a purchase price, Tablet has neither. */
async function addSampleRecords({ call, reload }) {
  const ali = await call("addClient", { clientName: "Ali Store", clientNumber: "0300111", clientAddress: "Lahore", isFiler: false })
  const sara = await call("addClient", { clientName: "Sara Mart", clientNumber: "0300222", clientAddress: "Multan", isFiler: true, ntnNumber: "1234567-8" })
  const officer = await call("addFieldOfficer", { name: "Officer One", phoneNumber: "0311" })
  const salesman = await call("addSalesman", { name: "Sales One", phoneNumber: "0322" })
  const syrup = await call("addProduct", { productName: "Syrup", companyName: "Acme", productPrice: 100, purchasePrice: 60, quantity: 20, hasInfiniteQuantity: false })
  const tablet = await call("addProduct", { productName: "Tablet", companyName: "Beta", productPrice: 50, hasInfiniteQuantity: true })
  await call("updateCompanyInfo", { companyName: "Test Company", companyAddress: "Test Street", ownerName: "Owner", ownerPhone: "0333" })
  await reload()

  const item = (product, quantity, changes) => ({ productId: product._id, productName: product.productName, companyName: product.companyName, quantity, rate: product.productPrice, discount: 0, extraDiscount: 0, isBonus: false, ...changes })
  const bill = (items, changes) => ({
    clientId: ali._id, clientName: ali.clientName, clientAddress: ali.clientAddress,
    fieldOfficerId: officer._id, salesmanId: salesman._id, billDate: "2026-12-24", items, ...changes,
  })
  return { ali, sara, officer, salesman, syrup, tablet, item, bill }
}

/** Keep a picture of the screen when a test fails. Use as afterEach. */
const keepScreenshot = (getApp) => async (context) => {
  if (context.passed !== false || !getApp()) return
  fs.mkdirSync(FAILURES, { recursive: true })
  await getApp().page.screenshot({ path: path.join(FAILURES, `${context.name.replace(/\W+/g, "-").slice(0, 60)}.png`) }).catch(() => {})
}

module.exports = { ROOT, ADMIN, TECH_ADMIN, openApp, addSampleRecords, createDataFolder, deleteDataFolder, eventually, keepScreenshot }
