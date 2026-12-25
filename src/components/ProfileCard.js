import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { useSession } from "../hooks/useSession"
import { confirmLeaving } from "../hooks/useUnsavedChanges"
import { hasSettingsAccess } from "../services/access"

const itemClass = "block w-full text-left px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700 hover:text-white transition-colors"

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
    <div ref={containerRef} className="relative p-3 border-t border-slate-800">
      {isOpen && (
        <div className="absolute bottom-full left-3 mb-1 w-56 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
          <Link to="/profile" onClick={close} className={itemClass}>My Profile</Link>
          {hasSettingsAccess(session, can) && <Link to="/settings" onClick={close} className={itemClass}>Settings</Link>}
          <button type="button" onClick={() => confirmLeaving() && logout()} className={`${itemClass} border-t border-slate-700`}>Log Out</button>
        </div>
      )}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-label="Your account"
        title={`${session.username} (${session.roleName})`}
        className={`w-full flex items-center gap-3 p-2 rounded-xl bg-slate-800/60 hover:bg-slate-800 transition-colors ${sidebarOpen ? "" : "justify-center"}`}
      >
        <span className="w-9 h-9 shrink-0 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center font-black text-white uppercase">
          {session.username[0]}
        </span>
        {sidebarOpen && (
          <span className="min-w-0 text-left leading-tight">
            <span className="block text-sm font-bold text-white truncate">{session.username}</span>
            <span className="block text-[11px] font-semibold text-slate-400 truncate">{session.roleName}</span>
          </span>
        )}
      </button>
    </div>
  )
}
