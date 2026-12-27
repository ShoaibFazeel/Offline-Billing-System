import { useEffect, useState } from "react"
import { getApiErrorMessage } from "../services/apiError"
import dataService from "../services/DataService"

/** The counts, latest bills and company details of the dashboard. stats is null until they are loaded. */
export function useDashboardStats() {
  const [state, setState] = useState({ stats: null, companyInfo: null, error: null })

  useEffect(() => {
    Promise.all([dataService.getDashboardStats(), dataService.getCompanyInfo()])
      .then(([stats, companyInfo]) => setState({ stats, companyInfo, error: null }))
      .catch((error) => {
        console.error("Error loading the dashboard:", error)
        setState((current) => ({ ...current, error: getApiErrorMessage(error) }))
      })
  }, [])

  return state
}
