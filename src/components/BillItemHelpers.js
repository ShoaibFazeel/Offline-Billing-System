import { useEffect, useState } from "react"

/** What this client was given last time for this product, or null. */
export function useLastPurchase(clientId, productId, excludeBillId) {
  const [lastPurchase, setLastPurchase] = useState(null)

  useEffect(() => {
    let cancelled = false
    setLastPurchase(null)
    if (!clientId || !productId) return

    window.api
      .getClientProduct(clientId, productId, excludeBillId)
      .then((result) => {
        if (!cancelled) setLastPurchase(result)
      })
      .catch((error) => console.error("Error fetching last purchase:", error))

    return () => {
      cancelled = true
    }
  }, [clientId, productId, excludeBillId])

  return lastPurchase
}

const formatAmount = (amount) =>
  amount.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const formatDiscount = ({ discount, extraDiscount }) =>
  extraDiscount ? `${discount || 0}% + ${extraDiscount}%` : `${discount}%`

function NumberBadges({ item }) {
  const badgeClass = "px-1.5 py-0.5 text-[10px] font-bold rounded bg-sky-100 text-sky-800 border border-sky-200 whitespace-nowrap"

  return (
    <>
      {item.batchNumber && <span className={badgeClass}>Batch: {item.batchNumber}</span>}
      {item.codeNumber && <span className={badgeClass}>Code: {item.codeNumber}</span>}
    </>
  )
}

function CompanyAndSize({ item }) {
  return (
    <>
      {item.companyName && <span>🏢 {item.companyName}</span>}
      {item.companyName && item.containerSize && <span>•</span>}
      {item.containerSize && <span>📦 {item.containerSize}</span>}
    </>
  )
}

/** Company, pack size, batch and code of a product or bill item; shows only what is filled in */
export function ProductDetails({ item, className = "" }) {
  const hasCompanyOrSize = item.companyName || item.containerSize
  const hasNumbers = item.batchNumber || item.codeNumber
  if (!hasCompanyOrSize && !hasNumbers) return null

  // Two groups, so the numbers move to a new line together when space runs out
  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${className}`}>
      {hasCompanyOrSize && (
        <div className="flex flex-wrap items-center gap-x-1.5">
          <CompanyAndSize item={item} />
        </div>
      )}
      {hasNumbers && (
        <div className="flex flex-wrap items-center gap-1">
          <NumberBadges item={item} />
        </div>
      )}
    </div>
  )
}

function Figure({ label, title, className = "text-gray-900", children }) {
  return (
    <div title={title}>
      <div className="text-[9px] font-bold uppercase tracking-wider text-gray-400">{label}</div>
      <div className={`text-xs font-bold ${className}`}>{children}</div>
    </div>
  )
}

/** One added item in the side list of the bill screens */
export function BillItemCard({ item, number, isBeingEdited, onEdit, onRemove }) {
  const unitPrice = item.rate * (1 - (item.discount || 0) / 100) * (1 - (item.extraDiscount || 0) / 100)
  const hasDiscount = item.discount > 0 || item.extraDiscount > 0

  return (
    <div
      className={`p-3 rounded-xl transition-all border ${
        isBeingEdited
          ? "bg-blue-50 border-blue-500 shadow-md ring-2 ring-blue-400/30"
          : "bg-white border-gray-200/80 hover:border-blue-200 hover:shadow-sm"
      }`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-bold text-sm text-gray-900 break-words min-w-0">
          <span className="text-[10px] text-gray-400">#{number}</span> {item.productName}
        </span>
        <NumberBadges item={item} />
      </div>

      {(item.companyName || item.containerSize) && (
        <div className="text-[11px] text-gray-500 font-medium mt-1 flex flex-wrap items-center gap-x-1.5">
          <CompanyAndSize item={item} />
        </div>
      )}

      <div className="mt-2 p-2 bg-slate-50 border border-gray-100 rounded-lg flex flex-wrap justify-between gap-x-3 gap-y-1">
        <Figure label="Qty">{item.quantity}</Figure>
        <Figure label="Total" title="Total in PKR" className="text-blue-700">{formatAmount(item.total)}</Figure>
        <Figure label="UP" title="Unit price in PKR after discount" className="text-indigo-700">{formatAmount(unitPrice)}</Figure>
        <Figure label="Discount" className={hasDiscount ? "text-emerald-700" : "text-gray-400"}>
          {hasDiscount ? formatDiscount(item) : "-"}
        </Figure>
      </div>

      {item.bonusItems?.length > 0 && (
        <div className="mt-2 space-y-1">
          {item.bonusItems.map((bonusItem, index) => (
            <div key={bonusItem._id || index} className="text-[11px] text-emerald-900 bg-emerald-50 p-2 rounded-lg">
              <div className="font-semibold flex items-start justify-between gap-2">
                <span>🎁 {bonusItem.productName}</span>
                <span className="whitespace-nowrap">Qty: {bonusItem.quantity} (FREE)</span>
              </div>
              <ProductDetails item={bonusItem} className="mt-0.5" />
            </div>
          ))}
        </div>
      )}

      <div className="mt-2 pt-2 border-t border-gray-100 flex justify-end gap-1.5">
        <button
          type="button"
          onClick={onEdit}
          className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors ${
            isBeingEdited ? "bg-blue-600 text-white" : "bg-blue-50 text-blue-700 hover:bg-blue-100"
          }`}
        >
          {isBeingEdited ? "Editing" : "Edit"}
        </button>
        <button
          type="button"
          onClick={onRemove}
          className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
        >
          Remove
        </button>
      </div>
    </div>
  )
}

/** Actual price from the inventory next to the last price given to the client */
export function ProductPrices({ actualPrice, lastPurchase, availableQuantity }) {
  return (
    <div className="text-xs font-bold mt-1 space-y-0.5">
      <div className="text-blue-700">
        Actual price: {actualPrice === undefined ? "N/A" : `PKR ${Number(actualPrice).toFixed(2)}`}
        {availableQuantity !== undefined && ` (Available: ${availableQuantity})`}
      </div>
      {lastPurchase ? (
        <div className="text-emerald-700">
          Last price: PKR {lastPurchase.rate.toFixed(2)}
          {(lastPurchase.discount > 0 || lastPurchase.extraDiscount > 0) && ` (Disc: ${formatDiscount(lastPurchase)})`}
        </div>
      ) : (
        <div className="text-gray-500 font-medium">Last price: none for this client</div>
      )}
    </div>
  )
}

/** Fills in the quantity given last time when clicked */
export function LastQuantityButton({ lastPurchase, onSelect }) {
  if (!lastPurchase?.quantity) return null

  return (
    <button
      type="button"
      tabIndex={-1} // keeps Tab going straight from quantity to rate
      onClick={() => onSelect(lastPurchase.quantity)}
      className="mt-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg px-2 py-0.5 transition-colors"
      title="Use the quantity from last time"
    >
      Last qty: {lastPurchase.quantity}
    </button>
  )
}

/** Removes every item from a bill, after a confirmation click */
export function ClearListButton({ itemCount, onClear }) {
  const [confirming, setConfirming] = useState(false)

  if (itemCount === 0) return null

  const buttonClass = "px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors whitespace-nowrap"

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className={`${buttonClass} bg-red-50 text-red-700 hover:bg-red-100 border border-red-200`}
      >
        Clear List
      </button>
    )
  }

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => {
          setConfirming(false)
          onClear()
        }}
        className={`${buttonClass} bg-red-600 text-white hover:bg-red-700`}
      >
        Remove all {itemCount}
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className={`${buttonClass} bg-gray-100 text-gray-700 hover:bg-gray-200`}
      >
        Cancel
      </button>
    </div>
  )
}
