import { useEffect, useState } from "react"
import configService from "../services/ConfigService"
import { getApiErrorMessage } from "../services/apiError"
import { SectionTitle } from "./PageParts"

const PAGE_SIZE = 50

export function ActivityList({ entries }) {
  return (
    <ul className="divide-y divide-ink/10">
      {entries.map((entry) => (
        <li key={entry._id} className="py-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span className="w-44 shrink-0 tabular-nums text-ink-soft">
            {configService.formatDate(entry.at)} {configService.formatTime(entry.at)}
          </span>
          <span className="w-32 shrink-0 font-semibold break-words">{entry.username}</span>
          <span className="flex-1 min-w-[12rem] break-words">{entry.description}</span>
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
      <SectionTitle
        className="mb-4"
        title="Activity"
        subtitle="Logins and changes to bills, products, users and data, with the newest first"
      />
      {error && <p role="alert" className="text-sm text-danger-text">{error}</p>}
      <ActivityList entries={entries} />
      {hasMore && (
        <button type="button" onClick={loadMore} className="pill-light mt-4">
          Show More
        </button>
      )}
    </div>
  )
}
