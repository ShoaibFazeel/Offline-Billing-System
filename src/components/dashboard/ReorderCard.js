import { Link } from "react-router-dom"
import { useSession } from "../../hooks/useSession"
import Icon from "../Icon"
import { CardHeader, EmptyState, TableHead } from "../PageParts"

const COLUMNS = ["Product", "Stock"]

/** products is the list of useLazyData. threshold is the stock below which a product is listed. */
export default function ReorderCard({ products, pageSize, threshold, onThresholdChange }) {
  const changeThreshold = (event) => {
    const value = Number.parseInt(event.target.value)
    if (value >= 0) onThresholdChange(value)
  }

  return (
    <section className="glass-card min-w-0">
      <CardHeader title="Low stock">
        <label htmlFor="threshold" className="flex items-center gap-2 text-sm text-ink-soft">
          Show up to
          <input
            id="threshold"
            type="number"
            min="0"
            value={threshold}
            onChange={changeThreshold}
            className="field w-20 rounded-full px-3 py-1.5 text-center font-semibold tabular-nums"
          />
          units
        </label>
      </CardHeader>
      <ProductTable products={products} pageSize={pageSize} threshold={threshold} />
    </section>
  )
}

function ProductTable({ products, pageSize, threshold }) {
  const { can } = useSession()
  const canUpdate = can("inventory", "write")
  if (products.error) return <EmptyState text={products.error} />
  if (products.loading && products.data.length === 0) return <EmptyState text="Loading products..." />
  if (products.data.length === 0) return <EmptyState text={`No product has ${threshold} units or less.`} />

  return (
    <>
      <div className="table-scroll">
        <table className="data-table">
          <TableHead columns={canUpdate ? [...COLUMNS, "Action"] : COLUMNS} />
          <tbody>
            {products.data.map((product) => (
              <tr key={product._id}>
                <td className="break-words">
                  <div className="font-semibold">{product.productName}</div>
                  <div className="text-xs text-ink-soft">{[product.companyName, product.containerSize].filter(Boolean).join(", ")}</div>
                </td>
                <td className="w-[34%]">
                  <StockLevel quantity={product.quantity} threshold={threshold} />
                </td>
                {canUpdate && (
                  <td className="text-right">
                    <Link
                      to={`/inventory?edit=${encodeURIComponent(product._id)}&name=${encodeURIComponent(product.productName)}`}
                      className="chip"
                    >
                      Update Stock
                    </Link>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {products.total > pageSize && <Pagination list={products} pageSize={pageSize} />}
    </>
  )
}

/** The bar is full at the threshold, so that the products compare at a glance */
function StockLevel({ quantity, threshold }) {
  const isSoldOut = quantity <= 0
  return (
    <>
      <div className={`flex items-center gap-1.5 font-semibold tabular-nums ${isSoldOut ? "text-danger-text" : ""}`}>
        {isSoldOut && <Icon name="alert" className="w-4 h-4" />}
        {isSoldOut ? "Out of stock" : `${quantity} units`}
      </div>
      <div className={`mt-1.5 h-2 overflow-hidden rounded-full ${isSoldOut ? "bg-red-300" : "bg-ink/15"}`}>
        <div className="h-full rounded-full bg-accent" style={{ width: `${threshold > 0 ? Math.min(Math.max(quantity, 0) / threshold, 1) * 100 : 0}%` }} />
      </div>
    </>
  )
}

function Pagination({ list, pageSize }) {
  const { currentPage, total, hasMore, goToPage } = list
  const first = (currentPage - 1) * pageSize + 1

  return (
    <div className="mt-2 flex items-center justify-between gap-3 border-t border-ink/10 pt-4 text-sm text-ink-soft tabular-nums">
      <span>{first} to {Math.min(currentPage * pageSize, total)} of {total}</span>
      <div className="flex gap-2">
        <button onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 1} className="pill-light px-4 py-1.5">Previous</button>
        <button onClick={() => goToPage(currentPage + 1)} disabled={!hasMore} className="pill-light px-4 py-1.5">Next</button>
      </div>
    </div>
  )
}
