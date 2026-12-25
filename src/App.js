import { useState } from "react"
import { Toaster } from "react-hot-toast"
import { HashRouter as Router, Navigate, Routes, Route, Link, useLocation } from "react-router-dom"
import Dashboard from "./components/Dashboard"
import InventoryManagement from "./components/InventoryManagement"
import ClientManagement from "./components/ClientManagement"
import BillGeneration from "./components/BillGeneration"
import BulkBillGeneration from "./components/BulkBillGeneration"
import BillHistory from "./components/BillHistory"
import ViewBill from "./components/ViewBill"
import Settings from "./components/Settings"
import { FieldOfficerManagement, SalesmanManagement } from "./components/PeopleManagement"
import Reports from "./components/Reports"
import ErrorBoundary from "./components/ErrorBoundary"
import MyProfile from "./components/MyProfile"
import ProfileCard from "./components/ProfileCard"
import UpdateBanner from "./components/UpdateBanner"
import Icon from "./components/Icon"
import { LockScreen, LoginScreen, NewPasswordScreen } from "./components/LoginScreen"
import { useAppUpdate } from "./hooks/useAppUpdate"
import { useIdleLock } from "./hooks/useIdleLock"
import { SessionProvider, useSession } from "./hooks/useSession"
import { canOpenPage, getHomePath, hasSettingsAccess } from "./services/access"

function App() {
  const appUpdate = useAppUpdate() // here, because a download can also start behind the login screen

  return (
    <ErrorBoundary>
      <SessionProvider>
        <LoginGate>
          <Router>
            <AppLayout appUpdate={appUpdate} />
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

function AppLayout({ appUpdate }) {
  const { session, can } = useSession()

  return (
    <div className="flex h-screen bg-slate-100 font-sans antialiased text-slate-900 overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6">
        <UpdateBanner {...appUpdate} />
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

function Sidebar() {
  const [isOpen, setIsOpen] = useState(true)

  return (
    <aside
      className={`${isOpen ? "w-64" : "w-20"} bg-slate-900 text-slate-100 transition-all duration-300 ease-in-out flex flex-col z-30 shadow-2xl border-r border-slate-800`}
    >
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <div className={`flex items-center gap-3 ${isOpen ? "" : "justify-center w-full"}`}>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg font-black text-white text-lg">B</div>
          {isOpen && (
            <div className="leading-tight">
              <span className="font-extrabold text-base tracking-tight text-white block">Offline Billing</span>
              <span className="text-[10px] uppercase font-bold text-blue-400 tracking-wider block">Enterprise System</span>
            </div>
          )}
        </div>
        {isOpen && (
          <button onClick={() => setIsOpen(false)} className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors" title="Collapse sidebar">
            <Icon name="chevron-left" className="w-5 h-5" strokeWidth="2.5" />
          </button>
        )}
      </div>

      {!isOpen && (
        <div className="p-2 flex justify-center">
          <button onClick={() => setIsOpen(true)} className="p-2 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors" title="Expand sidebar">
            <Icon name="chevron-right" className="w-5 h-5" strokeWidth="2.5" />
          </button>
        </div>
      )}

      <nav className="mt-4 px-3 flex-1 space-y-1.5 overflow-y-auto">
        <NavLink to="/" icon="home" label="Dashboard" showLabel={isOpen} />
        <NavLink to="/bill/new" icon="plus" label="New Bill" showLabel={isOpen} highlight />
        <NavLink to="/bills/bulk" icon="layers" label="Bulk Bills" showLabel={isOpen} highlight />
        <NavLink to="/bills" icon="document" label="Bill History" showLabel={isOpen} />
        <NavLink to="/inventory" icon="box" label="Inventory" showLabel={isOpen} />
        <NavLink to="/clients" icon="users" label="Clients" showLabel={isOpen} />
        <NavLink to="/field-officers" icon="check-circle" label="Field Officers" showLabel={isOpen} />
        <NavLink to="/salesmen" icon="person-add" label="Salesmen" showLabel={isOpen} />
        <NavLink to="/reports" icon="chart" label="Reports" showLabel={isOpen} />
      </nav>

      <ProfileCard sidebarOpen={isOpen} />
    </aside>
  )
}

function NavLink({ to, icon, label, showLabel, highlight }) {
  const { pathname } = useLocation()
  const { can } = useSession()
  if (!canOpenPage(can, to)) return null

  let lookClass = "text-slate-400 hover:bg-slate-800/80 hover:text-slate-100"
  if (highlight) lookClass = "bg-blue-500/10 text-blue-300 hover:bg-blue-500/20 hover:text-white"
  if (pathname === to) lookClass = "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-950/40"

  return (
    <Link
      to={to}
      title={label}
      className={`flex items-center py-2.5 px-3 rounded-xl transition-all duration-150 group font-semibold text-xs ${lookClass}`}
    >
      <div className={`flex items-center justify-center ${showLabel ? "mr-3" : "mx-auto"}`}>
        <Icon name={icon} className="h-5 w-5 transition-transform group-hover:scale-110" strokeWidth={icon === "plus" ? 2.5 : 2} />
      </div>
      {showLabel && <span className="tracking-wide font-bold">{label}</span>}
    </Link>
  )
}

export default App
