import { useEffect } from "react"

let hasUnsavedWork = false

/** Asks first when the open page has unsaved work. Returns whether it is fine to leave. */
export const confirmLeaving = () =>
  !hasUnsavedWork || window.confirm("You have work that is not saved. Leave without saving it?")

/** Asks before links leave this page while hasChanges is true. main.js asks when the window closes. */
export function useUnsavedChanges(hasChanges) {
  useEffect(() => {
    if (!hasChanges) return
    hasUnsavedWork = true

    const handleClick = (event) => {
      const link = event.target.closest?.('a[href^="#"]')
      if (!link || link.getAttribute("href") === window.location.hash || confirmLeaving()) return
      event.preventDefault()
      event.stopPropagation()
    }
    const handleBeforeUnload = (event) => event.preventDefault()

    document.addEventListener("click", handleClick, true)
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => {
      hasUnsavedWork = false
      document.removeEventListener("click", handleClick, true)
      window.removeEventListener("beforeunload", handleBeforeUnload)
    }
  }, [hasChanges])
}
