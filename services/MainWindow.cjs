const path = require("path")
const { fileURLToPath } = require("url")
const { app, BrowserWindow, Menu, nativeTheme, dialog, shell } = require("electron")

const ROOT = path.join(__dirname, "..")

/** Whether an address is the app itself, on any of its screens */
function isAppPage(url) {
  try {
    return path.relative(fileURLToPath(url), path.join(ROOT, "index.html")) === ""
  } catch {
    return false
  }
}

function createMenu(window) {
  const showAbout = () =>
    dialog.showMessageBox(window, {
      title: "About Offline Billing System",
      type: "info",
      message: `Offline Billing System\nVersion ${app.getVersion()}`,
      detail: "Desktop billing and inventory management application.",
    })

  return Menu.buildFromTemplate([
    {
      label: "File",
      submenu: [
        { label: "Refresh", click: () => window.webContents.reload() },
        { label: "Exit", click: () => app.quit() },
      ],
    },
    { label: "Help", submenu: [{ label: "About", click: showAbout }] },
  ])
}

function askToLeaveUnsavedWork(window) {
  const choice = dialog.showMessageBoxSync(window, {
    type: "warning",
    message: "You have work that is not saved. Leave without saving it?",
    buttons: ["Stay", "Leave without saving"],
    defaultId: 0,
    cancelId: 0,
  })
  return choice === 1
}

function createMainWindow() {
  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#12100e" : "#b3a391", // until the screen is drawn
    // The installed app has the icon in its .exe file
    icon: app.isPackaged ? undefined : path.join(ROOT, "build-resources", "icon.ico"),
    // Windows draws a white line under a visible menu in dark mode. The Alt key still shows the menu.
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(ROOT, "preload.js"),
    },
  })

  // Any other page would get the logged-in user's access to the data
  for (const eventName of ["will-navigate", "will-frame-navigate", "will-redirect"]) {
    window.webContents.on(eventName, (event) => {
      if (!isAppPage(event.url)) event.preventDefault()
    })
  }
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }))
  window.webContents.on("will-prevent-unload", (event) => {
    if (askToLeaveUnsavedWork(window)) event.preventDefault() // ignores the page's request to stay
  })

  window.loadFile(path.join(ROOT, "index.html"))
  Menu.setApplicationMenu(createMenu(window))
  if (process.env.NODE_ENV === "development") window.webContents.openDevTools()
  return window
}

/** Without this, a damaged database would leave the app running with nothing on the screen */
function showStartupError(error, databaseFile) {
  console.error("The app could not start:", error)
  const choice = dialog.showMessageBoxSync({
    type: "error",
    title: "Offline Billing System",
    message: "Your billing data could not be opened",
    detail:
      `The data file may be damaged or used by another program. Nothing was deleted.\n\n` +
      `Please don't delete anything yourself and contact support. ` +
      `Automatic backups, if there are any, are in the "backups" folder next to the data file.\n\n` +
      `File: ${databaseFile}\nProblem: ${error?.message || error}`,
    buttons: ["Close", "Open Data Folder"],
    defaultId: 0,
    cancelId: 0,
  })
  if (choice === 1) shell.openPath(path.dirname(databaseFile)).finally(() => app.exit(1))
  else app.exit(1)
}

module.exports = { createMainWindow, isAppPage, showStartupError }
