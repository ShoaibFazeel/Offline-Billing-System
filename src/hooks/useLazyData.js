import { useCallback, useEffect, useRef, useState } from "react"
import { getApiErrorMessage } from "../services/apiError"
import dataService from "../services/DataService"

const NOTHING = { data: [], total: 0, hasMore: false, totalAmount: 0, overallAmount: 0 }

/**
 * A long list that is loaded in pages: either more and more of it with loadMore, or one page at a
 * time with goToPage. It starts again at the first page when a filter changes.
 */
export function useLazyData(kind, filters, pageSize = 50) {
  const [list, setList] = useState(NOTHING)
  const [currentPage, setCurrentPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const latestRequest = useRef(0)
  const filterKey = JSON.stringify(filters) // stays the same for equal filters, unlike the object

  const load = useCallback(
    async (offset, isMore = false) => {
      // An older request that takes longer must not overwrite newer data
      const request = (latestRequest.current += 1)
      const isLatest = () => request === latestRequest.current
      setLoading(true)
      setError(null)
      try {
        const page = await dataService.getPage(kind, { ...JSON.parse(filterKey), limit: pageSize, offset })
        if (!isLatest()) return
        setList((current) => ({ ...NOTHING, ...page, data: isMore ? [...current.data, ...page.data] : page.data }))
      } catch (loadError) {
        console.error(`Error loading ${kind}:`, loadError)
        if (!isLatest()) return
        setError(getApiErrorMessage(loadError))
        setList(NOTHING)
      }
      setLoading(false)
    },
    [kind, filterKey, pageSize],
  )

  const goToPage = useCallback(
    (page) => {
      setCurrentPage(page)
      return load((page - 1) * pageSize)
    },
    [load, pageSize],
  )
  const refresh = useCallback(() => goToPage(1), [goToPage])

  const loadMore = () => {
    if (!loading && list.hasMore) load(list.data.length, true)
  }

  useEffect(() => {
    refresh()
    return () => {
      latestRequest.current += 1
    }
  }, [refresh])

  return { ...list, currentPage, loading, error, refresh, loadMore, goToPage }
}
