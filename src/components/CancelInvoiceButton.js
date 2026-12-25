import { useState } from "react"
import toast from "react-hot-toast"
import { useRunOnce } from "../hooks/useRunOnce"
import { useSession } from "../hooks/useSession"
import dataService from "../services/DataService"

// In a table row, or beside the title of a bill
const LOOKS = {
  row: { cancel: "chip-red", confirm: "chip-danger", keep: "chip" },
  header: { cancel: "pill-light text-danger-text", confirm: "pill-danger", keep: "pill-light" },
}

/** Cancels a bill after a second click. Shows nothing when this user or this bill cannot do that. */
export default function CancelInvoiceButton({ bill, look, onCancelled }) {
  const { can } = useSession()
  const [isConfirming, setIsConfirming] = useState(false)
  const [isBusy, runOnce] = useRunOnce()
  const classes = LOOKS[look]

  if (bill.isCancelled || !can("cancelInvoices", "write")) return null

  const cancelInvoice = () =>
    runOnce(async () => {
      try {
        await window.api.cancelBill(bill._id)
        toast.success("Invoice cancelled")
        dataService.markBillsChanged()
        await onCancelled()
      } catch (error) {
        console.error("Error cancelling invoice:", error)
        toast.error("Failed to cancel invoice")
      } finally {
        setIsConfirming(false)
      }
    })

  if (!isConfirming) {
    return (
      <button
        onClick={() => setIsConfirming(true)}
        title="Returns the stock and leaves the bill out of sales. The invoice number stays used."
        className={classes.cancel}
      >
        Cancel Invoice
      </button>
    )
  }
  return (
    <div className="flex items-center gap-2">
      <button onClick={cancelInvoice} disabled={isBusy} className={classes.confirm}>
        {isBusy ? "Cancelling..." : "Yes, cancel invoice"}
      </button>
      <button onClick={() => setIsConfirming(false)} disabled={isBusy} className={classes.keep}>
        Keep
      </button>
    </div>
  )
}
