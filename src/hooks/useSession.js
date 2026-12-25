import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { hasLevel } from "../../services/permissions.cjs"
import dataService from "../services/DataService"

const SessionContext = createContext(null)

/** The logged-in user. session is undefined while loading and null when nobody is logged in. */
export function SessionProvider({ children }) {
  const [session, setSession] = useState(undefined)

  useEffect(() => {
    window.api.getSession().then(setSession).catch((error) => {
      console.error("Error loading session:", error)
      setSession(null)
    })
  }, [])

  // Loaded data depends on what the user may see, so it never carries over to the next login
  const login = useCallback(async (credentials) => {
    const nextSession = await window.api.login(credentials)
    dataService.clearAllCache()
    window.location.hash = "#/"
    setSession(nextSession)
  }, [])

  const logout = useCallback(async () => {
    await window.api.logout()
    dataService.clearAllCache()
    setSession(null)
  }, [])

  const lock = useCallback(async () => {
    setSession((current) => current && { ...current, isLocked: true })
    await window.api.lockSession().catch((error) => console.error("Error locking the app:", error))
  }, [])

  /** null when the account was turned off meanwhile, which goes back to the login */
  const unlock = useCallback(async (password) => setSession(await window.api.unlockSession(password)), [])

  const updateAccount = useCallback(async (changes) => setSession(await window.api.updateOwnAccount(changes)), [])

  const setTheme = useCallback(async (theme) => setSession(await window.api.setOwnTheme(theme)), [])

  const value = useMemo(
    () => ({ session, login, logout, lock, unlock, updateAccount, setTheme, can: (key, level = "read") => hasLevel(session?.permissions, key, level) }),
    [session, login, logout, lock, unlock, updateAccount, setTheme],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export const useSession = () => useContext(SessionContext)
