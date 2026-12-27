import { useEffect, useState } from "react"
import configService from "../services/ConfigService"
import dataService from "../services/DataService"

/** The sales of the last 7 days, today last. null while loading, and for users who may not see them. */
export function useSalesSummary(isAllowed) {
  const [days, setDays] = useState(null)

  useEffect(() => {
    if (!isAllowed) return
    dataService
      .getSalesSummary(configService.getTodayIsoDate())
      .then(setDays)
      .catch((error) => console.error("Error loading the sales:", error))
  }, [isAllowed])

  return days
}
