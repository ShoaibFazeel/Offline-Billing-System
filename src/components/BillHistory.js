import { useState } from "react"
import { Link } from "react-router-dom"
import { useLazyData } from "../hooks/useLazyData"
import { useSession } from "../hooks/useSession"
import { getInvoiceNumber, sortByInvoiceNumber } from "../services/billItems"
import configService from "../services/ConfigService"
import { formatMoney } from "../services/money"
import storageService from "../services/StorageService"
import { CancelledBadge, HeaderFigure, HeaderFigures } from "./BillParts"
import CancelInvoiceButton from "./CancelInvoiceButton"
import HiddenAmount from "./HiddenAmount"
import Icon from "./Icon"
import { LoadError, LoadMoreButton, PageHeader, PageLayout, Spinner, TableHead, TableTitle } from "./PageParts"

const COLUMNS = ["Invoice No.", "Party Name", "Address", "Date", "Total Amount", "Actions"]

// Where each filter is remembered, for coming back from a bill
const FILTER_KEYS = { search: "billHistorySearchTerm", fromDate: "billHistoryDateFrom", toDate: "billHistoryDateTo" }

function useStoredFilters() {
  const [filters, setFilters] = useState(() =>
    Object.fromEntries(Object.entries(FILTER_KEYS).map(([name, key]) => [name, storageService.getLocalItem(key) || ""])),
  )

  const changeFilters = (changes) => {
    for (const [name, value] of Object.entries(changes)) storageService.setLocalItem(FILTER_KEYS[name], value)
    setFilters((current) => ({ ...current, ...changes }))
  }

  return [filters, changeFilters]
}

export default function BillHistory() {
  const [filters, changeFilters] = useStoredFilters()
  const hasFilters = Object.values(filters).some(Boolean)
  const list = useLazyData("bills", filters)
  const bills = sortByInvoiceNumber(list.data)
  const shownRevenue = bills.reduce((sum, bill) => (bill.isCancelled ? sum : sum + bill.totalAmount), 0)

  return (
    <PageLayout>
      <PageHeader icon="document" title="Bill History & Invoices" subtitle="Find and open customer invoices">
        <HeaderFigures>
          <HeaderFigure label="Total Revenue">
            <HiddenAmount amount={list.overallAmount} label="total revenue" className="text-xl font-bold tracking-tight text-white" />
          </HeaderFigure>
          <div className="pl-4 border-l border-white/20">
            <HeaderFigure label={`Shown Invoices (${bills.length})`}>
              <HiddenAmount amount={shownRevenue} label="revenue of shown invoices" className="text-xl font-bold tracking-tight text-white" />
            </HeaderFigure>
          </div>
        </HeaderFigures>
      </PageHeader>

      <FilterCard filters={filters} hasFilters={hasFilters} onChange={changeFilters} />

      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 overflow-hidden">
        <TableTitle title="Invoice Records" count={`${bills.length} shown of ${list.total}`} />
        <LoadError message={list.error} onRetry={list.refresh} />
        {list.loading && bills.length === 0 && <Spinner text="Loading bills..." />}

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <TableHead columns={COLUMNS} />
            <tbody className="bg-white divide-y divide-gray-200">
              {bills.map((bill) => (
                <BillRow key={bill._id} bill={bill} onCancelled={list.refresh} />
              ))}
              {bills.length === 0 && (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-6 py-12 text-center text-sm text-gray-500">
                    <div className="w-12 h-12 bg-slate-100 text-gray-400 rounded-full flex items-center justify-center mx-auto mb-2">
                      <Icon name="search" className="w-6 h-6" />
                    </div>
                    {hasFilters ? "No bills found matching your search filters." : "No bills available in the history."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {bills.length > 0 && (
          <div className="p-4 border-t border-gray-200 bg-slate-50 flex justify-between items-center">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Filtered Items Total</span>
            <HiddenAmount amount={list.totalAmount} label="filtered items total" className="text-xl font-black text-gray-900" />
          </div>
        )}
      </div>

      {list.hasMore && <LoadMoreButton label="Load More Bills" isLoading={list.loading} onClick={list.loadMore} />}
    </PageLayout>
  )
}

const filterLabelClass = "block text-gray-700 text-xs font-bold uppercase tracking-wider mb-1.5"
const filterInputClass =
  "bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm font-medium transition-all"

function DateFilter({ label, name, value, onChange }) {
  return (
    <div>
      <label className={filterLabelClass}>{label}</label>
      <input
        type="date"
        name={name}
        className={`w-full p-2.5 ${filterInputClass}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

function FilterCard({ filters, hasFilters, onChange }) {
  return (
    <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-5 mb-6">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider flex items-center gap-2">
          <Icon name="filter" className="w-4 h-4 text-blue-600" />
          Filter Invoices
        </h2>
        {hasFilters && (
          <button
            onClick={() => onChange({ search: "", fromDate: "", toDate: "" })}
            className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline transition-colors"
          >
            Reset Filters
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className={filterLabelClass}>Search Invoice / Party Name</label>
          <div className="relative">
            <input
              type="text"
              autoFocus
              placeholder="Type party name or invoice number..."
              className={`w-full pl-9 pr-3 py-2.5 ${filterInputClass}`}
              value={filters.search}
              onChange={(event) => onChange({ search: event.target.value })}
            />
            <Icon name="search" className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
          </div>
        </div>
        <DateFilter label="From Date" name="from" value={filters.fromDate} onChange={(fromDate) => onChange({ fromDate })} />
        <DateFilter label="To Date" name="to" value={filters.toDate} onChange={(toDate) => onChange({ toDate })} />
      </div>
    </div>
  )
}

const cellClass = "px-6 py-4 whitespace-nowrap text-sm"

function BillRow({ bill, onCancelled }) {
  const { can } = useSession()

  return (
    <tr className="hover:bg-slate-50/80 transition-colors">
      <td className={`${cellClass} font-bold text-blue-700`}>
        <span className="px-2.5 py-1 bg-blue-50 border border-blue-200 rounded-lg">#{getInvoiceNumber(bill)}</span>
        {bill.isCancelled && (
          <div className="mt-2">
            <CancelledBadge />
          </div>
        )}
      </td>
      <td className={`${cellClass} font-bold text-gray-900`}>{bill.clientName}</td>
      <td className={`${cellClass} text-gray-500`}>{bill.clientAddress || "-"}</td>
      <td className={`${cellClass} text-gray-600 font-medium`}>{configService.formatDate(bill.billDate)}</td>
      <td className={`${cellClass} font-extrabold ${bill.isCancelled ? "text-gray-400 line-through" : "text-gray-900"}`}>
        {formatMoney(bill.totalAmount)}
      </td>
      <td className={`${cellClass} text-right font-medium`}>
        <div className="flex justify-end items-center gap-2">
          <Link
            to={`/bill/${bill._id}`}
            onClick={() => storageService.setLocalItem("billSourcePage", "bills")}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-bold transition-colors"
          >
            <Icon name="eye" className="w-3.5 h-3.5" />
            {bill.isCancelled || !can("bills", "write") ? "View" : "View / Edit"}
          </Link>
          <CancelInvoiceButton bill={bill} look="row" onCancelled={onCancelled} />
        </div>
      </td>
    </tr>
  )
}
