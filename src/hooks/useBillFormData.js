import { useEffect } from "react"
import dataService from "../services/DataService"
import { useDropdownData } from "./useLazyData"

/** One kind of record for the pickers, reloaded whenever a record of that kind changes */
function useSharedRecords(type) {
  const { data, refresh } = useDropdownData(type)

  useEffect(() => {
    dataService.registerRefreshCallback(type, refresh)
    return () => dataService.unregisterRefreshCallback(type, refresh)
  }, [type, refresh])

  return data
}

/** The records a bill is made from */
export function useBillFormData() {
  return {
    clients: useSharedRecords("clients"),
    products: useSharedRecords("products"),
    fieldOfficers: useSharedRecords("fieldOfficers"),
    salesmen: useSharedRecords("salesmen"),
  }
}
