import { useEffect, useRef } from "react"
import Icon from "./Icon"

const LOOKS = {
  danger: { icon: "alert", iconClass: "bg-danger-soft text-danger-text", buttonClass: "pill-danger" },
  primary: { icon: "check", iconClass: "bg-accent/15 text-accent-text", buttonClass: "pill-dark" },
}

/** Asks before something is done. onAnswer gets true or false. Escape, or a click outside of it, means no. */
export default function ConfirmDialog({ title, message, confirmLabel, cancelLabel = "Cancel", variant = "danger", onAnswer }) {
  const windowRef = useRef(null)
  const confirmButtonRef = useRef(null)
  const { icon, iconClass, buttonClass } = LOOKS[variant]
  const cancel = () => onAnswer(false)

  // Enter confirms, and the keyboard goes back to where it was afterwards
  useEffect(() => {
    const previousFocus = document.activeElement
    confirmButtonRef.current.focus()
    return () => previousFocus?.focus()
  }, [])

  // The page behind must not react to any key until there is an answer
  useEffect(() => {
    const handleKeyDown = (event) => {
      event.stopPropagation()
      if (event.key === "Escape") {
        event.preventDefault()
        cancel()
      } else if (event.key === "Tab") {
        event.preventDefault()
        const buttons = [...windowRef.current.querySelectorAll("button")]
        const next = buttons.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1)
        buttons.at(next % buttons.length).focus()
      }
    }
    window.addEventListener("keydown", handleKeyDown, true)
    return () => window.removeEventListener("keydown", handleKeyDown, true)
  })

  return (
    <div className="overlay z-[80]" onMouseDown={(event) => event.target === event.currentTarget && cancel()}>
      <section
        ref={windowRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirmation-title"
        aria-describedby="confirmation-message"
        className="dialog max-w-md p-6"
      >
        <div className="flex items-start gap-4">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${iconClass}`}>
            <Icon name={icon} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="confirmation-title" className="text-lg font-semibold tracking-tight">{title}</h2>
            <p id="confirmation-message" className="mt-1 text-sm text-ink-soft">{message}</p>
          </div>
          <button type="button" onClick={cancel} aria-label="Close confirmation" className="icon-button -mr-2 -mt-2">
            <Icon name="close" />
          </button>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={cancel} className="pill-light">
            {cancelLabel} <kbd className="key">Esc</kbd>
          </button>
          <button ref={confirmButtonRef} type="button" onClick={() => onAnswer(true)} className={buttonClass}>
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}
