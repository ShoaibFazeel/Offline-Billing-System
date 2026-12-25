import { useState } from "react"
import toast from "react-hot-toast"
import { useRunOnce } from "../../hooks/useRunOnce"
import { SectionTitle } from "../PageParts"

const buttonClass = "disabled:bg-gray-400 text-white font-bold py-2.5 px-5 rounded-xl text-sm shadow-md transition-all"

export default function UpdateSettings() {
  const [status, setStatus] = useState("Ready to check for updates")
  const [isChecking, runOnce] = useRunOnce()

  const checkForUpdates = () =>
    runOnce(async () => {
      setStatus("Checking for updates...")
      try {
        const { message } = await window.api.checkForUpdates()
        setStatus(message)
        toast.success(message)
      } catch (error) {
        console.error("Error checking updates:", error)
        setStatus("Unable to check for updates right now.")
        toast.error("Failed to check for updates")
      }
    })

  const installUpdate = async () => {
    try {
      await window.api.installUpdate()
      setStatus("Installing update...")
    } catch (error) {
      console.error("Error installing update:", error)
      setStatus("Failed to start the update installation")
      toast.error("Failed to start the update installation")
    }
  }

  return (
    <div className="max-w-2xl">
      <SectionTitle title="Application Updates" subtitle="Check for and install the latest application updates" />
      <div className="space-y-4">
        <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl">
          <p className="text-sm text-gray-600 mb-4">
            The application automatically checks GitHub Releases for newer versions and prompts you to install them. You can also check
            manually below.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={checkForUpdates} disabled={isChecking} className={`${buttonClass} bg-blue-600 hover:bg-blue-700`}>
              {isChecking ? "Checking..." : "Check for Updates"}
            </button>
            <button type="button" onClick={installUpdate} className={`${buttonClass} bg-emerald-600 hover:bg-emerald-700`}>
              Install Pending Update
            </button>
          </div>
        </div>
        <div className="p-5 bg-white border border-gray-200 rounded-2xl">
          <h3 className="text-sm font-extrabold text-gray-900 mb-2">Current Status</h3>
          <p className="text-sm text-gray-600 font-medium">{status}</p>
        </div>
      </div>
    </div>
  )
}
