import { useEffect } from "react"

const IDLE_LIMIT = 15 * 60 * 1000
const CHECK_INTERVAL = 10 * 1000
const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "wheel", "touchstart"]

/** Calls onIdle when nobody has used the app for 15 minutes, also when the computer slept meanwhile */
export function useIdleLock(isEnabled, onIdle) {
  useEffect(() => {
    if (!isEnabled) return
    let lastActivity = Date.now()
    let isIdle = false

    const check = () => {
      if (isIdle || Date.now() - lastActivity < IDLE_LIMIT) return
      isIdle = true
      onIdle()
    }
    const handleActivity = () => {
      check()
      lastActivity = Date.now()
    }

    const timer = setInterval(check, CHECK_INTERVAL)
    ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, handleActivity, { capture: true, passive: true }))
    return () => {
      clearInterval(timer)
      ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, handleActivity, { capture: true }))
    }
  }, [isEnabled, onIdle])
}
