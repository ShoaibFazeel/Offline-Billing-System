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

/** A form with a password. onSubmit gets the password. After an error it has to be typed again. */
function PasswordForm({ id, autoFocus, submitLabel, busyLabel, onSubmit, children }) {
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [isBusy, runOnce] = useRunOnce()

  const handleSubmit = (event) => {
    event.preventDefault()
    runOnce(async () => {
      try {
        setError("")
        await onSubmit(password)
      } catch (submitError) {
        setPassword("")
        setError(getApiErrorMessage(submitError))
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {children}
      <TextField id={id} label="Password" type="password" value={password} onChange={setPassword} autoFocus={autoFocus} required />
      {error && <p role="alert" className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-medium">{error}</p>}
      <button type="submit" disabled={isBusy} className={`${primaryButtonClass} w-full`}>
        {isBusy ? busyLabel : submitLabel}
      </button>
    </form>
  )
}

export function LoginScreen() {
  const { login } = useSession()
  const [username, setUsername] = useState("")

  return (
    <LoginCard title="Offline Billing" text="Log in to continue">
      <PasswordForm
        id="password"
        submitLabel="Log In"
        busyLabel="Logging in..."
        onSubmit={(password) => login({ username, password })}
      >
        <TextField id="username" label="Username" value={username} onChange={setUsername} autoFocus required />
      </PasswordForm>
    </LoginCard>
  )
}

/** After 15 minutes without use. The user's page waits behind it. */
export function LockScreen() {
  const { session, unlock, logout } = useSession()

  // The shortcuts of the page behind the lock must not react to what is typed here
  useEffect(() => {
    const keepFromPage = (event) => event.stopPropagation()
    window.addEventListener("keydown", keepFromPage, true)
    return () => window.removeEventListener("keydown", keepFromPage, true)
  }, [])

  return (
    <LoginCard title="Locked" text={`${session.username}, enter your password to go on where you left off.`}>
      <PasswordForm id="unlock-password" autoFocus submitLabel="Unlock" busyLabel="Unlocking..." onSubmit={unlock} />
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
