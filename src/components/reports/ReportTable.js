import configService from "../../services/ConfigService"
import { formatMoney } from "../../services/money"
import storageService from "../../services/StorageService"
import Icon from "../Icon"
import { CardHeader, EmptyState, TableHead } from "../PageParts"
import PermittedLink from "../PermittedLink"

const ALIGN_CLASSES = { left: "text-left", center: "text-center", right: "text-right" }

export function ViewBillLink({ billKey }) {
  return (
    <PermittedLink
      permission="bills"
      to={`/bill/${billKey}`}
      onClick={() => storageService.setLocalItem("billSourcePage", "reports")}
      className="chip"
    >
      <Icon name="eye" className="w-3.5 h-3.5" />
      View
    </PermittedLink>
  )
}

// ── Columns: { title, align, className, render(row) } ───────────

export const invoiceColumn = (title) => ({
  title,
  className: "font-semibold tabular-nums",
  render: (row) => `#${row.billId || row._id}`,
})

export const actionsColumn = (render) => ({ title: "Actions", align: "right", render })

const BonusTag = () => <span className="badge-teal ml-1.5">Bonus</span>

export const dateColumn = {
  title: "Date",
  className: "tabular-nums",
  render: (row) => configService.formatDate(row.billDate),
}
export const partyColumn = { title: "Party Name", className: "font-semibold", render: (row) => row.clientName }
export const addressColumn = { title: "Address", className: "text-ink-soft", render: (row) => row.clientAddress }
export const phoneColumn = { title: "Phone Number", className: "tabular-nums", render: (row) => row.clientPhone }
export const itemColumn = {
  title: "Item",
  className: "font-semibold",
  render: (row) => <>{row.productName}{row.isBonus && <BonusTag />}</>,
}
export const quantityColumn = {
  title: "Quantity",
  align: "center",
  className: "font-semibold tabular-nums",
  render: (row) => row.quantity,
}
export const quantityWithBonusColumn = { ...quantityColumn, render: (row) => <>{row.quantity}{row.isBonus && <BonusTag />}</> }
export const rateColumn = {
  title: "Rate",
  align: "right",
  className: "tabular-nums",
  render: (row) => formatMoney(row.rate),
}
export const discountColumn = {
  title: "Discount",
  align: "right",
  className: "tabular-nums",
  render: (row) => `${row.discount}%${row.extraDiscount ? ` + ${row.extraDiscount}%` : ""}`,
}
export const totalColumn = {
  title: "Total (PKR)",
  align: "right",
  className: "font-semibold tabular-nums",
  render: (row) => formatMoney(row.total),
}

export function ReportTable({ columns, rows }) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <TableHead columns={columns} />
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {columns.map(({ title, align = "left", className = "", render }) => (
                <td key={title} className={`whitespace-nowrap ${ALIGN_CLASSES[align]} ${className}`}>{render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** A table with its title, some tags beside it, a text on the right, and totals below */
export function ReportCard({ title, tags = [], note, figures = [], children }) {
  return (
    <section className="glass-card">
      <CardHeader
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            {title}
            {tags.filter(Boolean).map((tag) => (
              <span key={tag} className="badge tracking-normal">{tag}</span>
            ))}
          </span>
        }
      >
        {note && <span className="text-sm font-semibold tabular-nums">{note}</span>}
      </CardHeader>
      {children}
      {figures.length > 0 && (
        <div className="mt-2 border-t border-ink/10 pt-4">
          <ReportFigures figures={figures} />
        </div>
      )}
    </section>
  )
}

/** figures is a list of { label, value }. The last one is the total, on the right side. */
export function ReportFigures({ figures }) {
  return (
    <dl className="flex flex-wrap items-baseline gap-x-8 gap-y-2">
      {figures.map(({ label, value }) => (
        <div key={label} className="flex items-baseline gap-2 last:ml-auto last:text-xl last:tracking-tight">
          <dt className="text-sm tracking-normal text-ink-soft">{label}</dt>
          <dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function EmptyReport({ title, text }) {
  return (
    <section className="glass-card">
      <EmptyState title={title} text={text} />
    </section>
  )
}

export const formatCount = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`
