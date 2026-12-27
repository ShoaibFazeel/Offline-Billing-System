const fs = require("fs")
const path = require("path")

/**
 * PDFs opened in the computer's own viewer. They hold client details, so they are deleted when the
 * app closes, or else at the next start. openPath shows a file and returns what went wrong, if anything.
 */
function createOpenedPdfs({ folder, openPath }) {
  async function open(base64) {
    const file = path.join(folder, `invoice_${Date.now()}.pdf`)
    await fs.promises.mkdir(folder, { recursive: true })
    await fs.promises.writeFile(file, Buffer.from(base64, "base64"))
    const problem = await openPath(file)
    if (problem) throw new Error(problem)
  }

  function deleteAll() {
    if (!fs.existsSync(folder)) return
    for (const name of fs.readdirSync(folder)) {
      try {
        fs.rmSync(path.join(folder, name))
      } catch {
        // Still open in the PDF viewer: the next start deletes it
      }
    }
  }

  return { open, deleteAll }
}

module.exports = { createOpenedPdfs }
