// The reports with one row for each sold item
import { formatMoney } from "../../services/money"
import { groupSalesByClient } from "../../services/reportData"
import {
  actionsColumn, addressColumn, dateColumn, discountColumn, EmptyReport, formatCount, invoiceColumn, itemColumn, partyColumn, phoneColumn,
  quantityColumn, quantityWithBonusColumn, rateColumn, ReportCard, ReportTable, ReportTag, totalColumn, ViewBillLink,
} from "./ReportTable"
import { REPORT_COLORS } from "./reportTypes"

const viewColumn = (color) => actionsColumn((sale) => <ViewBillLink billKey={sale.billKey} color={color} />)

const ITEM_COLUMNS = [
  invoiceColumn("Invoice No.", "emerald"),
  dateColumn,
  partyColumn,
  addressColumn,
  { ...quantityColumn, align: "left" },
  { ...totalColumn, title: "Amount", align: "left" },
  viewColumn("emerald"),
]
const ITEM_COMPANY_COLUMNS = [
  invoiceColumn("Bill Number", "purple"),
  dateColumn,
  partyColumn,
  addressColumn,
  phoneColumn,
  quantityWithBonusColumn,
  rateColumn,
  discountColumn,
  totalColumn,
  viewColumn("purple"),
]
const COMPANY_COLUMNS = [
  invoiceColumn("Bill Number", "indigo"),
  dateColumn,
  itemColumn,
  quantityColumn,
  rateColumn,
  discountColumn,
  totalColumn,
  viewColumn("indigo"),
]

/** Sales in one table. figures is a list of { label, value } below it. */
function SalesCard({ title, tags, countText, color, columns, isCompact, report, figures }) {
  const captionClass = "text-xs font-bold text-gray-500 uppercase tracking-wider"
  return (
    <ReportCard>
      <div className="p-4 bg-slate-50 border-b border-gray-200 flex flex-col sm:flex-row justify-between sm:items-center gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-bold text-gray-800 text-sm">{title}</h3>
          {tags.filter(Boolean).map((tag) => (
            <ReportTag key={tag} color={color}>{tag}</ReportTag>
          ))}
        </div>
        <ReportTag color={color}>{countText}</ReportTag>
      </div>
      <ReportTable columns={columns} rows={report.sales} color={color} isCompact={isCompact} />
      <div className="p-4 border-t border-gray-200 bg-slate-50 flex flex-col sm:flex-row justify-between items-center gap-3">
        <div className="flex flex-wrap items-center gap-6">
          {figures.map(({ label, value }) => (
            <div key={label} className="flex items-center gap-2">
              <span className={captionClass}>{label}</span>
              <span className={`px-3 py-1 text-sm font-black rounded-lg ${REPORT_COLORS[color].tag}`}>{value}</span>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <span className={captionClass}>Total Amount</span>
          <div className="text-xl font-black text-gray-900">{formatMoney(report.totalAmount)}</div>
        </div>
      </div>
    </ReportCard>
  )
}

export function ItemReport({ report, product }) {
  if (report.sales.length === 0) {
    const text = product
      ? "No sales found for this product in the selected date range."
      : "Please select a product and date range to view the report."
    return <EmptyReport icon="stack" title="No sales found" text={text} />
  }
  return (
    <SalesCard
      title="Item Sales"
      tags={[product?.productName]}
      countText={formatCount(report.sales.length, "record")}
      color="emerald"
      columns={ITEM_COLUMNS}
      report={report}
      figures={[
        { label: "Grand Total Quantity", value: report.totalQuantity },
        { label: "Total Records", value: report.sales.length },
      ]}
    />
  )
}

export function ItemCompanyReport({ report, itemName, companyName }) {
  if (!itemName) {
    const text = "Select an item from the dropdown above to view its companies and sales details."
    return <EmptyReport icon="building" title="Please select an item" text={text} />
  }
  if (report.sales.length === 0) {
    const text = `No sales records found for "${itemName}" ${companyName ? `by ${companyName} ` : ""}within the selected date range.`
    return <EmptyReport icon="building" title="No sales found" text={text} />
  }
  return (
    <SalesCard
      title="Item Sold Report"
      tags={[itemName, companyName]}
      countText={formatCount(report.invoiceCount, "invoice")}
      color="purple"
      columns={ITEM_COMPANY_COLUMNS}
      isCompact
      report={report}
      figures={[
        { label: "Total Quantity", value: `${report.totalQuantity} units` },
        { label: "Total Invoices", value: report.invoiceCount },
      ]}
    />
  )
}

export function CompanyReport({ report, companyName }) {
  if (report.sales.length === 0) {
    const text = `No matching item sales from ${companyName} were found for the selected filters.`
    return <EmptyReport icon="package" title="No company bills found" text={text} />
  }

  const clientGroups = groupSalesByClient(report.sales)
  return (
    <div className="space-y-5">
      {clientGroups.map((group, index) => (
        <ClientSales key={index} group={group} companyName={companyName} />
      ))}
      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-4 flex flex-wrap justify-between items-center gap-3">
        <div className="flex flex-wrap items-center gap-5 text-xs font-bold text-gray-500 uppercase tracking-wider">
          <span>Clients: {clientGroups.length}</span>
          <span>Invoices: {report.invoiceCount}</span>
          <span>Quantity: {report.totalQuantity}</span>
        </div>
        <span className="text-lg font-black text-indigo-900">Total: {formatMoney(report.totalAmount)}</span>
      </div>
    </div>
  )
}

function ClientSales({ group, companyName }) {
  return (
    <ReportCard>
      <header className="px-4 py-3 bg-slate-50 border-b border-gray-200 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="font-bold text-gray-800 text-sm">Company Item Sales</h3>
        <ReportTag color="indigo">{companyName}</ReportTag>
        <span className="hidden sm:block h-5 w-px bg-slate-300" aria-hidden="true" />
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
          <span className="font-extrabold text-slate-900">{group.clientName}</span>
          <span>{group.clientPhone}</span>
          <span>{group.clientAddress}</span>
        </div>
        <span className="ml-auto whitespace-nowrap text-xs font-bold text-gray-500">{formatCount(group.invoiceCount, "invoice")}</span>
      </header>
      <ReportTable columns={COMPANY_COLUMNS} rows={group.sales} color="indigo" isCompact />
      <footer className="px-4 py-3 border-t border-gray-200 bg-slate-50 flex flex-wrap justify-end gap-x-6 gap-y-2 text-xs font-bold text-gray-600">
        <span>Quantity: <strong className="text-indigo-800">{group.totalQuantity}</strong></span>
        <span>Items: <strong className="text-gray-900">{group.sales.length}</strong></span>
        <span>Total: <strong className="text-indigo-900">{formatMoney(group.totalAmount)}</strong></span>
      </footer>
    </ReportCard>
  )
}
