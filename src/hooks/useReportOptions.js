import { useEffect, useState } from "react"
import dataService from "../services/DataService"

const trim = (text) => (text || "").trim()
const listUnique = (values) => [...new Set(values.filter(Boolean))].sort()

async function loadOptions() {
  const [clients, products, fieldOfficers, salesmen] = await Promise.all(
    ["clients", "products", "fieldOfficers", "salesmen"].map((kind) => dataService.getAll(kind)),
  )
  return {
    clients: [...clients].sort((a, b) => (a.clientName || "").localeCompare(b.clientName || "")),
    products: products.map((product) => ({
      ...product,
      productName: trim(product.productName),
      companyName: trim(product.companyName),
      containerSize: trim(product.containerSize),
    })),
    fieldOfficers,
    salesmen,
    companies: listUnique(products.map((product) => trim(product.companyName))),
    addresses: listUnique(clients.map((client) => client.clientAddress)),
  }
}

/** What can be chosen in the report filters. options is null while it is loading. */
export function useReportOptions() {
  const [state, setState] = useState({ options: null, error: null })

  const load = async () => {
    setState({ options: null, error: null })
    try {
      setState({ options: await loadOptions(), error: null })
    } catch (error) {
      console.error("Error loading the report filters:", error)
      setState({ options: null, error: "Failed to load report data. Please try again later." })
    }
  }

  useEffect(() => {
    load()
  }, [])

  const reload = () => {
    dataService.clearAllCache()
    load()
  }

  return { ...state, reload }
}
