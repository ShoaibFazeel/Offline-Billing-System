import { useSession } from "../hooks/useSession"
import AccountForm from "./AccountForm"
import { PageHeader, PageLayout } from "./PageParts"

export default function MyProfile() {
  const { session } = useSession()

  return (
    <PageLayout>
      <PageHeader title="My Profile" subtitle={`${session.username} · ${session.roleName}`} />
      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 sm:p-8">
        <div className="max-w-md">
          <h2 className="text-lg font-extrabold text-gray-900 mb-5">Change username or password</h2>
          <AccountForm submitLabel="Save Changes" />
        </div>
      </div>
    </PageLayout>
  )
}
