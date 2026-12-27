const fs = require("fs")
const path = require("path")

const MAX_BACKUPS = 20

/**
 * A full backup file, made automatically before data is replaced or deleted. It can be loaded again
 * with Import All Data. Only the newest ones are kept.
 */
function createSafetyBackups({ folder, readAllData }) {
  /** Runs the change after saving a backup. When the change is refused, its backup is not needed. */
  function saveBefore(reason, change) {
    fs.mkdirSync(folder, { recursive: true })
    const time = new Date().toISOString().replace(/[:.]/g, "-")
    const file = path.join(folder, `backup-${time}-before-${reason}.json`)
    fs.writeFileSync(file, JSON.stringify(readAllData(), null, 2))

    let result
    try {
      result = change()
    } catch (error) {
      fs.rmSync(file, { force: true })
      throw error
    }

    const files = fs.readdirSync(folder).filter((name) => /^backup-.*\.json$/.test(name)).sort()
    for (const name of files.slice(0, -MAX_BACKUPS)) fs.rmSync(path.join(folder, name), { force: true })
    return result
  }

  return { folder, saveBefore }
}

module.exports = { createSafetyBackups }
