import { useEffect, useRef, useState } from "react"
import toast from "react-hot-toast"
import { getSaveErrorMessage } from "../services/apiError"
import dataService from "../services/DataService"
import { useRunOnce } from "./useRunOnce"

const isTyping = () => ["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)

/**
 * Adding, editing and deleting on a page that lists one kind of record, with the shortcuts
 * Ctrl+A to add, Ctrl+S to save and Escape to close.
 *
 * kind is the name in DataService, and label the one in messages, such as "Field officer".
 * api has the add, update and remove methods of the backend. findProblem(record) returns what the
 * user still has to correct, if anything. onChanged is called to load the list again.
 */
export function useRecordEditor({ kind, label, emptyRecord, canEdit, api, findProblem, onChanged }) {
  const [record, setRecord] = useState(null) // the one in the open form
  const [confirmingId, setConfirmingId] = useState(null) // the one that Delete was clicked for
  const [isBusy, runOnce] = useRunOnce()
  const formRef = useRef(null)
  const isNew = !record?._id
  const labelInText = label.toLowerCase()

  const openNew = () => canEdit && setRecord({ ...emptyRecord })
  const openExisting = (existing) => canEdit && setRecord({ ...emptyRecord, ...existing })
  const close = () => setRecord(null)

  const refreshList = async () => {
    dataService.markChanged(kind)
    await onChanged()
  }

  const save = (event) => {
    event.preventDefault()
    const problem = findProblem?.(record)
    if (problem) return toast.error(problem)

    return runOnce(async () => {
      try {
        await (isNew ? api.add(record) : api.update(record))
        toast.success(`${label} ${isNew ? "added" : "updated"} successfully`)
        close()
        await refreshList()
      } catch (error) {
        console.error(`Error saving ${labelInText}:`, error)
        toast.error(getSaveErrorMessage(error, `Failed to save ${labelInText}`))
      }
    })
  }

  const remove = (id) =>
    runOnce(async () => {
      try {
        await api.remove(id)
        toast.success(`${label} deleted successfully`)
        await refreshList()
      } catch (error) {
        console.error(`Error deleting ${labelInText}:`, error)
        toast.error(`Failed to delete ${labelInText}`)
      } finally {
        setConfirmingId(null)
      }
    })

  // Registered on every render, so the shortcuts always act on what is on screen
  useEffect(() => {
    const handleKeyDown = (event) => {
      const key = event.key.toLowerCase()
      const isShortcut = event.ctrlKey || event.metaKey

      if (!record) {
        if (!isShortcut || key !== "a" || isTyping()) return
        event.preventDefault()
        openNew()
      } else if (isShortcut && key === "s") {
        event.preventDefault()
        formRef.current?.requestSubmit()
      } else if (key === "escape") {
        event.preventDefault()
        close()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  })

  /** What a form field needs to show and change one value of the record */
  const field = (name) => ({
    id: name,
    value: record[name] ?? "",
    onChange: (value) => setRecord((current) => ({ ...current, [name]: value })),
  })

  return {
    record, isNew, isBusy, canEdit, formRef, confirmingId, setConfirmingId,
    openNew, openExisting, close, save, remove, field,
  }
}
