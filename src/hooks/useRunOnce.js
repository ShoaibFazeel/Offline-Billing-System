import { useRef, useState } from "react"

/**
 * Runs one action at a time: calls made while it is still running are ignored. The ref blocks a
 * second click or Ctrl+S at once, before the screen has had time to disable its button.
 * An action that returns true keeps the block on, for when the screen is about to be left.
 */
export function useRunOnce() {
  const isRunningRef = useRef(false)
  const [isRunning, setIsRunning] = useState(false)

  const runOnce = async (action) => {
    if (isRunningRef.current) return
    isRunningRef.current = true
    setIsRunning(true)
    let keepBlocked = false
    try {
      keepBlocked = (await action()) === true
    } finally {
      if (!keepBlocked) {
        isRunningRef.current = false
        setIsRunning(false)
      }
    }
  }

  return [isRunning, runOnce]
}
