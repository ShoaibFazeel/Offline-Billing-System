const CACHE_DURATION = 5 * 60 * 1000

/** The backend method that lists each kind of record */
const LIST_METHODS = {
  products: "getProducts",
  clients: "getClients",
  fieldOfficers: "getFieldOfficers",
  salesmen: "getSalesmen",
  bills: "getBills",
  lowStockProducts: "getLowStockProducts",
}

/** Loads the lists for the screens, and keeps them for a while so that a screen opens at once */
class DataService {
  cache = new Map() // key: { data, time }
  cacheVersion = 0 // goes up whenever data changes
  refreshCallbacks = new Map()

  async fetchWithCache(key, fetchData) {
    const cached = this.cache.get(key)
    if (cached && Date.now() - cached.time < CACHE_DURATION) return cached.data

    const { cacheVersion } = this
    const data = await fetchData()
    // Data that changed while loading is already out of date, so don't keep it
    if (cacheVersion === this.cacheVersion) this.cache.set(key, { data, time: Date.now() })
    return data
  }

  /** One page. options holds the limit, offset and filters that the backend offers for this kind. */
  getPage(kind, options) {
    return this.fetchWithCache(`${kind} ${JSON.stringify(options)}`, () => window.api[LIST_METHODS[kind]](options))
  }

  getAll(kind) {
    return this.fetchWithCache(`${kind} all`, () => window.api[LIST_METHODS[kind]]())
  }

  getDashboardStats() {
    return this.fetchWithCache("dashboardStats", () => window.api.getDashboardStats())
  }

  /** Kept under "bills", because it changes with every bill */
  getSalesSummary(today) {
    return this.fetchWithCache(`bills sales ${today}`, () => window.api.getSalesSummary(today))
  }

  getCompanyInfo() {
    return this.fetchWithCache("companyInfo", () => window.api.getCompanyInfo())
  }

  /** Has the callback called whenever this kind of record changes. Returns a function that stops it. */
  onChange(kind, callback) {
    if (!this.refreshCallbacks.has(kind)) this.refreshCallbacks.set(kind, new Set())
    const callbacks = this.refreshCallbacks.get(kind)
    callbacks.add(callback)
    return () => callbacks.delete(callback)
  }

  /** To be called after every change, with each kind of record that it touched */
  markChanged(...kinds) {
    this.cacheVersion += 1
    for (const key of [...this.cache.keys()]) {
      // "products" also covers the low stock products
      if (key === "dashboardStats" || kinds.some((kind) => key.toLowerCase().includes(kind.toLowerCase()))) this.cache.delete(key)
    }
    for (const kind of kinds) this.refreshCallbacks.get(kind)?.forEach((callback) => callback())
  }

  /** A saved or cancelled bill also changes the stock */
  markBillsChanged() {
    this.markChanged("bills", "products")
  }

  clearAllCache() {
    this.cacheVersion += 1
    this.cache.clear()
  }
}

const dataService = new DataService()

export default dataService
