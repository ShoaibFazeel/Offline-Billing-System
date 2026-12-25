import { useEffect, useState } from "react"
import { useRunOnce } from "../hooks/useRunOnce"
import { useSession } from "../hooks/useSession"
import { confirmLeaving } from "../hooks/useUnsavedChanges"
import { getApiErrorMessage } from "../services/apiError"
import AccountForm from "./AccountForm"
import { TextField } from "./FormFields"
import Icon from "./Icon"

/** Empty until it is loaded, and when no name was entered in Settings yet */
function useCompanyName() {
  const [companyName, setCompanyName] = useState("")

  useEffect(() => {
    window.api.getCompanyName().then(setCompanyName).catch((error) => console.error("Error loading the company name:", error))
  }, [])

  return companyName
}

function LoginCard({ title, text, children }) {
  const companyName = useCompanyName()

  return (
    <div className="room min-h-screen flex items-center justify-center p-6 antialiased">
      <main className="glass w-full max-w-md md:max-w-4xl p-3 grid md:grid-cols-[1.1fr_1fr]">
        <div className="rounded-[20px] bg-gradient-to-br from-brand to-brand-deep p-7 md:p-9 md:min-h-[500px] flex flex-col justify-between gap-8 text-white">
          <Icon name="document" className="w-9 h-9" strokeWidth="1.5" />
          <div>
            <h1 className="text-3xl md:text-5xl font-semibold leading-tight tracking-tight text-balance break-words">
              {companyName || "Offline Billing"}
            </h1>
            <p className="mt-3 text-white/80">{companyName ? "Offline Billing" : "Bills and stock on this computer"}</p>
          </div>
        </div>
        <div className="p-6 md:p-9 flex flex-col justify-center">
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-1 mb-6">{text}</p>
          {children}
        </div>
      </main>
    </div>
  )
}

const linkButtonClass = "pill mt-3 w-full text-ink-soft hover:bg-surface/50 hover:text-ink"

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
      {error && (
        <div role="alert" className="flex items-center gap-2 px-4 py-3 bg-danger-soft border border-danger-line text-danger-text rounded-2xl text-sm font-medium">
          <Icon name="alert" className="w-5 h-5 shrink-0" />
          {error}
        </div>
      )}
      <button type="submit" disabled={isBusy} className="pill-dark w-full py-3">
        {isBusy ? busyLabel : submitLabel}
      </button>
    </form>
  )
}

export function LoginScreen() {
  const { login } = useSession()
  const [username, setUsername] = useState("")

  return (
    <LoginCard title="Log in" text="Enter your username and password.">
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
      <button type="button" onClick={async () => (await confirmLeaving()) && logout()} className={linkButtonClass}>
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
      <button type="button" onClick={logout} className={linkButtonClass}>
        Back to login
      </button>
    </LoginCard>
  )
}
