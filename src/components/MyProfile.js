import { useSession } from "../hooks/useSession"
import AccountForm from "./AccountForm"

export default function MyProfile() {
  const { session } = useSession()

  return (
    <div className="max-w-7xl mx-auto pb-12 px-2 sm:px-4">
      <div className="mb-6 bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 rounded-2xl shadow-xl p-6 text-white">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">My Profile</h1>
        <p className="text-blue-200 text-sm mt-0.5">
          {session.username} · {session.roleName}
        </p>
      </div>
      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 sm:p-8">
        <div className="max-w-md">
          <h2 className="text-lg font-extrabold text-gray-900 mb-5">Change username or password</h2>
          <AccountForm submitLabel="Save Changes" />
        </div>
      </div>
    </div>
  )
}
