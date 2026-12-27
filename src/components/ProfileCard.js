import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { useSession } from "../hooks/useSession"
import { confirmLeaving } from "../hooks/useUnsavedChanges"
import { hasSettingsAccess } from "../services/access"

const itemClass = "block w-full rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors hover:bg-ink/5"

/** Bottom of the menu: who is logged in, with their profile, the settings and logout */
export default function ProfileCard({ sidebarOpen }) {
  const { session, can, logout } = useSession()
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    const closeOnClickOutside = (event) => {
      if (!containerRef.current?.contains(event.target)) setIsOpen(false)
    }
    const closeOnEscape = (event) => event.key === "Escape" && setIsOpen(false)
    document.addEventListener("mousedown", closeOnClickOutside)
    document.addEventListener("keydown", closeOnEscape)
    return () => {
      document.removeEventListener("mousedown", closeOnClickOutside)
      document.removeEventListener("keydown", closeOnEscape)
    }
  }, [])

  const close = () => setIsOpen(false)

  return (
    <div ref={containerRef} className="p-3">
      {isOpen && (
        <div className="menu bottom-full left-3 !w-52 origin-bottom-left">
          <Link to="/profile" onClick={close} className={itemClass}>My Profile</Link>
          {hasSettingsAccess(session, can) && <Link to="/settings" onClick={close} className={itemClass}>Settings</Link>}
          <button type="button" onClick={async () => (await confirmLeaving()) && logout()} className={itemClass}>Log Out</button>
        </div>
      )}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-label="Your account"
        title={`${session.username} (${session.roleName})`}
        className={"flex w-full items-center gap-3 overflow-hidden rounded-full bg-surface/50 p-2 transition-colors hover:bg-surface/80"}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-main font-semibold uppercase text-on-main">
          {session.username[0]}
        </span>
        <span className={`menu-label min-w-0 text-left leading-tight ${sidebarOpen ? "" : "opacity-0"}`}>
          <span className="block truncate text-sm font-semibold">{session.username}</span>
          <span className="block truncate text-xs text-ink-soft">{session.roleName}</span>
        </span>
      </button>
    </div>
  )
}
