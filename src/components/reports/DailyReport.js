import { useSession } from "../../hooks/useSession"
import { formatMoney } from "../../services/money"
import GeneratePdfButton from "../GeneratePdfButton"
import HiddenAmount from "../HiddenAmount"
import {
  actionsColumn, addressColumn, dateColumn, EmptyReport, formatCount, invoiceColumn, partyColumn, ReportCard, ReportFigures, ReportTable, ViewBillLink,
} from "./ReportTable"

export default function DailyReport({ report, products }) {
  const { can } = useSession()
  if (report.groups.length === 0) {
    return <EmptyReport title="No reports found" text="No bills match your current filter criteria." />
  }

  const columns = [
    invoiceColumn("Invoice No."),
    dateColumn,
    partyColumn,
    addressColumn,
    { title: "Amount", className: "font-semibold tabular-nums", render: (bill) => formatMoney(bill.totalAmount) },
    actionsColumn((bill) => (
      <div className="flex items-center justify-end gap-2">
        <ViewBillLink billKey={bill._id} />
        <GeneratePdfButton bill={bill} products={products} />
      </div>
    )),
  ]

  return (
    <div className="space-y-4">
      {report.groups.map((group) => (
        <ReportCard key={group.groupName} title={group.groupName} tags={[formatCount(group.bills.length, "invoice")]} note={formatMoney(group.totalAmount)}>
          <ReportTable columns={columns} rows={group.bills} />
        </ReportCard>
      ))}

      <section className="glass-card">
        <ReportFigures
          figures={[
            { label: "Total Invoices", value: report.billCount },
            { label: "Total Amount", value: formatMoney(report.totalAmount) },
          ]}
        />
      </section>

      {can("profit") && (
        <section className="glass-card flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Profit</h2>
            <p className="mt-0.5 text-sm text-ink-soft">{describeProfit(report.itemsWithoutCost)}</p>
          </div>
          <HiddenAmount amount={report.profit} label="profit" className="text-xl font-semibold tabular-nums" />
        </section>
      )}
    </div>
  )
}

function describeProfit(itemsWithoutCost) {
  if (itemsWithoutCost === 0) return "Sales minus the purchase price of everything sold, including bonus items."
  const [has, is] = itemsWithoutCost === 1 ? ["has", "is"] : ["have", "are"]
  return `${formatCount(itemsWithoutCost, "sold item")} ${has} no purchase price and ${is} left out of the profit. Add purchase prices in Inventory.`
}
