import { useCallback, useEffect, useState } from "react"
import { getApiErrorMessage } from "../services/apiError"
import dataService from "../services/DataService"

/** Every record of one kind, loaded again whenever one of them changes */
export function useAllRecords(kind) {
  const [data, setData] = useState([])
  const [error, setError] = useState(null)

  const refresh = useCallback(async () => {
    try {
      setData(await dataService.getAll(kind))
      setError(null)
    } catch (loadError) {
      console.error(`Error loading ${kind}:`, loadError)
      setError(getApiErrorMessage(loadError))
    }
  }, [kind])

  useEffect(() => {
    refresh()
    return dataService.onChange(kind, refresh)
  }, [kind, refresh])

  return { data, error, refresh }
}
