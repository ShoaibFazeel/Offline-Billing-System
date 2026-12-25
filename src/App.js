"use client"

import { useEffect, useState } from "react"
import { HashRouter as Router, Navigate, Routes, Route, Link, useLocation } from "react-router-dom"
import Dashboard from "./components/Dashboard"
import InventoryManagement from "./components/InventoryManagement"
import ClientManagement from "./components/ClientManagement"
import BillGeneration from "./components/BillGeneration"
import BulkBillGeneration from "./components/BulkBillGeneration"
import BillHistory from "./components/BillHistory"
import ViewBill from "./components/ViewBill"
import Settings from "./components/Settings"
import FieldOfficerManagement from "./components/FieldOfficerManagement"
import SalesmanManagement from "./components/SalesmanManagement"
import Reports from "./components/Reports"
import ErrorBoundary from "./components/ErrorBoundary"
import MyProfile from "./components/MyProfile"
import ProfileCard from "./components/ProfileCard"
import { LockScreen, LoginScreen, NewPasswordScreen } from "./components/LoginScreen"
import { useIdleLock } from "./hooks/useIdleLock"
import { SessionProvider, useSession } from "./hooks/useSession"
import { canOpenPage, getHomePath, hasSettingsAccess } from "./services/access"
import { Toaster, toast } from "react-hot-toast"
import "./index.css"

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [pendingUpdate, setPendingUpdate] = useState(null)

  useEffect(() => {
    const removeListener = window.api?.onUpdateStatus?.((payload) => {
      if (!payload) return

      if (payload.type === "update-available" && payload.payload?.version) {
        setPendingUpdate({ version: payload.payload.version, downloaded: false, progress: 0 })
        toast.success(`Update ${payload.payload.version} is downloading`)
      } else if (payload.type === "download-progress") {
        setPendingUpdate((current) => current ? { ...current, progress: payload.payload?.percent || 0 } : current)
      } else if (payload.type === "update-downloaded" && payload.payload?.version) {
        setPendingUpdate((current) => ({
          ...current,
          version: payload.payload.version,
          downloaded: true,
          progress: 100,
          installing: false,
        }))
        toast.success("Update downloaded and ready to install")
      } else if (payload.type === "error") {
        setPendingUpdate((current) => current ? { ...current, error: payload.payload?.message || "Update download failed" } : current)
        toast.error(payload.payload?.message || "Update check failed")
      }
    })

    return () => removeListener?.()
  }, [])

  const handleInstallPendingUpdate = async () => {
    if (!pendingUpdate?.downloaded || pendingUpdate.installing) {
      toast.error("The update is not ready to install yet")
      return
    }

    try {
      setPendingUpdate((current) => ({ ...current, installing: true }))
      await window.api.installUpdate()
    } catch (error) {
      console.error("Error installing pending update:", error)
      setPendingUpdate((current) => current ? { ...current, installing: false } : current)
      toast.error("Failed to start the update installation")
    }
  }

  return (
    <ErrorBoundary>
      <SessionProvider>
        <LoginGate>
          <Router>
            <AppLayout
              sidebarOpen={sidebarOpen}
              setSidebarOpen={setSidebarOpen}
              pendingUpdate={pendingUpdate}
              handleInstallPendingUpdate={handleInstallPendingUpdate}
            />
          </Router>
        </LoginGate>
      </SessionProvider>
      <Toaster position="top-right" />
    </ErrorBoundary>
  )
}

/** Shows the app only to a logged-in user who has chosen their own password */
function LoginGate({ children }) {
  const { session, lock } = useSession()
  useIdleLock(Boolean(session && !session.isLocked), lock)

  if (session === undefined) return null
  if (session === null) return <LoginScreen />
  if (session.mustChangePassword && !session.isLocked) return <NewPasswordScreen />
  // The page stays in place behind the lock, so that a half-made bill is not lost
  return (
    <>
      {session.isLocked && <LockScreen />}
      <div className={session.isLocked ? "hidden" : ""}>{!session.mustChangePassword && children}</div>
    </>
  )
}

/** A page, or the user's first allowed page when their role cannot open this one */
function Page({ path, children }) {
  const { can } = useSession()
  return canOpenPage(can, path) ? children : <Navigate to={getHomePath(can)} replace />
}

function AppLayout({ sidebarOpen, setSidebarOpen, pendingUpdate, handleInstallPendingUpdate }) {
  const { session, can } = useSession()

  return (
    <div className="flex h-screen bg-slate-100 font-sans antialiased text-slate-900 overflow-hidden">
      <aside
        className={`${sidebarOpen ? "w-64" : "w-20"} bg-slate-900 text-slate-100 transition-all duration-300 ease-in-out flex flex-col z-30 shadow-2xl border-r border-slate-800`}
      >
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className={`flex items-center gap-3 ${!sidebarOpen && "justify-center w-full"}`}>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg font-black text-white text-lg">B</div>
            {sidebarOpen && (
              <div className="leading-tight">
                <span className="font-extrabold text-base tracking-tight text-white block">Offline Billing</span>
                <span className="text-[10px] uppercase font-bold text-blue-400 tracking-wider block">Enterprise System</span>
              </div>
            )}
          </div>
          {sidebarOpen && (
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors" title="Collapse sidebar">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" /></svg>
            </button>
          )}
        </div>

        {!sidebarOpen && (
          <div className="p-2 flex justify-center">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors" title="Expand sidebar">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" /></svg>
            </button>
          </div>
        )}

        <nav className="mt-4 px-3 flex-1 space-y-1.5 overflow-y-auto">
          <NavLink to="/" icon="home" label="Dashboard" sidebarOpen={sidebarOpen} />
          <NavLink to="/bill/new" icon="file-plus" label="New Bill" sidebarOpen={sidebarOpen} highlight />
          <NavLink to="/bills/bulk" icon="layers" label="Bulk Bills" sidebarOpen={sidebarOpen} highlight exact />
          <NavLink to="/bills" icon="file-text" label="Bill History" sidebarOpen={sidebarOpen} exact />
          <NavLink to="/inventory" icon="box" label="Inventory" sidebarOpen={sidebarOpen} />
          <NavLink to="/clients" icon="users" label="Clients" sidebarOpen={sidebarOpen} />
          <NavLink to="/field-officers" icon="user-check" label="Field Officers" sidebarOpen={sidebarOpen} />
          <NavLink to="/salesmen" icon="user-plus" label="Salesmen" sidebarOpen={sidebarOpen} />
          <NavLink to="/reports" icon="chart-bar" label="Reports" sidebarOpen={sidebarOpen} />
        </nav>

        <ProfileCard sidebarOpen={sidebarOpen} />
      </aside>

      <main className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6">
        {pendingUpdate && (
          <div className="mb-4 bg-emerald-600 text-white px-4 py-3 rounded-2xl shadow-lg flex items-center justify-between animate-fadeIn">
            <div className="flex items-center gap-2 font-bold text-sm">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
              <span>
                {pendingUpdate.error ? `Update failed: ${pendingUpdate.error}` : pendingUpdate.installing ? `Installing update v${pendingUpdate.version}...` : pendingUpdate.downloaded ? `Update ready: v${pendingUpdate.version}` : `Downloading update: ${Math.round(pendingUpdate.progress)}%`}
              </span>
            </div>
            {pendingUpdate.downloaded && can("application", "write") && (
              <button onClick={handleInstallPendingUpdate} disabled={pendingUpdate.installing} className="bg-white text-emerald-800 hover:bg-emerald-50 disabled:opacity-60 px-4 py-1.5 rounded-xl font-extrabold text-xs shadow transition-all">
                {pendingUpdate.installing ? "Restarting..." : "Install & Restart"}
              </button>
            )}
          </div>
        )}

        <Routes>
          <Route path="/" element={<Page path="/"><Dashboard /></Page>} />
          <Route path="/inventory" element={<Page path="/inventory"><InventoryManagement /></Page>} />
          <Route path="/clients" element={<Page path="/clients"><ClientManagement /></Page>} />
          <Route path="/field-officers" element={<Page path="/field-officers"><FieldOfficerManagement /></Page>} />
          <Route path="/salesmen" element={<Page path="/salesmen"><SalesmanManagement /></Page>} />
          <Route path="/bill/new" element={<Page path="/bill/new"><BillGeneration /></Page>} />
          <Route path="/bills/bulk" element={<Page path="/bills/bulk"><BulkBillGeneration /></Page>} />
          <Route path="/bills" element={<Page path="/bills"><BillHistory /></Page>} />
          <Route path="/bill/:id" element={<Page path="/bills"><ViewBill /></Page>} />
          <Route path="/reports" element={<Page path="/reports"><Reports /></Page>} />
          <Route path="/settings" element={hasSettingsAccess(session, can) ? <Settings /> : <Navigate to={getHomePath(can)} replace />} />
          <Route path="/profile" element={<MyProfile />} />
        </Routes>
      </main>
    </div>
  )
}

function NavLink({ to, icon, label, sidebarOpen, highlight, exact }) {
  const location = useLocation()
  const { can } = useSession()
  if (!canOpenPage(can, to)) return null

  const isActive =
    location.pathname === to ||
    (!exact && to !== "/" && location.pathname.startsWith(to) &&
      (location.pathname[to.length] === "/" || location.pathname.length === to.length))

  return (
    <Link
      to={to}
      title={label}
      className={`flex items-center py-2.5 px-3 rounded-xl transition-all duration-150 group font-semibold text-xs ${isActive ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-950/40" : highlight ? "bg-blue-500/10 text-blue-300 hover:bg-blue-500/20 hover:text-white" : "text-slate-400 hover:bg-slate-800/80 hover:text-slate-100"}`}
    >
      <div className={`flex items-center justify-center ${sidebarOpen ? "mr-3" : "mx-auto"}`}>
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 transition-transform group-hover:scale-110" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          {icon === "home" && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />}
          {icon === "box" && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />}
          {icon === "users" && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />}
          {icon === "user-check" && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />}
          {icon === "user-plus" && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />}
          {icon === "file-plus" && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />}
          {icon === "layers" && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />}
          {icon === "file-text" && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />}
          {icon === "chart-bar" && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />}
        </svg>
      </div>
      {sidebarOpen && <span className="tracking-wide font-bold">{label}</span>}
    </Link>
  )
}

export default App