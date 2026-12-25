import toast from "react-hot-toast"
import { useSession } from "../hooks/useSession"
import { getApiErrorMessage } from "../services/apiError"
import AccountForm from "./AccountForm"
import Icon from "./Icon"
import { CardHeader, PageHeader, PageLayout } from "./PageParts"

const THEMES = [
  { theme: "light", label: "Light", icon: "sun" },
  { theme: "dark", label: "Dark", icon: "moon" },
]

/** Saved with the user, so everyone on this computer gets their own */
function ThemeCard() {
  const { session, setTheme } = useSession()

  const choose = (theme) =>
    setTheme(theme).catch((error) => {
      console.error("Error saving the theme:", error)
      toast.error(getApiErrorMessage(error, "Failed to save the theme"))
    })

  return (
    <section className="glass-card mb-4 max-w-xl p-6">
      <CardHeader title="Theme" />
      <p className="mb-4 text-sm text-ink-soft">Only for you. The app changes to it when you log in.</p>
      <div role="group" aria-label="Theme" className="grid grid-cols-2 gap-1 rounded-full bg-surface/50 p-1">
        {THEMES.map(({ theme, label, icon }) => (
          <button
            key={theme}
            type="button"
            onClick={() => choose(theme)}
            aria-pressed={session.theme === theme}
            className={`pill ${session.theme === theme ? "bg-main text-on-main" : "hover:bg-surface/80"}`}
          >
            <Icon name={icon} className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>
    </section>
  )
}

export default function MyProfile() {
  const { session } = useSession()

  return (
    <PageLayout>
      <PageHeader title="My Profile" subtitle={`${session.username}, ${session.roleName}`} />
      <ThemeCard />
      <section className="glass-card max-w-xl p-6">
        <CardHeader title="Change username or password" />
        <AccountForm submitLabel="Save Changes" />
      </section>
    </PageLayout>
  )
}
