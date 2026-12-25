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
import ConfirmHost from "./components/ConfirmHost"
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

const TOAST_STYLE = { background: "rgb(var(--toast))", color: "#fff", borderRadius: 16, fontSize: 14, fontWeight: 500 }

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
        <ConfirmHost />
      </SessionProvider>
      <Toaster position="top-right" toastOptions={{ style: TOAST_STYLE }} />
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
    <div className="room flex h-screen gap-3 p-3 lg:gap-4 lg:p-4 overflow-hidden">
      <Sidebar />
      <main className="glass flex-1 min-w-0">
        <div className="panel-scroll scroll-fade h-full overflow-y-auto rounded-[inherit] p-5 lg:p-6">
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
        </div>
      </main>
      <div id="page-windows" />
    </div>
  )
}

function Sidebar() {
  const [isOpen, setIsOpen] = useState(true)

  return (
    <aside className={`glass z-10 flex shrink-0 flex-col transition-[width] duration-300 ease-smooth ${isOpen ? "w-60" : "w-[76px]"}`}>
      {/* On the edge of the menu, so that it moves along with it */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="!absolute -right-3.5 top-[26px] flex h-7 w-7 items-center justify-center rounded-full bg-surface text-ink shadow-[0_4px_12px_-2px_rgb(var(--shadow)/0.45)] transition-colors hover:bg-main hover:text-on-main"
        title={isOpen ? "Collapse sidebar" : "Expand sidebar"}
      >
        <Icon name="chevron-left" className={`h-4 w-4 transition-transform duration-300 ease-smooth ${isOpen ? "" : "rotate-180"}`} />
      </button>

      {/* Icons keep their place in both states. Only the width changes and the labels fade. */}
      <div className="flex items-center gap-3 overflow-hidden px-[18px] pb-4 pt-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-accent-deep text-on-main">
          <Icon name="document" />
        </span>
        <span className={`menu-label font-semibold ${isOpen ? "" : "opacity-0"}`}>Offline Billing</span>
      </div>

      <nav className="scroll-fade flex-1 divide-y divide-ink/10 overflow-y-auto overflow-x-hidden px-3 pb-3">
        <NavGroup>
          <NavLink to="/" icon="home" label="Dashboard" showLabel={isOpen} />
          <NavLink to="/bill/new" icon="plus" label="New Bill" showLabel={isOpen} />
          <NavLink to="/bills/bulk" icon="layers" label="Bulk Bills" showLabel={isOpen} />
          <NavLink to="/bills" icon="document" label="Bill History" showLabel={isOpen} />
        </NavGroup>
        <NavGroup>
          <NavLink to="/inventory" icon="box" label="Inventory" showLabel={isOpen} />
          <NavLink to="/clients" icon="users" label="Clients" showLabel={isOpen} />
          <NavLink to="/field-officers" icon="check-circle" label="Field Officers" showLabel={isOpen} />
          <NavLink to="/salesmen" icon="person-add" label="Salesmen" showLabel={isOpen} />
        </NavGroup>
        <NavGroup>
          <NavLink to="/reports" icon="chart" label="Reports" showLabel={isOpen} />
        </NavGroup>
      </nav>

      <ProfileCard sidebarOpen={isOpen} />
    </aside>
  )
}

/** Disappears when the user may not open any of its pages */
const NavGroup = ({ children }) => <div className="space-y-1 py-3 first:pt-1 empty:hidden">{children}</div>

function NavLink({ to, icon, label, showLabel }) {
  const { can } = useSession()
  const { pathname } = useLocation()
  if (!canOpenPage(can, to)) return null

  // An opened bill belongs to the history
  const isCurrent = pathname === to || (to === "/bills" && pathname.startsWith("/bill/") && pathname !== "/bill/new")

  return (
    <Link
      to={to}
      title={label}
      aria-current={isCurrent ? "page" : undefined}
      className={`flex h-10 items-center gap-3 overflow-hidden rounded-full px-4 text-sm font-medium transition-colors duration-200 ${
        isCurrent ? "bg-main text-on-main" : "text-ink hover:bg-surface/60"
      }`}
    >
      <Icon name={icon} className="h-5 w-5 shrink-0" strokeWidth="1.75" />
      <span className={`menu-label ${showLabel ? "" : "opacity-0"}`}>{label}</span>
    </Link>
  )
}

export default App
