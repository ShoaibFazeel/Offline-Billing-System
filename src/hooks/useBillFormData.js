import { useAllRecords } from "./useAllRecords"

/** The records a bill is made from */
export function useBillFormData() {
  return {
    clients: useAllRecords("clients").data,
    products: useAllRecords("products").data,
    fieldOfficers: useAllRecords("fieldOfficers").data,
    salesmen: useAllRecords("salesmen").data,
  }
}
