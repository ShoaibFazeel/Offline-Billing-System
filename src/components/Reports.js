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
import { CardHeader, EmptyState, PageHeader, PageLayout, Spinner } from "./PageParts"
import DailyReport from "./reports/DailyReport"
import ReportFilters, { ReportTypeTabs } from "./reports/ReportFilters"
import { getReportType } from "./reports/reportTypes"
import { CompanyReport, ItemCompanyReport, ItemReport } from "./reports/SalesReports"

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
      <section className="glass-card">
        <EmptyState title="Error Loading Data" text={message}>
          <button onClick={onRetry} className="pill-dark">Try Again</button>
        </EmptyState>
      </section>
    </div>
  )
}

function ReportsPage({ options, onReloadOptions }) {
  const { filters, changeFilters, clearFilters } = useReportFilters()
  const [resetCount, setResetCount] = useState(0)
  const { bills, isLoading, load, clear } = useReportBills()

  const { clients, products, companies } = options
  const { reportType } = filters
  const { totalLabel } = getReportType(reportType)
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
      <PageHeader title="Sales Reports" subtitle="Analyze daily sales, item performance, and company reports">
        <HeaderFigures>
          <HeaderFigure label={totalLabel}>{formatMoney(report?.totalAmount)}</HeaderFigure>
        </HeaderFigures>
      </PageHeader>

      <ReportTypeTabs selected={reportType} onSelect={(type) => handleFilterChange({ reportType: type })} />

      <section className="glass-card mb-4">
        <CardHeader title="Report Filters">
          <button onClick={handleReset} className="text-link">Reset Filters</button>
        </CardHeader>
        {/* The key also empties search boxes in which nothing was chosen yet */}
        <ReportFilters key={resetCount} filters={filters} options={options} onChange={handleFilterChange} />

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-5">
          <button onClick={onReloadOptions} className="text-link flex items-center gap-1.5">
            <Icon name="refresh" className="w-4 h-4" />
            Refresh Filter Options
          </button>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => openPdf(createPdfBytes)} disabled={!report} className="pill-light">
              <Icon name="printer" className="w-4 h-4" />
              Print Report
            </button>
            <button onClick={() => downloadPdf(createPdfBytes, getReportFileName(filters, product))} disabled={!report} className="pill-light">
              <Icon name="download" className="w-4 h-4" />
              Generate PDF
            </button>
            <button onClick={generateReport} disabled={isLoading} className="pill-dark">
              {isLoading ? "Generating..." : "Generate Report"}
            </button>
          </div>
        </div>
      </section>

      {!report && (
        <div className="py-12 text-center text-sm text-ink-soft" role={isLoading ? "status" : undefined}>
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
