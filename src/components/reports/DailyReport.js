import { useSession } from "../../hooks/useSession"
import { formatMoney } from "../../services/money"
import GeneratePdfButton from "../GeneratePdfButton"
import HiddenAmount from "../HiddenAmount"
import {
  actionsColumn, addressColumn, dateColumn, EmptyReport, formatCount, invoiceColumn, partyColumn, ReportCard, ReportTable, ReportTag, ViewBillLink,
} from "./ReportTable"

const captionClass = "text-xs font-bold text-gray-500 uppercase tracking-wider"

export default function DailyReport({ report, products }) {
  const { can } = useSession()
  if (report.groups.length === 0) {
    return <EmptyReport icon="document" title="No reports found" text="No bills match your current filter criteria." />
  }

  const columns = [
    invoiceColumn("Invoice No.", "blue"),
    dateColumn,
    partyColumn,
    addressColumn,
    { title: "Amount", className: "text-sm font-extrabold text-gray-900", render: (bill) => formatMoney(bill.totalAmount) },
    actionsColumn((bill) => (
      <div className="flex justify-end items-center gap-2">
        <ViewBillLink billKey={bill._id} color="blue" />
        <GeneratePdfButton bill={bill} products={products} />
      </div>
    )),
  ]

  return (
    <div className="space-y-6">
      {report.groups.map((group) => (
        <ReportCard key={group.groupName}>
          <div className="p-4 bg-slate-50 border-b border-gray-200 flex flex-col sm:flex-row justify-between sm:items-center gap-2">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-gray-800 text-sm">{group.groupName}</h3>
              <ReportTag color="blue">{formatCount(group.bills.length, "invoice")}</ReportTag>
            </div>
            <div className="text-sm font-extrabold text-blue-700">{formatMoney(group.totalAmount)}</div>
          </div>
          <ReportTable columns={columns} rows={group.bills} color="blue" />
        </ReportCard>
      ))}

      <SummaryCard label="Total Amount" amount={<div className="text-xl font-black text-gray-900">{formatMoney(report.totalAmount)}</div>}>
        <div className="flex flex-wrap items-center gap-6">
          <span className={captionClass}>Grand Total</span>
          <span className={captionClass}>Total Invoices: {report.billCount}</span>
        </div>
      </SummaryCard>

      {can("profit") && (
        <SummaryCard
          label="Profit"
          amount={<HiddenAmount amount={report.profit} label="profit" className="text-xl font-black text-emerald-700" />}
        >
          <div className="text-xs text-gray-500">{describeProfit(report.itemsWithoutCost)}</div>
        </SummaryCard>
      )}
    </div>
  )
}

function describeProfit(itemsWithoutCost) {
  if (itemsWithoutCost === 0) return "Sales minus the purchase price of everything sold, including bonus items."
  const [has, is] = itemsWithoutCost === 1 ? ["has", "is"] : ["have", "are"]
  return `${formatCount(itemsWithoutCost, "sold item")} ${has} no purchase price and ${is} left out of the profit. Add purchase prices in Inventory.`
}

function SummaryCard({ label, amount, children }) {
  return (
    <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-4 flex flex-col sm:flex-row justify-between items-center gap-3">
      {children}
      <div className="flex items-center gap-3">
        <span className={captionClass}>{label}</span>
        {amount}
      </div>
    </div>
  )
}
