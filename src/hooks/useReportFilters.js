import { useEffect, useState } from "react"
import configService from "../services/ConfigService"
import storageService from "../services/StorageService"

const STORAGE_KEY = "reportsFilters"

const getDefaultDates = () => {
  const today = configService.getTodayIsoDate()
  return { from: today, to: today }
}

const NO_FILTERS = {
  addressFilter: "",
  clientFilter: "",
  companyFilter: "",
  companyReportFilter: "",
  fieldOfficerFilter: "",
  salesmanFilter: "",
  searchTerm: "",
  selectedCompanyForItem: "",
  selectedItemName: "",
  selectedProductId: "",
}

function loadFilters() {
  let saved = {}
  try {
    saved = JSON.parse(storageService.getLocalItem(STORAGE_KEY)) || {}
  } catch {
    // Start with the default filters
  }
  return {
    ...NO_FILTERS,
    reportType: "daily",
    groupBy: "address",
    showAdvancedFilters: false,
    ...saved,
    dateFilter: { ...getDefaultDates(), ...saved.dateFilter },
  }
}

/** The filters of the reports page. They are remembered for coming back from a bill. */
export function useReportFilters() {
  const [filters, setFilters] = useState(loadFilters)

  useEffect(() => {
    storageService.setLocalItem(STORAGE_KEY, JSON.stringify(filters))
  }, [filters])

  const changeFilters = (changes) => setFilters((current) => ({ ...current, ...changes }))
  /** Keeps the report type and how the page is arranged */
  const clearFilters = () => changeFilters({ ...NO_FILTERS, dateFilter: getDefaultDates() })

  return { filters, changeFilters, clearFilters }
}
