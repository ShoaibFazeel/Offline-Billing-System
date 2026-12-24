import { useState, useEffect, useCallback, useRef } from 'react'
import dataService from '../services/DataService'

// Custom hook for lazy loading data with search and pagination
export const useLazyData = (dataType, initialSearchTerm = '', initialLimit = 50, params = {}) => {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [hasMore, setHasMore] = useState(false)
  const [total, setTotal] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [overallAmount, setOverallAmount] = useState(0)
  const [searchTerm, setSearchTerm] = useState(initialSearchTerm)
  const [limit] = useState(initialLimit)
  const [offset, setOffset] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)

  const abortControllerRef = useRef(null)

  // Fetch data function - using useRef to avoid dependency issues
  const fetchDataRef = useRef(null)

  fetchDataRef.current = async (search, resetOffset = true, currentOffset = 0) => {
    // Cancel previous request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    // Each request checks its own signal, so an older one can't overwrite newer data
    const { signal } = (abortControllerRef.current = new AbortController())

    setLoading(true)
    setError(null)

    try {
      const fetchOffset = resetOffset ? 0 : currentOffset

      let result
      switch (dataType) {
        case 'products':
          result = await dataService.getProducts(search, limit, fetchOffset)
          break
        case 'clients':
          result = await dataService.getClients(search, limit, fetchOffset)
          break
        case 'bills':
          result = await dataService.getBills(search, limit, fetchOffset, true, params)
          break
        case 'fieldOfficers':
          result = await dataService.getFieldOfficers(search, limit, fetchOffset)
          break
        case 'salesmen':
          result = await dataService.getSalesmen(search, limit, fetchOffset)
          break
        case 'lowStockProducts':
          result = await dataService.getLowStockProducts(params.threshold || 50, limit, fetchOffset)
          break
        default:
          throw new Error(`Unknown data type: ${dataType}`)
      }

      if (!signal.aborted) {
        if (resetOffset) {
          setData(result.data)
          setOffset(limit)
          setCurrentPage(1)
        } else {
          // If we are doing 'classic' pagination (replacing data), 
          // we use goToPage which sets resetOffset to true but with a specific offset.
          // The current logic for loadMore appends data.
          setData(prev => [...prev, ...result.data])
          setOffset(prev => prev + limit)
        }
        setHasMore(result.hasMore)
        setTotal(result.total)
        setTotalAmount(result.totalAmount || 0)
        setOverallAmount(result.overallAmount || 0)
      }
    } catch (err) {
      if (!signal.aborted) {
        const message = err?.message || 'Unable to load data right now.'
        setError(message)
        setData([])
        setHasMore(false)
        setTotal(0)
        setTotalAmount(0)
        setOverallAmount(0)
      }
    } finally {
      if (!signal.aborted) {
        setLoading(false)
      }
    }
  }

  // Go to a specific page (classic pagination)
  const goToPage = useCallback(async (page) => {
    const newOffset = (page - 1) * limit
    setCurrentPage(page)
    if (fetchDataRef.current) {
      if (abortControllerRef.current) abortControllerRef.current.abort()
      const { signal } = (abortControllerRef.current = new AbortController())
      setLoading(true)
      try {
        let result
        switch (dataType) {
          case 'products':
            result = await dataService.getProducts(searchTerm, limit, newOffset)
            break
          case 'clients':
            result = await dataService.getClients(searchTerm, limit, newOffset)
            break
          case 'bills':
            result = await dataService.getBills(searchTerm, limit, newOffset, true, params)
            break
          case 'fieldOfficers':
            result = await dataService.getFieldOfficers(searchTerm, limit, newOffset)
            break
          case 'salesmen':
            result = await dataService.getSalesmen(searchTerm, limit, newOffset)
            break
          case 'lowStockProducts':
            result = await dataService.getLowStockProducts(params.threshold || 50, limit, newOffset)
            break
          default:
            throw new Error(`Unknown data type: ${dataType}`)
        }

        if (!signal.aborted) {
          setData(result.data)
          setOffset(newOffset + limit)
          setHasMore(result.hasMore)
          setTotal(result.total)
          setTotalAmount(result.totalAmount || 0)
          setOverallAmount(result.overallAmount || 0)
        }
      } catch (err) {
        if (!signal.aborted) {
          const message = err?.message || 'Unable to load data right now.'
          setError(message)
          setData([])
          setHasMore(false)
          setTotal(0)
          setTotalAmount(0)
          setOverallAmount(0)
        }
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }
  }, [dataType, limit, params.threshold, searchTerm])

  // Load more data
  const loadMore = useCallback(() => {
    if (!loading && hasMore && fetchDataRef.current) {
      fetchDataRef.current(searchTerm, false, offset)
    }
  }, [loading, hasMore, searchTerm, offset])

  // Search function
  const search = useCallback((term) => {
    setSearchTerm(term)
    if (fetchDataRef.current) {
      fetchDataRef.current(term, true, 0)
    }
  }, [])

  // Refresh data
  const refresh = useCallback(() => {
    if (fetchDataRef.current) {
      fetchDataRef.current(searchTerm, true, 0)
    }
  }, [searchTerm])

  // Initial load or params change
  useEffect(() => {
    if (fetchDataRef.current) {
      fetchDataRef.current(searchTerm, true, 0)
    }

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [dataType, limit, searchTerm, JSON.stringify(params)])

  return {
    data,
    loading,
    error,
    hasMore,
    total,
    totalAmount,
    overallAmount,
    searchTerm,
    currentPage,
    search,
    loadMore,
    goToPage,
    refresh,
    setData // Allow manual data updates
  }
}

// Custom hook for dropdown data (all items without pagination)
export const useDropdownData = (dataType) => {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      let result
      switch (dataType) {
        case 'products':
          result = await dataService.getAllProducts()
          break
        case 'clients':
          result = await dataService.getAllClients()
          break
        case 'fieldOfficers':
          result = await dataService.getAllFieldOfficers()
          break
        case 'salesmen':
          result = await dataService.getAllSalesmen()
          break
        default:
          throw new Error(`Unknown data type: ${dataType}`)
      }

      setData(result)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [dataType])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const refresh = useCallback(() => {
    fetchData()
  }, [fetchData])

  return {
    data,
    loading,
    error,
    refresh,
    setData
  }
}

// Custom hook for dashboard stats
export const useDashboardStats = () => {
  const [stats, setStats] = useState({
    products: 0,
    clients: 0,
    bills: 0,
    recentBills: []
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [companyInfo, setCompanyInfo] = useState(null)

  const fetchStats = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const [statsData, companyData] = await Promise.all([
        dataService.getDashboardStats(),
        dataService.getCompanyInfo()
      ])

      setStats(statsData)
      setCompanyInfo(companyData)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchStats()
  }, [fetchStats])

  const refresh = useCallback(() => {
    fetchStats()
  }, [fetchStats])

  return {
    stats,
    companyInfo,
    loading,
    error,
    refresh
  }
}
