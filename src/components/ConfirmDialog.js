import { useEffect, useRef } from "react"
import Icon from "./Icon"

const LOOKS = {
  danger: { icon: "alert", iconClass: "bg-red-50 text-red-600", buttonClass: "bg-red-600 hover:bg-red-700" },
  primary: { icon: "check", iconClass: "bg-blue-50 text-blue-700", buttonClass: "bg-blue-600 hover:bg-blue-700" },
}

/** Asks before something is done. Escape, or a click outside of it, closes it. */
export default function ConfirmDialog({ title, message, confirmLabel, variant, onConfirm, onClose }) {
  const confirmButtonRef = useRef(null)
  const { icon, iconClass, buttonClass } = LOOKS[variant]

  // Enter confirms, and the keyboard goes back to where it was afterwards
  useEffect(() => {
    const previousFocus = document.activeElement
    confirmButtonRef.current.focus()
    return () => previousFocus?.focus()
  }, [])

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return
      event.preventDefault()
      onClose()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fadeIn"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirmation-title"
        aria-describedby="confirmation-message"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-start gap-4 border-b border-slate-100 p-5">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconClass}`}>
            <Icon name={icon} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="confirmation-title" className="text-base font-extrabold text-slate-900">{title}</h2>
            <p id="confirmation-message" className="mt-1.5 text-sm leading-5 text-slate-600">{message}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close confirmation" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <Icon name="close" />
          </button>
        </div>
        <div className="flex justify-end gap-2 bg-slate-50 px-5 py-4">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100">
            Cancel <kbd className="ml-1 text-[10px] text-slate-400">Esc</kbd>
          </button>
          <button
            ref={confirmButtonRef}
            type="button"
            onClick={() => {
              onClose()
              onConfirm()
            }}
            className={`rounded-lg px-4 py-2 text-sm font-extrabold text-white shadow-sm ${buttonClass}`}
          >
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}
