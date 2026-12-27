import { useEffect, useState } from "react"
import toast from "react-hot-toast"

/** The new version that is being downloaded or is ready to install, or null */
export function useAppUpdate() {
  const [update, setUpdate] = useState(null)

  useEffect(() => {
    // Nothing to show for progress or an error without a download
    const change = (changes) => setUpdate((current) => current && { ...current, ...changes })

    return window.api.onUpdateStatus(({ type, payload = {} }) => {
      const { version } = payload
      if (type === "update-available" && version) {
        setUpdate({ version, downloaded: false, progress: 0 })
        toast.success(`Update ${version} is downloading`)
      } else if (type === "download-progress") {
        change({ progress: payload.percent || 0 })
      } else if (type === "update-downloaded" && version) {
        setUpdate((current) => ({ ...current, version, downloaded: true, progress: 100, installing: false }))
        toast.success("Update downloaded and ready to install")
      } else if (type === "error") {
        change({ error: payload.message || "Update download failed" })
        toast.error(payload.message || "Update check failed")
      }
    })
  }, [])

  const install = async () => {
    setUpdate((current) => ({ ...current, installing: true }))
    try {
      await window.api.installUpdate()
    } catch (error) {
      console.error("Error installing the update:", error)
      setUpdate((current) => ({ ...current, installing: false }))
      toast.error("Failed to start the update installation")
    }
  }

  return { update, install }
}
