import { Link } from "react-router-dom"
import { useSession } from "../../hooks/useSession"
import { getInvoiceNumber } from "../../services/billItems"
import configService from "../../services/ConfigService"
import { formatMoney } from "../../services/money"
import storageService from "../../services/StorageService"
import { CardHeader, EmptyState, TableHead } from "../PageParts"
import PermittedLink from "../PermittedLink"

const COLUMNS = ["Client", { title: "Amount", align: "right" }]

export default function RecentInvoicesCard({ bills }) {
  const { can } = useSession()
  const canOpen = can("bills", "read")

  return (
    <section className="glass-card min-w-0">
      <CardHeader title="Recent invoices">
        <PermittedLink permission="bills" to="/bills" className="text-link">
          View all
        </PermittedLink>
      </CardHeader>
      {bills.length === 0 ? (
        <EmptyState text="No bills yet. The first one you save appears here." />
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <TableHead columns={canOpen ? [...COLUMNS, "Action"] : COLUMNS} />
            <tbody>
              {bills.map((bill) => (
                <tr key={bill._id}>
                  <td className="break-words">
                    <div className="font-semibold">{bill.clientName}</div>
                    <div className="text-xs text-ink-soft tabular-nums">#{getInvoiceNumber(bill)}, {configService.formatDate(bill.billDate)}</div>
                  </td>
                  <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatMoney(bill.totalAmount)}</td>
                  {canOpen && (
                    <td className="text-right">
                      <Link
                        to={`/bill/${bill._id}`}
                        aria-label={`View invoice ${getInvoiceNumber(bill)}`}
                        className="chip"
                        onClick={() => storageService.setLocalItem("billSourcePage", "dashboard")}
                      >
                        View
                      </Link>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
