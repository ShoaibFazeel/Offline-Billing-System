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
import { CardHeader, EmptyState, LoadError, LoadMoreButton, PageHeader, PageLayout, Spinner, TableHead, TableTitle } from "./PageParts"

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
      <PageHeader title="Bill History & Invoices" subtitle="Find and open customer invoices">
        <HeaderFigures>
          <HeaderFigure label="Total Revenue">
            <HiddenAmount amount={list.overallAmount} label="total revenue" />
          </HeaderFigure>
          <HeaderFigure label={`Shown Invoices (${bills.length})`}>
            <HiddenAmount amount={shownRevenue} label="revenue of shown invoices" />
          </HeaderFigure>
        </HeaderFigures>
      </PageHeader>

      <FilterCard filters={filters} hasFilters={hasFilters} onChange={changeFilters} />

      <section className="glass-card">
        <TableTitle title="Invoice Records" count={`${bills.length} shown of ${list.total}`} />
        <LoadError message={list.error} onRetry={list.refresh} />
        {list.loading && bills.length === 0 && <Spinner text="Loading bills..." />}
        {!list.loading && bills.length === 0 && (
          <EmptyState text={hasFilters ? "No bills found matching your search filters." : "No bills available in the history."} />
        )}

        {bills.length > 0 && (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <TableHead columns={COLUMNS} />
                <tbody>
                  {bills.map((bill) => (
                    <BillRow key={bill._id} bill={bill} onCancelled={list.refresh} />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-ink/10 pt-4">
              <span className="text-sm text-ink-soft">Filtered Items Total</span>
              <HiddenAmount amount={list.totalAmount} label="filtered items total" className="text-xl font-semibold tabular-nums" />
            </div>
          </>
        )}
      </section>

      {list.hasMore && <LoadMoreButton label="Load More Bills" isLoading={list.loading} onClick={list.loadMore} />}
    </PageLayout>
  )
}

function DateFilter({ label, name, value, onChange }) {
  return (
    <div>
      <label className="field-label" htmlFor={`${name}-date`}>{label}</label>
      <input id={`${name}-date`} type="date" name={name} className="field" value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

function FilterCard({ filters, hasFilters, onChange }) {
  return (
    <section className="glass-card mb-4">
      <CardHeader title="Filter Invoices">
        {hasFilters && (
          <button onClick={() => onChange({ search: "", fromDate: "", toDate: "" })} className="text-link">Reset Filters</button>
        )}
      </CardHeader>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr_1fr]">
        <div>
          <label className="field-label" htmlFor="bill-search">Search Invoice / Party Name</label>
          <div className="relative">
            <input
              id="bill-search"
              type="text"
              autoFocus
              placeholder="Type party name or invoice number..."
              className="field pl-10"
              value={filters.search}
              onChange={(event) => onChange({ search: event.target.value })}
            />
            <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          </div>
        </div>
        <DateFilter label="From Date" name="from" value={filters.fromDate} onChange={(fromDate) => onChange({ fromDate })} />
        <DateFilter label="To Date" name="to" value={filters.toDate} onChange={(toDate) => onChange({ toDate })} />
      </div>
    </section>
  )
}

function BillRow({ bill, onCancelled }) {
  const { can } = useSession()

  return (
    <tr>
      <td className="font-semibold tabular-nums whitespace-nowrap">
        #{getInvoiceNumber(bill)}
        {bill.isCancelled && <span className="ml-2"><CancelledBadge /></span>}
      </td>
      <td className="font-semibold">{bill.clientName}</td>
      <td className="text-ink-soft">{bill.clientAddress || "-"}</td>
      <td className="tabular-nums whitespace-nowrap">{configService.formatDate(bill.billDate)}</td>
      <td className={`font-semibold tabular-nums whitespace-nowrap ${bill.isCancelled ? "text-ink-soft line-through" : ""}`}>
        {formatMoney(bill.totalAmount)}
      </td>
      <td>
        <div className="flex items-center justify-end gap-2">
          <Link to={`/bill/${bill._id}`} onClick={() => storageService.setLocalItem("billSourcePage", "bills")} className="chip">
            <Icon name="eye" className="w-3.5 h-3.5" />
            {bill.isCancelled || !can("bills", "write") ? "View" : "View / Edit"}
          </Link>
          <CancelInvoiceButton bill={bill} look="row" onCancelled={onCancelled} />
        </div>
      </td>
    </tr>
  )
}
