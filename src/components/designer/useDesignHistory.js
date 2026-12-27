import { useCallback, useState } from "react"

const MAX_STEPS = 100

/** The design with undo and redo. Changes with the same step name in a row are undone together. */
export function useDesignHistory(savedDesign) {
  const [history, setHistory] = useState({ past: [], design: savedDesign, future: [], step: null })

  const change = useCallback((update, step = null) => {
    setHistory(({ past, design, step: lastStep }) => {
      const isSameStep = step !== null && step === lastStep
      return { past: isSameStep ? past : [...past.slice(1 - MAX_STEPS), design], design: update(design), future: [], step }
    })
  }, [])

  const undo = useCallback(() => {
    setHistory((current) => {
      const { past, design, future } = current
      if (past.length === 0) return current
      return { past: past.slice(0, -1), design: past.at(-1), future: [design, ...future], step: null }
    })
  }, [])

  const redo = useCallback(() => {
    setHistory((current) => {
      const { past, design, future } = current
      if (future.length === 0) return current
      return { past: [...past, design], design: future[0], future: future.slice(1), step: null }
    })
  }, [])

  return { design: history.design, change, undo, redo, canUndo: history.past.length > 0, canRedo: history.future.length > 0 }
}
