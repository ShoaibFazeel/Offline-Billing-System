import { useState } from "react"
import toast from "react-hot-toast"
import { useRunOnce } from "../../hooks/useRunOnce"
import { SectionTitle } from "../PageParts"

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
        <div className="tile p-5">
          <p className="text-sm text-ink-soft mb-4">
            The application automatically checks GitHub Releases for newer versions and prompts you to install them. You can also check
            manually below.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={checkForUpdates} disabled={isChecking} className="pill-dark">
              {isChecking ? "Checking..." : "Check for Updates"}
            </button>
            <button type="button" onClick={installUpdate} className="pill-light">
              Install Pending Update
            </button>
          </div>
        </div>
        <div className="tile p-5">
          <h3 className="mb-1 font-semibold">Current Status</h3>
          <p className="text-sm text-ink-soft">{status}</p>
        </div>
      </div>
    </div>
  )
}
