import { useEffect } from "react"
import { askToConfirm } from "../services/confirm"

let hasUnsavedWork = false

/** Asks first when the open page has unsaved work. Resolves to whether it is fine to leave. */
export const confirmLeaving = async () =>
  !hasUnsavedWork ||
  askToConfirm({
    title: "Leave without saving?",
    message: "You have work that is not saved. It is lost when you leave.",
    confirmLabel: "Leave",
    cancelLabel: "Stay",
    variant: "danger",
  })

/** Asks before links leave this page while hasChanges is true. main.js asks when the window closes. */
export function useUnsavedChanges(hasChanges) {
  useEffect(() => {
    if (!hasChanges) return
    hasUnsavedWork = true

    // The answer comes later, so the click is stopped first and the page opened after a yes
    const handleClick = async (event) => {
      const link = event.target.closest?.('a[href^="#"]')
      if (!link || link.getAttribute("href") === window.location.hash) return
      event.preventDefault()
      event.stopPropagation()
      if (await confirmLeaving()) window.location.hash = link.getAttribute("href")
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
