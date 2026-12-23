// Development runner (npm run dev). Rebuilds on save, then:
//  - src/ or index.html changed: reloads the window
//  - main.js, preload.js or services/ changed: restarts Electron
const { spawn } = require("child_process")
const fs = require("fs")
const path = require("path")
const webpack = require("webpack")
const electronPath = require("electron")

process.env.NODE_ENV = "development"
const root = path.join(__dirname, "..")
const config = require("../webpack.config.js")

let electron = null
let restarting = false

function startElectron() {
  restarting = false
  // Extra arguments are passed on, e.g. npm run dev -- --user-data-dir=C:/temp/test-data
  electron = spawn(electronPath, [".", ...process.argv.slice(2)], {
    cwd: root,
    stdio: ["inherit", "inherit", "inherit", "ipc"],
  })
  electron.on("exit", (code) => {
    electron = null
    if (restarting) startElectron()
    else process.exit(code ?? 0)
  })
}

function send(message) {
  if (electron?.connected) electron.send(message, () => {})
}

function reloadWindow() {
  if (restarting || !electron) return
  console.log("[dev] Reloading window")
  send("reload")
}

function restartElectron() {
  if (restarting || !electron) return
  console.log("[dev] Restarting app")
  restarting = true
  const current = electron
  send("quit") // lets the app close its database first
  setTimeout(() => {
    if (electron === current) current.kill()
  }, 3000)
}

let lastHash = null
webpack({ ...config, mode: "development" }).watch({}, (error, stats) => {
  if (error) {
    console.error(error)
    return
  }
  if (stats.hasErrors()) {
    console.error(stats.toString({ preset: "errors-only", colors: true }))
    console.error("[dev] Build failed. Fix the error and save again.")
    return
  }
  if (stats.hash === lastHash) return
  lastHash = stats.hash
  console.log(`[dev] Built in ${stats.endTime - stats.startTime} ms`)
  if (electron) reloadWindow()
  else startElectron()
})

// Editors can fire several events per save, so wait for them to settle
const timers = new Map()
function afterSave(action) {
  clearTimeout(timers.get(action))
  timers.set(action, setTimeout(action, 200))
}

fs.watch(root, (_event, file) => {
  if (file === "main.js" || file === "preload.js") afterSave(restartElectron)
  else if (file === "index.html") afterSave(reloadWindow)
})
fs.watch(path.join(root, "services"), () => afterSave(restartElectron))
