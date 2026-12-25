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
    <div className="mb-4 bg-emerald-600 text-white px-4 py-3 rounded-2xl shadow-lg flex items-center justify-between animate-fadeIn">
      <div className="flex items-center gap-2 font-bold text-sm">
        <Icon name="update" className="w-5 h-5" />
        <span>{describeUpdate(update)}</span>
      </div>
      {update.downloaded && can("application", "write") && (
        <button
          onClick={install}
          disabled={update.installing}
          className="bg-white text-emerald-800 hover:bg-emerald-50 disabled:opacity-60 px-4 py-1.5 rounded-xl font-extrabold text-xs shadow transition-all"
        >
          {update.installing ? "Restarting..." : "Install & Restart"}
        </button>
      )}
    </div>
  )
}
