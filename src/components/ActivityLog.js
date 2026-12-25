import { useEffect, useState } from "react"
import configService from "../services/ConfigService"
import { getApiErrorMessage } from "../services/apiError"

const PAGE_SIZE = 50

export function ActivityList({ entries }) {
  return (
    <ul className="divide-y divide-gray-100">
      {entries.map((entry) => (
        <li key={entry._id} className="py-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span className="w-44 shrink-0 text-gray-500">
            {configService.formatDate(entry.at)} {configService.formatTime(entry.at)}
          </span>
          <span className="w-32 shrink-0 font-bold text-gray-900 break-words">{entry.username}</span>
          <span className="flex-1 min-w-[12rem] text-gray-700 break-words">{entry.description}</span>
        </li>
      ))}
    </ul>
  )
}

/** Settings tab for admins: who did what, newest first */
export default function ActivityLog() {
  const [entries, setEntries] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState("")

  const loadMore = async () => {
    const offset = entries.length
    try {
      const page = await window.api.getActivity({ limit: PAGE_SIZE, offset })
      setEntries((current) => [...current.slice(0, offset), ...page.data]) // a double click loads a page once
      setHasMore(page.hasMore)
    } catch (loadError) {
      console.error("Error loading activity:", loadError)
      setError(getApiErrorMessage(loadError))
    }
  }

  useEffect(() => {
    loadMore()
  }, [])

  return (
    <div>
      <div className="mb-4 pb-4 border-b border-gray-100">
        <h2 className="text-lg font-extrabold text-gray-900">Activity</h2>
        <p className="text-xs text-gray-500 mt-1">Logins and changes to bills, products, users and data, with the newest first</p>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <ActivityList entries={entries} />
      {hasMore && (
        <button type="button" onClick={loadMore} className="mt-4 bg-slate-100 hover:bg-slate-200 text-gray-800 font-bold py-2 px-4 rounded-xl text-xs">
          Show More
        </button>
      )}
    </div>
  )
}
