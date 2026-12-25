import toast from "react-hot-toast"
import { useSession } from "../../hooks/useSession"
import { downloadFile } from "../../printing/pdf"
import { getApiErrorMessage } from "../../services/apiError"
import { askToConfirm } from "../../services/confirm"
import dataService from "../../services/DataService"
import { SectionTitle } from "../PageParts"
import ActionCard from "./ActionCard"
import { RECORD_KINDS } from "./recordKinds"

async function exportRecords(kind, fileName, name) {
  try {
    const data = await window.api.exportData(kind)
    downloadFile(JSON.stringify(data, null, 2), fileName, "application/json")
    toast.success(`${name} exported successfully`)
  } catch (error) {
    console.error(`Error exporting ${kind}:`, error)
    toast.error(`Failed to export ${kind}`)
  }
}

/** Asks the user for a backup file. onChoose gets the file. */
function chooseFile(onChoose) {
  const input = document.createElement("input")
  input.type = "file"
  input.accept = ".json"
  input.onchange = () => input.files[0] && onChoose(input.files[0])
  input.click()
}

/** getQuestion gets the file name and its data, and returns what the user is asked before anything is replaced */
const importRecords = ({ method, name, getQuestion }) =>
  chooseFile(async (file) => {
    try {
      const data = JSON.parse(await file.text())
      const question = {
        title: `Import ${name.toLowerCase()}?`,
        message: `${getQuestion(file.name, data)} A backup of the current data is saved first.`,
        confirmLabel: "Replace and import",
      }
      if (!(await askToConfirm(question))) return
      await window.api[method](data)
      toast.success(`${name} imported successfully`)
    } catch (error) {
      console.error("Error parsing or importing data:", error)
      const message = error instanceof SyntaxError ? "This is not a backup file. Nothing was changed." : getApiErrorMessage(error)
      toast.error(message, { duration: 8000 })
    } finally {
      dataService.clearAllCache()
    }
  })

async function openBackupFolder() {
  try {
    await window.api.openBackupFolder()
  } catch (error) {
    console.error("Error opening the backup folder:", error)
    toast.error(getApiErrorMessage(error))
  }
}

export default function BackupSettings() {
  const { can } = useSession()

  const exportActions = [
    ...RECORD_KINDS.map(({ kind, label, file }) => ({ label: `Export ${label}`, onClick: () => exportRecords(kind, file, label) })),
    { label: "Export All Data", onClick: () => exportRecords("all", "billing-system-backup.json", "All data"), isMain: true },
  ]

  const importActions = [
    ...RECORD_KINDS.map((record) => ({
      label: `Import ${record.label}`,
      onClick: () =>
        importRecords({
          method: record.import,
          name: record.label,
          getQuestion: (fileName, data) =>
            `Replace all your current ${record.label.toLowerCase()} with the ${Array.isArray(data) ? data.length : 0} in "${fileName}"?`,
        }),
    })),
    {
      label: "Import All Data",
      onClick: () =>
        importRecords({
          method: "importAllData",
          name: "All data",
          getQuestion: (fileName) => `Replace ALL your current data with "${fileName}"?`,
        }),
      isMain: true,
    },
  ]

  return (
    <div>
      <SectionTitle title="Backup & Restore" subtitle="Export data to JSON files or import from previously exported backups" />
      <div className="space-y-4">
        <ActionCard
          title="Export Data"
          text="Download your data as JSON files that can be imported later."
          actions={exportActions}
        />
        <ActionCard
          title="Automatic Backups"
          text="Saved each time before data is imported or cleared. The newest 20 are kept on this computer. Load one with Import All Data."
          actions={[{ label: "Open Backup Folder", onClick: openBackupFolder }]}
        />
        {can("backup", "write") && (
          <ActionCard
            title="Import Data"
            text="Import from previously exported JSON files. This will replace your current data."
            actions={importActions}
          />
        )}
      </div>
    </div>
  )
}
