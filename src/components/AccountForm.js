import { useState } from "react"
import toast from "react-hot-toast"
import { useRunOnce } from "../hooks/useRunOnce"
import { useSession } from "../hooks/useSession"
import { getApiErrorMessage } from "../services/apiError"
import { primaryButtonClass, TextField } from "./FormFields"

/** Lets the logged-in user change their own username and password */
export default function AccountForm({ submitLabel, passwordRequired = false }) {
  const { session, updateAccount } = useSession()
  const [username, setUsername] = useState(session.username)
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [repeatedPassword, setRepeatedPassword] = useState("")
  const [isBusy, runOnce] = useRunOnce()

  const handleSubmit = (event) => {
    event.preventDefault()
    if (newPassword !== repeatedPassword) {
      toast.error("The new passwords do not match")
      return
    }
    runOnce(async () => {
      try {
        await updateAccount({ username, currentPassword, newPassword })
        setCurrentPassword("")
        setNewPassword("")
        setRepeatedPassword("")
        toast.success("Your account was updated")
      } catch (error) {
        toast.error(getApiErrorMessage(error))
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <TextField id="ownUsername" label="Username" value={username} onChange={setUsername} required />
      <TextField id="currentPassword" label="Current Password" type="password" value={currentPassword} onChange={setCurrentPassword} required />
      <TextField
        id="newPassword"
        label="New Password"
        type="password"
        value={newPassword}
        onChange={setNewPassword}
        required={passwordRequired}
        hint={passwordRequired ? "At least 6 characters" : "At least 6 characters. Leave blank to keep your current password."}
      />
      <TextField id="repeatedPassword" label="Repeat New Password" type="password" value={repeatedPassword} onChange={setRepeatedPassword} required={passwordRequired || newPassword !== ""} />
      <button type="submit" disabled={isBusy} className={primaryButtonClass}>
        {isBusy ? "Saving..." : submitLabel}
      </button>
    </form>
  )
}
