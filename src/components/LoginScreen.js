import { useEffect, useState } from "react"
import { useRunOnce } from "../hooks/useRunOnce"
import { useSession } from "../hooks/useSession"
import { confirmLeaving } from "../hooks/useUnsavedChanges"
import { getApiErrorMessage } from "../services/apiError"
import AccountForm from "./AccountForm"
import { primaryButtonClass, TextField } from "./FormFields"

function LoginCard({ title, text, children }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 flex items-center justify-center p-4 font-sans antialiased">
      <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg font-black text-white text-2xl mx-auto mb-4">B</div>
          <h1 className="text-xl font-extrabold text-gray-900">{title}</h1>
          <p className="text-sm text-gray-500 mt-1">{text}</p>
        </div>
        {children}
      </div>
    </div>
  )
}

export function LoginScreen() {
  const { login } = useSession()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [isBusy, runOnce] = useRunOnce()

  const handleSubmit = (event) => {
    event.preventDefault()
    runOnce(async () => {
      try {
        setError("")
        await login({ username, password })
      } catch (loginError) {
        setPassword("")
        setError(getApiErrorMessage(loginError))
      }
    })
  }

  return (
    <LoginCard title="Offline Billing" text="Log in to continue">
      <form onSubmit={handleSubmit} className="space-y-4">
        <TextField id="username" label="Username" value={username} onChange={setUsername} autoFocus required />
        <TextField id="password" label="Password" type="password" value={password} onChange={setPassword} required />
        {error && <p role="alert" className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-medium">{error}</p>}
        <button type="submit" disabled={isBusy} className={`${primaryButtonClass} w-full`}>
          {isBusy ? "Logging in..." : "Log In"}
        </button>
      </form>
    </LoginCard>
  )
}

/** After 15 minutes without use. The user's page waits behind it. */
export function LockScreen() {
  const { session, unlock, logout } = useSession()
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [isBusy, runOnce] = useRunOnce()

  // The shortcuts of the page behind the lock must not react to what is typed here
  useEffect(() => {
    const keepFromPage = (event) => event.stopPropagation()
    window.addEventListener("keydown", keepFromPage, true)
    return () => window.removeEventListener("keydown", keepFromPage, true)
  }, [])

  const handleSubmit = (event) => {
    event.preventDefault()
    runOnce(async () => {
      try {
        setError("")
        await unlock(password)
      } catch (unlockError) {
        setPassword("")
        setError(getApiErrorMessage(unlockError))
      }
    })
  }

  return (
    <LoginCard title="Locked" text={`${session.username}, enter your password to go on where you left off.`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <TextField id="unlock-password" label="Password" type="password" value={password} onChange={setPassword} autoFocus required />
        {error && <p role="alert" className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-medium">{error}</p>}
        <button type="submit" disabled={isBusy} className={`${primaryButtonClass} w-full`}>
          {isBusy ? "Unlocking..." : "Unlock"}
        </button>
      </form>
      <button type="button" onClick={() => confirmLeaving() && logout()} className="mt-4 w-full text-xs font-bold text-gray-500 hover:text-gray-800">
        Log in as someone else
      </button>
    </LoginCard>
  )
}

/** First login, or the first one after an admin reset the password */
export function NewPasswordScreen() {
  const { session, logout } = useSession()

  return (
    <LoginCard title="Choose a new password" text={`Welcome, ${session.username}. Set your own password before you start.`}>
      <AccountForm submitLabel="Save and Continue" passwordRequired />
      <button type="button" onClick={logout} className="mt-4 w-full text-xs font-bold text-gray-500 hover:text-gray-800">
        Back to login
      </button>
    </LoginCard>
  )
}
