import { useEffect } from "react"

/** Ctrl+Shift+A to add a product and Ctrl+S to save, on the screens for one bill */
export function useBillShortcuts({ isActive = true, editor, openProductWindow, save }) {
  // Registered on every render, so the shortcuts always act on what is on screen
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!isActive || editor.handleShortcut(event)) return
      if (!event.ctrlKey && !event.metaKey) return

      const key = event.key.toLowerCase()
      if (event.shiftKey && key === "a" && !editor.isOpen) {
        event.preventDefault()
        openProductWindow()
      } else if (key === "s") {
        event.preventDefault()
        save()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  })
}
