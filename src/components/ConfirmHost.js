import { useEffect, useState } from "react"
import { useSession } from "../hooks/useSession"
import { setQuestionHandler } from "../services/confirm"
import ConfirmDialog from "./ConfirmDialog"

/** Shows the questions of askToConfirm */
export default function ConfirmHost() {
  const { session } = useSession()
  const [question, setQuestion] = useState(null)
  const isUsable = Boolean(session)

  useEffect(() => {
    setQuestionHandler(setQuestion)
    return () => setQuestionHandler(null)
  }, [])

  // A question must not stay open over the lock screen, where someone else could answer it
  useEffect(() => {
    setQuestion((open) => {
      open?.answer(false)
      return null
    })
  }, [isUsable, session?.isLocked])

  if (!question) return null
  const { answer, ...dialog } = question
  return (
    <ConfirmDialog
      {...dialog}
      onAnswer={(isConfirmed) => {
        setQuestion(null)
        answer(isConfirmed)
      }}
    />
  )
}
