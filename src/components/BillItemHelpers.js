import { useEffect, useState } from "react"
import { formatAmount } from "../services/money"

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

const formatDiscount = ({ discount, extraDiscount }) =>
  extraDiscount ? `${discount || 0}% + ${extraDiscount}%` : `${discount}%`

function NumberBadges({ item }) {
  return (
    <>
      {item.batchNumber && <span className="badge whitespace-nowrap">Batch: {item.batchNumber}</span>}
      {item.codeNumber && <span className="badge whitespace-nowrap">Code: {item.codeNumber}</span>}
    </>
  )
}

const getCompanyAndSize = (item) => [item.companyName, item.containerSize].filter(Boolean).join(", ")

/** Company, pack size, batch and code of a product or bill item; shows only what is filled in */
export function ProductDetails({ item }) {
  const companyAndSize = getCompanyAndSize(item)
  const hasNumbers = item.batchNumber || item.codeNumber
  if (!companyAndSize && !hasNumbers) return null

  // Two groups, so the numbers move to a new line together when space runs out
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-normal text-ink-soft">
      {companyAndSize && <span>{companyAndSize}</span>}
      {hasNumbers && (
        <div className="flex flex-wrap items-center gap-1">
          <NumberBadges item={item} />
        </div>
      )}
    </div>
  )
}

function Figure({ label, title, children }) {
  return (
    <div title={title}>
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="font-semibold tabular-nums">{children}</dd>
    </div>
  )
}

/** One added item in the side list of the bill screens */
export function BillItemCard({ item, number, isBeingEdited, onEdit, onRemove }) {
  const unitPrice = item.rate * (1 - (item.discount || 0) / 100) * (1 - (item.extraDiscount || 0) / 100)
  const hasDiscount = item.discount > 0 || item.extraDiscount > 0

  return (
    <div className={`rounded-2xl p-3.5 text-sm transition-colors ${isBeingEdited ? "bg-surface ring-2 ring-inset ring-accent" : "bg-surface/70"}`}>
      <div className="min-w-0 break-words font-semibold">
        <span className="font-normal text-ink-soft">#{number}</span> {item.productName}
      </div>
      <ProductDetails item={item} />

      <dl className="mt-2.5 flex flex-wrap justify-between gap-x-3 gap-y-1">
        <Figure label="Qty">{item.quantity}</Figure>
        <Figure label="Total" title="Total in PKR">{formatAmount(item.total)}</Figure>
        <Figure label="UP" title="Unit price in PKR after discount">{formatAmount(unitPrice)}</Figure>
        <Figure label="Discount">{hasDiscount ? formatDiscount(item) : "-"}</Figure>
      </dl>

      {item.bonusItems?.length > 0 && (
        <div className="mt-2.5 space-y-1">
          {item.bonusItems.map((bonusItem, index) => (
            <div key={bonusItem._id || index} className="rounded-xl bg-accent/10 px-3 py-2 text-accent-text">
              <div className="flex items-start justify-between gap-2 font-semibold">
                <span>{bonusItem.productName}</span>
                <span className="whitespace-nowrap">{bonusItem.quantity} free</span>
              </div>
              <ProductDetails item={bonusItem} />
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={onEdit} className={isBeingEdited ? "chip-dark" : "chip"}>
          {isBeingEdited ? "Editing" : "Edit"}
        </button>
        <button type="button" onClick={onRemove} className="chip-red">Remove</button>
      </div>
    </div>
  )
}

/** Actual price from the inventory next to the last price given to the client */
export function ProductPrices({ actualPrice, lastPurchase, availableQuantity }) {
  return (
    <div className="mt-2 space-y-0.5 text-sm tabular-nums">
      <div>
        Actual price: {actualPrice === undefined ? "N/A" : `PKR ${Number(actualPrice).toFixed(2)}`}
        {availableQuantity !== undefined && ` (Available: ${availableQuantity})`}
      </div>
      {lastPurchase ? (
        <div className="font-semibold text-accent-text">
          Last price: PKR {lastPurchase.rate.toFixed(2)}
          {(lastPurchase.discount > 0 || lastPurchase.extraDiscount > 0) && ` (Disc: ${formatDiscount(lastPurchase)})`}
        </div>
      ) : (
        <div className="text-ink-soft">Last price: none for this client</div>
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
      className="text-link mt-1.5 text-xs"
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

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="chip-red"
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
        className="chip-danger"
      >
        Remove all {itemCount}
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="chip"
      >
        Cancel
      </button>
    </div>
  )
}
