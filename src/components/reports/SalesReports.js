// The reports with one row for each sold item
import { formatMoney } from "../../services/money"
import { groupSalesByClient } from "../../services/reportData"
import {
  actionsColumn, addressColumn, dateColumn, discountColumn, EmptyReport, formatCount, invoiceColumn, itemColumn, partyColumn, phoneColumn,
  quantityColumn, quantityWithBonusColumn, rateColumn, ReportCard, ReportFigures, ReportTable, totalColumn, ViewBillLink,
} from "./ReportTable"

const viewColumn = actionsColumn((sale) => <ViewBillLink billKey={sale.billKey} />)

const ITEM_COLUMNS = [
  invoiceColumn("Invoice No."),
  dateColumn,
  partyColumn,
  addressColumn,
  { ...quantityColumn, align: "left" },
  { ...totalColumn, title: "Amount", align: "left" },
  viewColumn,
]
const ITEM_COMPANY_COLUMNS = [
  invoiceColumn("Bill Number"),
  dateColumn,
  partyColumn,
  addressColumn,
  phoneColumn,
  quantityWithBonusColumn,
  rateColumn,
  discountColumn,
  totalColumn,
  viewColumn,
]
const COMPANY_COLUMNS = [
  invoiceColumn("Bill Number"),
  dateColumn,
  itemColumn,
  quantityColumn,
  rateColumn,
  discountColumn,
  totalColumn,
  viewColumn,
]

/** Sales in one table. figures is a list of { label, value } below it. */
function SalesCard({ title, tags, countText, columns, report, figures }) {
  return (
    <ReportCard title={title} tags={tags} note={countText} figures={[...figures, { label: "Total Amount", value: formatMoney(report.totalAmount) }]}>
      <ReportTable columns={columns} rows={report.sales} />
    </ReportCard>
  )
}

export function ItemReport({ report, product }) {
  if (report.sales.length === 0) {
    const text = product
      ? "No sales found for this product in the selected date range."
      : "Please select a product and date range to view the report."
    return <EmptyReport title="No sales found" text={text} />
  }
  return (
    <SalesCard
      title="Item Sales"
      tags={[product?.productName]}
      countText={formatCount(report.sales.length, "record")}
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
    return <EmptyReport title="Please select an item" text={text} />
  }
  if (report.sales.length === 0) {
    const text = `No sales records found for "${itemName}" ${companyName ? `by ${companyName} ` : ""}within the selected date range.`
    return <EmptyReport title="No sales found" text={text} />
  }
  return (
    <SalesCard
      title="Item Sold Report"
      tags={[itemName, companyName]}
      countText={formatCount(report.invoiceCount, "invoice")}
      columns={ITEM_COMPANY_COLUMNS}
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
    return <EmptyReport title="No company bills found" text={text} />
  }

  const clientGroups = groupSalesByClient(report.sales)
  return (
    <div className="space-y-4">
      {clientGroups.map((group, index) => (
        <ClientSales key={index} group={group} companyName={companyName} />
      ))}
      <section className="glass-card">
        <ReportFigures
          figures={[
            { label: "Clients", value: clientGroups.length },
            { label: "Invoices", value: report.invoiceCount },
            { label: "Quantity", value: report.totalQuantity },
            { label: "Total", value: formatMoney(report.totalAmount) },
          ]}
        />
      </section>
    </div>
  )
}

function ClientSales({ group, companyName }) {
  return (
    <ReportCard
      title={group.clientName}
      tags={[companyName]}
      note={formatCount(group.invoiceCount, "invoice")}
      figures={[
        { label: "Quantity", value: group.totalQuantity },
        { label: "Items", value: group.sales.length },
        { label: "Total", value: formatMoney(group.totalAmount) },
      ]}
    >
      <p className="-mt-3 mb-4 text-sm text-ink-soft">{[group.clientPhone, group.clientAddress].filter(Boolean).join(", ")}</p>
      <ReportTable columns={COMPANY_COLUMNS} rows={group.sales} />
    </ReportCard>
  )
}
