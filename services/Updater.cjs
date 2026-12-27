const { autoUpdater } = require("electron-updater")

const FIRST_CHECK_DELAY = 10000
// The events that the update banner shows
const REPORTED_EVENTS = ["update-available", "download-progress", "update-downloaded"]
const isDevelopment = process.env.NODE_ENV === "development"

/** Downloads new versions from GitHub Releases. report(type, payload) tells the screens about it. */
function createUpdater(report) {
  // A failed check, such as without internet, is reported by the "error" event
  const checkInBackground = () =>
    autoUpdater.checkForUpdatesAndNotify().catch((error) => console.error("Failed to check for updates:", error))

  function start() {
    if (isDevelopment) return
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = false
    for (const type of REPORTED_EVENTS) autoUpdater.on(type, (info) => report(type, info))
    autoUpdater.on("error", (error) => report("error", { message: error?.message || String(error) }))
    setTimeout(checkInBackground, FIRST_CHECK_DELAY)
  }

  /** Returns a message for the user. The result comes later, through report. */
  function check() {
    if (isDevelopment) return { message: "Auto-updates are disabled in development mode." }
    checkInBackground()
    return { message: "Checking for updates in the background..." }
  }

  const install = () => autoUpdater.quitAndInstall(true, true)

  return { start, check, install }
}

module.exports = { createUpdater }
