import configService from "../../services/ConfigService"
import { formatMoney } from "../../services/money"
import storageService from "../../services/StorageService"
import Icon from "../Icon"
import { TableHead } from "../PageParts"
import PermittedLink from "../PermittedLink"
import { REPORT_COLORS } from "./reportTypes"

const ALIGN_CLASSES = { left: "text-left", center: "text-center", right: "text-right" }

export function ViewBillLink({ billKey, color }) {
  return (
    <PermittedLink
      permission="bills"
      to={`/bill/${billKey}`}
      onClick={() => storageService.setLocalItem("billSourcePage", "reports")}
      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${REPORT_COLORS[color].link}`}
    >
      <Icon name="eye" className="w-3.5 h-3.5" />
      View
    </PermittedLink>
  )
}

// ── Columns: { title, align, className, render(row) } ───────────

export const invoiceColumn = (title, color) => ({
  title,
  className: `text-sm font-bold ${REPORT_COLORS[color].text}`,
  render: (row) => (
    <span className={`px-2.5 py-1 border rounded-lg ${REPORT_COLORS[color].invoice}`}>#{row.billId || row._id}</span>
  ),
})

export const actionsColumn = (render) => ({ title: "Actions", align: "right", className: "text-sm font-medium", render })

const BonusTag = () => <span className="ml-1 px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded">Bonus</span>

export const dateColumn = {
  title: "Date",
  className: "text-sm text-gray-600 font-medium",
  render: (row) => configService.formatDate(row.billDate),
}
export const partyColumn = { title: "Party Name", className: "text-sm font-bold text-gray-900", render: (row) => row.clientName }
export const addressColumn = { title: "Address", className: "text-sm text-gray-500", render: (row) => row.clientAddress }
export const phoneColumn = { title: "Phone Number", className: "text-xs text-gray-600 font-mono", render: (row) => row.clientPhone }
export const itemColumn = {
  title: "Item",
  className: "text-sm font-bold text-gray-900",
  render: (row) => <>{row.productName}{row.isBonus && <BonusTag />}</>,
}
export const quantityColumn = {
  title: "Quantity",
  align: "center",
  className: "text-sm font-black text-gray-900",
  render: (row) => row.quantity,
}
export const quantityWithBonusColumn = { ...quantityColumn, render: (row) => <>{row.quantity}{row.isBonus && <BonusTag />}</> }
export const rateColumn = {
  title: "Rate",
  align: "right",
  className: "text-sm text-gray-700 font-semibold",
  render: (row) => formatMoney(row.rate),
}
export const discountColumn = {
  title: "Discount",
  align: "right",
  className: "text-xs text-gray-700 font-medium",
  render: (row) => `${row.discount}%${row.extraDiscount ? ` + ${row.extraDiscount}%` : ""}`,
}
export const totalColumn = {
  title: "Total (PKR)",
  align: "right",
  className: "text-sm font-extrabold text-gray-900",
  render: (row) => formatMoney(row.total),
}

/** isCompact leaves room for more columns */
export function ReportTable({ columns, rows, color, isCompact }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        <TableHead columns={columns} cellClass={isCompact ? "px-4 py-3.5" : "px-6 py-3.5"} />
        <tbody className="bg-white divide-y divide-gray-200">
          {rows.map((row, index) => (
            <tr key={index} className={`${REPORT_COLORS[color].row} transition-colors`}>
              {columns.map(({ title, align = "left", className, render }) => (
                <td
                  key={title}
                  className={`${isCompact ? "px-4 py-3.5" : "px-6 py-4"} whitespace-nowrap ${ALIGN_CLASSES[align]} ${className}`}
                >
                  {render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ReportCard({ children }) {
  return <section className="bg-white rounded-2xl shadow-md border border-slate-200/80 overflow-hidden">{children}</section>
}

export function ReportTag({ color, children }) {
  return <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${REPORT_COLORS[color].tag}`}>{children}</span>
}

export function EmptyReport({ icon, title, text }) {
  return (
    <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-12 text-center">
      <div className="w-12 h-12 bg-slate-100 text-gray-400 rounded-full flex items-center justify-center mx-auto mb-3">
        <Icon name={icon} className="w-6 h-6" />
      </div>
      <h3 className="text-sm font-bold text-gray-900 mb-1">{title}</h3>
      <p className="text-sm text-gray-500 max-w-md mx-auto">{text}</p>
    </div>
  )
}

export const formatCount = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`
