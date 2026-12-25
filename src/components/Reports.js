import { useMemo, useRef, useState } from "react"
import toast from "react-hot-toast"
import { useReportFilters } from "../hooks/useReportFilters"
import { useReportOptions } from "../hooks/useReportOptions"
import { downloadPdf, openPdf } from "../printing/pdf"
import { createReportPdf, getReportFileName } from "../printing/reportPdf"
import configService from "../services/ConfigService"
import { formatMoney } from "../services/money"
import { createReport } from "../services/reportData"
import { HeaderFigure, HeaderFigures } from "./BillParts"
import Icon from "./Icon"
import { PageHeader, PageLayout, Spinner } from "./PageParts"
import DailyReport from "./reports/DailyReport"
import ReportFilters, { ReportTypeTabs } from "./reports/ReportFilters"
import { getReportType, REPORT_COLORS } from "./reports/reportTypes"
import { CompanyReport, ItemCompanyReport, ItemReport } from "./reports/SalesReports"

const buttonClass = "flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all"

/** The bills of the chosen dates. null until a report is generated, and again when a filter changes. */
function useReportBills() {
  const [bills, setBills] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const latestRequest = useRef(0)

  const clear = () => {
    latestRequest.current += 1 // bills that are still loading no longer fit the filters
    setBills(null)
    setIsLoading(false)
  }

  const load = async ({ from, to }) => {
    clear()
    const request = latestRequest.current
    const today = configService.getTodayIsoDate()
    setIsLoading(true)
    try {
      const loaded = await window.api.getBills({ fromDate: from || today, toDate: to || today, excludeCancelled: true })
      if (request === latestRequest.current) setBills(loaded)
    } catch (error) {
      console.error("Error fetching bills:", error)
      toast.error("Failed to load report data")
    } finally {
      if (request === latestRequest.current) setIsLoading(false)
    }
  }

  return { bills, isLoading, load, clear }
}

export default function Reports() {
  const { options, error, reload } = useReportOptions()

  if (error) return <LoadFailure message={error} onRetry={reload} />
  if (!options) return <Spinner text="Loading Report Data..." />
  return <ReportsPage options={options} onReloadOptions={reload} />
}

function LoadFailure({ message, onRetry }) {
  return (
    <div className="max-w-7xl mx-auto p-4">
      <div className="bg-red-50 border border-red-200 text-red-700 p-6 rounded-2xl shadow-sm flex items-center justify-between">
        <div>
          <h3 className="font-bold text-lg">Error Loading Data</h3>
          <p className="text-sm mt-1">{message}</p>
        </div>
        <button onClick={onRetry} className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-bold transition-colors">
          Try Again
        </button>
      </div>
    </div>
  )
}

function ReportsPage({ options, onReloadOptions }) {
  const { filters, changeFilters, clearFilters } = useReportFilters()
  const [resetCount, setResetCount] = useState(0)
  const { bills, isLoading, load, clear } = useReportBills()

  const { clients, products, companies } = options
  const { reportType } = filters
  const { color, totalLabel } = getReportType(reportType)
  const report = useMemo(() => bills && createReport({ bills, clients, products }, filters), [bills, clients, products, filters])
  const product = products.find((candidate) => candidate._id === filters.selectedProductId)

  const handleFilterChange = (changes) => {
    changeFilters(changes)
    if (!("showAdvancedFilters" in changes)) clear()
  }

  const handleReset = () => {
    clearFilters()
    clear()
    setResetCount(resetCount + 1)
  }

  const isCompanyMissing = () =>
    reportType === "company" &&
    !companies.some((company) => company.toLowerCase() === filters.companyReportFilter.trim().toLowerCase())

  const generateReport = () => {
    if (isCompanyMissing()) toast.error("Please select a company first")
    else load(filters.dateFilter)
  }

  /** Gives null when something still has to be chosen */
  const createPdfBytes = async () => {
    let missing = null
    if (isCompanyMissing()) missing = "a company"
    else if (reportType === "item" && !product) missing = "a product"
    else if (reportType === "itemCompany" && !filters.selectedItemName) missing = "an item"
    if (missing) {
      toast.error(`Please select ${missing} first`)
      return null
    }
    return createReportPdf({ report, filters, product })
  }

  return (
    <PageLayout>
      <PageHeader icon="chart" title="Sales Reports" subtitle="Analyze daily sales, item performance, and company reports">
        <HeaderFigures>
          <HeaderFigure label={totalLabel}>
            <span className="text-lg sm:text-xl font-bold tracking-tight text-white">{formatMoney(report?.totalAmount)}</span>
          </HeaderFigure>
        </HeaderFigures>
      </PageHeader>

      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-5 mb-6">
        <ReportTypeTabs selected={reportType} onSelect={(type) => handleFilterChange({ reportType: type })} />

        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider flex items-center gap-2">
            <Icon name="filter" className="w-4 h-4 text-blue-600" />
            Report Filters
          </h2>
          <button onClick={handleReset} className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline transition-colors">
            Reset Filters
          </button>
        </div>
        {/* The key also empties search boxes in which nothing was chosen yet */}
        <ReportFilters key={resetCount} filters={filters} options={options} onChange={handleFilterChange} />

        <div className="pt-4 border-t border-gray-200 flex flex-col sm:flex-row justify-between items-center gap-3">
          <button
            onClick={onReloadOptions}
            className="flex items-center gap-2 text-gray-600 bg-gray-100 hover:bg-gray-200 px-5 py-2.5 rounded-xl font-bold transition-colors text-sm w-full sm:w-auto justify-center border border-gray-200 shadow-sm"
          >
            <Icon name="refresh" className="w-4 h-4" />
            Refresh Filter Options
          </button>
          <div className="flex gap-3 w-full sm:w-auto">
            <button
              onClick={generateReport}
              disabled={isLoading}
              className={`${buttonClass} bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white shadow-sm`}
            >
              {isLoading ? "Generating..." : "Generate Report"}
            </button>
            <button
              onClick={() => openPdf(createPdfBytes)}
              disabled={!report}
              className={`${buttonClass} bg-white border border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed text-gray-700 shadow-sm`}
            >
              <Icon name="printer" className="w-4 h-4" />
              Print Report
            </button>
            <button
              onClick={() => downloadPdf(createPdfBytes, getReportFileName(filters, product))}
              disabled={!report}
              className={`${buttonClass} ${REPORT_COLORS[color].button} text-white shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              <Icon name="download" className="w-4 h-4" />
              Generate PDF
            </button>
          </div>
        </div>
      </div>

      {!report && (
        <div className="py-12 text-center text-sm font-semibold text-slate-500" role={isLoading ? "status" : undefined}>
          {isLoading ? "Generating report..." : "Report not generated"}
        </div>
      )}
      {report && reportType === "daily" && <DailyReport report={report} products={products} />}
      {report && reportType === "item" && <ItemReport report={report} product={product} />}
      {report && reportType === "itemCompany" && (
        <ItemCompanyReport report={report} itemName={filters.selectedItemName} companyName={filters.selectedCompanyForItem} />
      )}
      {report && reportType === "company" && <CompanyReport report={report} companyName={filters.companyReportFilter} />}
    </PageLayout>
  )
}
