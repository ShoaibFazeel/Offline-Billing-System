import toast from "react-hot-toast"
import { getApiErrorMessage } from "../../services/apiError"
import dataService from "../../services/DataService"
import { SectionTitle } from "../PageParts"
import ActionCard from "./ActionCard"
import { RECORD_KINDS } from "./recordKinds"

async function clearRecords(label, method, doneText) {
  if (!window.confirm(`Are you sure you want to delete all ${label}? A backup is saved first, under Backup & Restore.`)) return
  try {
    await window.api[method]()
    toast.success(doneText)
  } catch (error) {
    console.error(`Error clearing ${label}:`, error)
    toast.error(getApiErrorMessage(error))
  } finally {
    dataService.clearAllCache()
  }
}

export default function DatabaseSettings() {
  return (
    <div>
      <SectionTitle title="Database Management" subtitle="Clear specific records. A backup is saved first, under Backup & Restore." />
      <div className="space-y-6">
        <ActionCard
          color="amber"
          title="Clear Specific Data"
          text="This removes the selected records. Invoice numbers continue where they were."
          actions={RECORD_KINDS.map(({ label, clear }) => ({
            label: `Clear ${label}`,
            onClick: () => clearRecords(label.toLowerCase(), clear, `All ${label.toLowerCase()} have been deleted`),
          }))}
        />
        <ActionCard
          color="red"
          title="⚠️ Danger Zone"
          text="Warning: This deletes ALL records, and invoice numbers start again at 1. Users, roles and settings stay."
          actions={[
            { label: "Clear All Data", onClick: () => clearRecords("data", "clearAllData", "All data has been deleted"), isMain: true },
          ]}
        />
      </div>
    </div>
  )
}
