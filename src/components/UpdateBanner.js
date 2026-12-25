import { useSession } from "../hooks/useSession"
import Icon from "./Icon"

function describeUpdate({ version, error, installing, downloaded, progress }) {
  if (error) return `Update failed: ${error}`
  if (installing) return `Installing update v${version}...`
  if (downloaded) return `Update ready: v${version}`
  return `Downloading update: ${Math.round(progress)}%`
}

/** update and install come from useAppUpdate */
export default function UpdateBanner({ update, install }) {
  const { can } = useSession()
  if (!update) return null

  return (
    <div className="mx-auto mb-4 flex max-w-[1400px] items-center justify-between gap-3 rounded-2xl bg-accent-deep py-2.5 pl-4 pr-2.5 text-on-main appear">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Icon name="update" className="w-5 h-5" />
        <span>{describeUpdate(update)}</span>
      </div>
      {update.downloaded && can("application", "write") && (
        <button
          onClick={install}
          disabled={update.installing}
          className="pill-light px-4 py-1.5"
        >
          {update.installing ? "Restarting..." : "Install & Restart"}
        </button>
      )}
    </div>
  )
}
