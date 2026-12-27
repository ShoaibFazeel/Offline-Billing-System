import toast from "react-hot-toast"
import { getApiErrorMessage } from "../../services/apiError"
import { askToConfirm } from "../../services/confirm"
import dataService from "../../services/DataService"
import { SectionTitle } from "../PageParts"
import ActionCard from "./ActionCard"
import { RECORD_KINDS } from "./recordKinds"

async function clearRecords(label, method, doneText) {
  const question = {
    title: `Delete all ${label}?`,
    message: "A backup is saved first. You find it under Backup & Restore.",
    confirmLabel: `Delete all ${label}`,
  }
  if (!(await askToConfirm(question))) return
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
      <div className="space-y-4">
        <ActionCard
          title="Clear Specific Data"
          text="This removes the selected records. Invoice numbers continue where they were."
          actions={RECORD_KINDS.map(({ label, clear }) => ({
            label: `Clear ${label}`,
            onClick: () => clearRecords(label.toLowerCase(), clear, `All ${label.toLowerCase()} have been deleted`),
          }))}
        />
        <ActionCard
          isDanger
          title="Danger Zone"
          text="Warning: This deletes ALL records, and invoice numbers start again at 1. Users, roles and settings stay."
          actions={[
            { label: "Clear All Data", onClick: () => clearRecords("data", "clearAllData", "All data has been deleted"), isMain: true },
          ]}
        />
      </div>
    </div>
  )
}
