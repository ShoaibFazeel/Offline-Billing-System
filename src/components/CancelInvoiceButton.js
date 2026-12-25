import { useState } from "react"
import toast from "react-hot-toast"
import { useRunOnce } from "../hooks/useRunOnce"
import { useSession } from "../hooks/useSession"
import dataService from "../services/DataService"

// In a table row, or in the blue bar at the top of a bill
const LOOKS = {
  row: {
    cancel: "px-3 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl text-xs font-bold transition-colors",
    confirm: "bg-red-600 hover:bg-red-700 text-white px-2.5 py-1 rounded-xl text-xs font-bold shadow-sm transition-all",
    keep: "bg-gray-100 hover:bg-gray-200 text-gray-700 px-2 py-1 rounded-xl text-xs font-bold transition-all",
  },
  header: {
    cancel: "bg-red-600/80 hover:bg-red-600 text-white font-bold px-3 py-2 rounded-xl text-xs transition-all",
    confirm: "bg-red-600 hover:bg-red-700 text-white font-bold px-3 py-2 rounded-xl text-xs shadow-md",
    keep: "bg-gray-200 text-gray-800 font-bold px-2.5 py-2 rounded-xl text-xs",
  },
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
    <div className="flex items-center gap-1">
      <button onClick={cancelInvoice} disabled={isBusy} className={classes.confirm}>
        {isBusy ? "Cancelling..." : "Yes, cancel invoice"}
      </button>
      <button onClick={() => setIsConfirming(false)} disabled={isBusy} className={classes.keep}>
        Keep
      </button>
    </div>
  )
}
