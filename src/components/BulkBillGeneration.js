import { useEffect, useRef, useState } from "react"
import toast from "react-hot-toast"
import { Link } from "react-router-dom"
import { useBillFormData } from "../hooks/useBillFormData"
import { useBillItemEditor } from "../hooks/useBillItemEditor"
import { useRunOnce } from "../hooks/useRunOnce"
import { useUnsavedChanges } from "../hooks/useUnsavedChanges"
import { getSaveErrorMessage } from "../services/apiError"
import { calculateBillTotal, findBillProblem, findStockShortages, flattenBillItems, getInvoiceNumber, roundMoney } from "../services/billItems"
import configService from "../services/ConfigService"
import dataService from "../services/DataService"
import { formatMoney } from "../services/money"
import { ClearListButton } from "./BillItemHelpers"
import BillItemModal from "./BillItemModal"
import BillItemsTable from "./BillItemsTable"
import { FilerBadge, PersonField } from "./BillParts"
import ConfirmDialog from "./ConfirmDialog"
import Icon from "./Icon"
import { TableHead } from "./PageParts"
import { ClientPicker } from "./SearchPicker"

const inputClass =
  "w-full px-3.5 py-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm font-semibold transition-all"
const shortcutClass = "ml-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px]"

/** The open bill while there is none: index is its place in the queue, or null for a new bill */
const NO_DRAFT = { isOpen: false, index: null, client: null, items: [] }

export default function BulkBillGeneration() {
  const { clients, products, fieldOfficers, salesmen } = useBillFormData()

  // For all bills of the batch
  const [billDate, setBillDate] = useState(configService.getTodayIsoDate())
  const [fieldOfficer, setFieldOfficer] = useState(null)
  const [salesman, setSalesman] = useState(null)

  const [queue, setQueue] = useState([]) // { client, items grouped with their bonus items }
  const [draft, setDraft] = useState(NO_DRAFT)
  const [savedBills, setSavedBills] = useState(null)
  const [confirmation, setConfirmation] = useState(null)
  const [isSaving, runOnce] = useRunOnce()
  const batchTotal = roundMoney(queue.reduce((sum, bill) => sum + calculateBillTotal(bill.items), 0))

  const fieldOfficerSearchRef = useRef(null)
  const salesmanSearchRef = useRef(null)
  const clientSearchRef = useRef(null)
  const addProductButtonRef = useRef(null)

  const changeDraft = (changes) => setDraft((current) => ({ ...current, ...changes }))

  const editor = useBillItemEditor({
    items: draft.items,
    onItemsChange: (items) => changeDraft({ items }),
    products,
    clientId: draft.client?._id,
    returnFocusRef: addProductButtonRef,
  })

  useUnsavedChanges(queue.length > 0 || draft.items.length > 0)

  const showProblem = (message, inputRef) => {
    toast.error(message)
    inputRef?.current?.focus()
  }

  const openNewBill = () => {
    if (!fieldOfficer) return showProblem("Please select a Field Officer first", fieldOfficerSearchRef)
    if (!salesman) return showProblem("Please select a Salesman first", salesmanSearchRef)
    setDraft({ ...NO_DRAFT, isOpen: true })
    setTimeout(() => clientSearchRef.current?.focus(), 150)
  }

  const openQueuedBill = (index) => setDraft({ isOpen: true, index, ...queue[index] })
  const closeDraft = () => setDraft(NO_DRAFT)

  const openProductWindow = () => {
    if (!draft.client) return showProblem("Please select a client first", clientSearchRef)
    editor.open()
  }

  const selectClient = (client) => {
    changeDraft({ client })
    editor.offerClientPrices(client)
  }

  const putDraftInQueue = () => {
    const { index, client, items } = draft
    if (!client) return showProblem("Please select a client for this bill", clientSearchRef)
    if (items.length === 0) return showProblem("Please add at least one product to this bill")

    const bill = { client, items }
    if (index === null) {
      setQueue([...queue, bill])
      toast.success(`Added bill for ${client.clientName} to batch!`)
    } else {
      setQueue(queue.map((queued, i) => (i === index ? bill : queued)))
      toast.success(`Updated bill for ${client.clientName}`)
    }
    closeDraft()
  }

  const removeFromQueue = (index) =>
    setConfirmation({
      title: "Remove bill from batch?",
      message: `Remove the bill for ${queue[index].client.clientName} from this batch queue?`,
      confirmLabel: "Remove bill",
      variant: "danger",
      onConfirm: () => {
        setQueue(queue.filter((_, i) => i !== index))
        toast.success("Bill removed from batch")
      },
    })

  const clearQueue = () =>
    setConfirmation({
      title: "Clear batch queue?",
      message: "Remove all queued bills? This action cannot be undone.",
      confirmLabel: "Clear queue",
      variant: "danger",
      onConfirm: () => setQueue([]),
    })

  // The date, officer and salesman above the queue are for all of its bills, also after a change
  const getBillsToSave = () =>
    queue.map(({ client, items }) => ({
      clientId: client._id,
      clientName: client.clientName,
      clientAddress: client.clientAddress || "",
      fieldOfficerId: fieldOfficer._id,
      salesmanId: salesman._id,
      billDate,
      items: flattenBillItems(items),
      totalAmount: calculateBillTotal(items),
    }))

  const findBatchProblem = (bills) => {
    if (bills.length === 0) return "There are no bills in the batch queue to save"
    const problem = bills.map(findBillProblem).find(Boolean)
    if (problem) return problem

    // Together, because each bill alone could still be in stock
    const [shortage] = findStockShortages(bills.flatMap((bill) => bill.items), products)
    if (!shortage) return null
    return `Batch requires ${shortage.required} of "${shortage.product.productName}", but only ${shortage.product.quantity} are in stock.`
  }

  const saveBatch = (bills) =>
    runOnce(async () => {
      try {
        const saved = await window.api.addBills(bills)
        dataService.markBillsChanged()
        setSavedBills(saved)
        setQueue([])
        toast.success(`Successfully saved ${saved.length} bills!`)
      } catch (error) {
        console.error("Error saving bulk bills:", error)
        toast.error(getSaveErrorMessage(error, "Failed to save bills batch"))
      }
    })

  const askToSaveBatch = () => {
    if (isSaving) return
    const bills = getBillsToSave()
    const problem = findBatchProblem(bills)
    if (problem) return showProblem(problem)
    setConfirmation({
      title: "Save all bills?",
      message: `Save ${bills.length} bills dated ${configService.formatDate(billDate)} with a total of ${formatMoney(batchTotal)}?`,
      confirmLabel: `Save ${bills.length} bills`,
      variant: "primary",
      onConfirm: () => saveBatch(bills),
    })
  }

  // Registered on every render, so the shortcuts always act on what is on screen
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (confirmation || editor.handleShortcut(event)) return
      if (editor.isOpen || (!event.ctrlKey && !event.metaKey)) return

      const shortcut = `${event.shiftKey ? "shift+" : ""}${event.key.toLowerCase()}`
      const actions = draft.isOpen
        ? { "shift+a": openProductWindow, enter: putDraftInQueue }
        : { "shift+b": openNewBill, s: () => queue.length > 0 && askToSaveBatch() }
      if (!actions[shortcut]) return
      event.preventDefault()
      actions[shortcut]()
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  })

  return (
    <div className="max-w-7xl mx-auto pb-16 px-2 sm:px-4">
      <Header />

      <BatchDetails
        billDate={billDate}
        onDateChange={setBillDate}
        fieldOfficerField={{ people: fieldOfficers, selected: fieldOfficer, onSelect: setFieldOfficer, inputRef: fieldOfficerSearchRef }}
        salesmanField={{ people: salesmen, selected: salesman, onSelect: setSalesman, inputRef: salesmanSearchRef }}
      />

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <BatchFigure icon="document" color="bg-blue-50 text-blue-700" label="Queued Bills" value={queue.length} />
        <BatchFigure
          icon="money"
          color="bg-emerald-50 text-emerald-700"
          label="Total Amount"
          value={formatMoney(batchTotal)}
          valueClass="text-emerald-700"
        />
        <BatchFigure
          icon="box"
          color="bg-indigo-50 text-indigo-700"
          label="Total Items"
          value={queue.reduce((count, bill) => count + flattenBillItems(bill.items).length, 0)}
        />
        <button
          onClick={openNewBill}
          title="Add a bill to batch (Ctrl+Shift+B)"
          className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold p-4 rounded-2xl shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 transform hover:-translate-y-0.5 active:translate-y-0"
        >
          <Icon name="plus" strokeWidth="2.5" />
          <span>Add a Bill to Batch <kbd className={shortcutClass}>Ctrl+Shift+B</kbd></span>
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 mb-8">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4 pb-3 border-b border-gray-100">
          <div>
            <h3 className="text-lg font-bold text-gray-900">2. Bills in this Batch Queue</h3>
            <p className="text-xs text-gray-500">Each bill will be saved with sequential invoice numbers.</p>
          </div>
          {queue.length > 0 && (
            <button
              onClick={clearQueue}
              className="text-xs font-bold text-red-600 hover:text-red-700 hover:bg-red-50 px-3 py-1.5 rounded-xl border border-red-200 transition-colors"
            >
              Clear Queue
            </button>
          )}
        </div>

        {queue.length === 0 ? (
          <EmptyQueue onAdd={openNewBill} />
        ) : (
          <>
            <QueueTable queue={queue} onEdit={openQueuedBill} onRemove={removeFromQueue} />
            <div className="mt-8 pt-6 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-sm text-gray-600">
                Ready to save <strong className="text-gray-900">{queue.length} bills</strong> —{" "}
                <strong className="text-emerald-700">{formatMoney(batchTotal)}</strong>
              </div>
              <button
                onClick={askToSaveBatch}
                disabled={isSaving}
                title="Save all queued bills (Ctrl+S)"
                className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-green-700 hover:from-emerald-700 hover:to-green-800 text-white font-extrabold text-base shadow-lg hover:shadow-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2 transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <Icon name="check" strokeWidth="2.5" />
                {isSaving ? "Saving..." : <span>Save All {queue.length} Bills Now <kbd className={shortcutClass}>Ctrl+S</kbd></span>}
              </button>
            </div>
          </>
        )}
      </div>

      {draft.isOpen && (
        <BillWindow
          draft={draft}
          subtitle={`Date: ${billDate} • Officer: ${fieldOfficer?.name} • Salesman: ${salesman?.name}`}
          clients={clients}
          editor={editor}
          clientSearchRef={clientSearchRef}
          addProductButtonRef={addProductButtonRef}
          onSelectClient={selectClient}
          onAddProduct={openProductWindow}
          onClose={closeDraft}
          onDone={putDraftInQueue}
        />
      )}
      {editor.isOpen && <BillItemModal editor={editor} clientName={draft.client?.clientName} />}
      {savedBills && <SavedBatch bills={savedBills} onClose={() => setSavedBills(null)} />}
      {confirmation && <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />}
    </div>
  )
}

function Header() {
  return (
    <div className="mb-6 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 rounded-2xl shadow-xl p-6 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
      <div>
        <div className="flex items-center gap-2.5">
          <span className="p-2 rounded-xl bg-blue-600/30 border border-blue-400/20 text-blue-300">
            <Icon name="stack" className="w-6 h-6" />
          </span>
          <h1 className="text-2xl font-black tracking-tight text-white">Bulk Bill Creation</h1>
        </div>
        <p className="text-xs text-blue-200/80 mt-1 font-medium">
          Create and save multiple customer invoices together under the same date, field officer, and salesman.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Link to="/bill/new" className="px-4 py-2 text-xs font-bold text-blue-200 hover:text-white bg-white/10 hover:bg-white/20 rounded-xl transition-all">
          ← Single Bill Mode
        </Link>
        <Link to="/bills" className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md transition-all">
          Bill History
        </Link>
      </div>
    </div>
  )
}

function BatchDetails({ billDate, onDateChange, fieldOfficerField, salesmanField }) {
  const labelClass = "block text-gray-700 font-semibold text-xs uppercase tracking-wider mb-2"
  return (
    <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 mb-6">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-gray-100">
        <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
        <h2 className="text-sm font-bold uppercase tracking-wider text-gray-800">
          1. Shared Batch Details (Applies to all bills in this session)
        </h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div>
          <label className={labelClass}>📅 Invoice Date *</label>
          <input type="date" value={billDate} onChange={(event) => onDateChange(event.target.value)} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>👔 Field Officer *</label>
          <PersonField
            {...fieldOfficerField}
            placeholder={fieldOfficerField.selected?.name || "Search Field Officer..."}
            inputClassName={inputClass}
            color="indigo"
          />
        </div>
        <div>
          <label className={labelClass}>💼 Salesman *</label>
          <PersonField
            {...salesmanField}
            placeholder={salesmanField.selected?.name || "Search Salesman..."}
            inputClassName={inputClass}
            color="emerald"
          />
        </div>
      </div>
    </div>
  )
}

function BatchFigure({ icon, color, label, value, valueClass = "text-gray-900" }) {
  return (
    <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-3">
      <div className={`p-3 rounded-xl ${color}`}>
        <Icon name={icon} className="w-6 h-6" />
      </div>
      <div>
        <div className="text-xs font-semibold uppercase text-gray-500">{label}</div>
        <div className={`text-xl font-black ${valueClass}`}>{value}</div>
      </div>
    </div>
  )
}

function EmptyQueue({ onAdd }) {
  return (
    <div className="py-16 text-center border-2 border-dashed border-gray-200 rounded-2xl bg-slate-50/50">
      <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mx-auto mb-3">
        <Icon name="plus-small" className="w-6 h-6" />
      </div>
      <h4 className="text-base font-bold text-gray-800">No bills added yet</h4>
      <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-4">
        Select Field Officer &amp; Salesman above, then click "+ Add a Bill to Batch".
      </p>
      <button onClick={onAdd} className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow transition-all">
        Add First Bill
      </button>
    </div>
  )
}

const queueButtonClass = "px-2.5 py-1 text-xs font-bold rounded-lg transition-colors"

function QueueTable({ queue, onEdit, onRemove }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200">
      <table className="min-w-full divide-y divide-gray-200">
        <TableHead columns={["#", "Client", "Address", "Products", "Bill Total", "Actions"]} cellClass="px-4 py-3" />
        <tbody className="bg-white divide-y divide-gray-200 text-sm">
          {queue.map(({ client, items }, index) => {
            const flatItems = flattenBillItems(items)
            return (
              <tr key={index} className="hover:bg-slate-50/80 transition-colors">
                <td className="px-4 py-3 font-bold text-gray-500">#{index + 1}</td>
                <td className="px-4 py-3">
                  <div className="font-bold text-gray-900">{client.clientName}</div>
                  {client.clientNumber && <div className="text-xs text-gray-500">📞 {client.clientNumber}</div>}
                </td>
                <td className="px-4 py-3 text-xs text-gray-600 max-w-[200px] truncate">{client.clientAddress || "—"}</td>
                <td className="px-4 py-3 text-xs">
                  <span className="font-bold text-gray-900">{flatItems.length} items</span>
                  <div className="text-[11px] text-gray-500 truncate max-w-[220px]">
                    {flatItems.map((item) => item.productName).join(", ")}
                  </div>
                </td>
                <td className="px-4 py-3 font-black text-emerald-700 text-base">{formatMoney(calculateBillTotal(items))}</td>
                <td className="px-4 py-3 text-right space-x-2">
                  <button onClick={() => onEdit(index)} className={`${queueButtonClass} bg-blue-50 text-blue-700 hover:bg-blue-100`}>
                    Edit
                  </button>
                  <button onClick={() => onRemove(index)} className={`${queueButtonClass} bg-red-50 text-red-600 hover:bg-red-100`}>
                    Remove
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** One bill of the batch: its client and products */
function BillWindow({ draft, subtitle, clients, editor, clientSearchRef, addProductButtonRef, onSelectClient, onAddProduct, onClose, onDone }) {
  const { client, items, index } = draft

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="p-4 sm:p-5 border-b border-gray-200 bg-gradient-to-r from-slate-900 to-blue-950 text-white flex justify-between items-center">
          <div>
            <h3 className="text-lg font-bold text-white">{index === null ? "Add Bill to Batch" : `Edit Bill #${index + 1}`}</h3>
            <p className="text-xs text-blue-200">{subtitle}</p>
          </div>
          <button onClick={onClose} title="Close" className="text-gray-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors">
            <Icon name="close" strokeWidth="2.5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-5 bg-slate-50/50">
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-gray-800 font-bold text-xs uppercase tracking-wider">Select Client *</label>
              {client && (
                <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200">Selected ✓</span>
              )}
            </div>
            <ClientPicker
              clients={clients}
              onSelect={onSelectClient}
              inputRef={clientSearchRef}
              placeholder="Search client by name or phone..."
              inputClassName={inputClass}
              listClassName="mt-1.5 rounded-xl max-h-56"
            />
            {client && (
              <div className="mt-3 p-3 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-between">
                <div>
                  <div className="font-extrabold text-gray-900 text-sm">{client.clientName}</div>
                  <div className="text-xs text-gray-600 mt-0.5">📞 {client.clientNumber} • 📍 {client.clientAddress}</div>
                </div>
                <FilerBadge client={client} showNtn={false} className="text-xs px-2" />
              </div>
            )}
          </div>

          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
            <div className="flex justify-between items-center mb-3">
              <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">Products in This Bill ({items.length})</h4>
              <div className="flex items-center gap-2">
                <ClearListButton itemCount={items.length} onClear={editor.clearItems} />
                {items.length > 0 && <span className="text-sm font-black text-blue-800">{formatMoney(calculateBillTotal(items))}</span>}
                <button
                  type="button"
                  onClick={onAddProduct}
                  ref={addProductButtonRef}
                  title="Add product (Ctrl+Shift+A)"
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm transition-all flex items-center gap-1"
                >
                  <Icon name="plus" className="w-3.5 h-3.5" strokeWidth="2.5" />
                  Add Product <kbd className="rounded bg-white/15 px-1 py-0.5 text-[10px]">Ctrl+Shift+A</kbd>
                </button>
              </div>
            </div>
            {items.length === 0 ? (
              <div className="p-8 text-center border-2 border-dashed border-gray-200 rounded-xl text-xs text-gray-400">
                No products added to this bill yet.{!client && " Select a client first."}
              </div>
            ) : (
              <BillItemsTable items={items} onEdit={editor.editItem} onRemove={editor.removeItem} />
            )}
          </div>
        </div>

        <div className="p-4 border-t border-gray-200 bg-white flex justify-end gap-3">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-300 text-gray-700 text-xs font-bold hover:bg-gray-50">
            Cancel
          </button>
          <button
            type="button"
            onClick={onDone}
            title="Add this bill to the batch queue (Ctrl+Enter)"
            className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-md transition-all"
          >
            Done — Add Bill to Batch Queue <kbd className={shortcutClass}>Ctrl+Enter</kbd> ✓
          </button>
        </div>
      </div>
    </div>
  )
}

function SavedBatch({ bills, onClose }) {
  return (
    <div className="mb-6 flex justify-center animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-gray-200 text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
          <Icon name="check" className="w-8 h-8" strokeWidth="2.5" />
        </div>
        <h3 className="text-xl font-black text-gray-900 mb-1">Batch Saved Successfully!</h3>
        <p className="text-xs text-gray-500 mb-6">
          Saved {bills.length} invoices to the SQLite database. Stock quantities and pricing histories have been updated.
        </p>
        <div className="max-h-48 overflow-y-auto border border-gray-100 rounded-xl p-2 mb-6 divide-y divide-gray-100 text-left text-xs">
          {bills.map((bill) => (
            <div key={bill._id} className="py-2 flex justify-between items-center">
              <div>
                <span className="font-extrabold text-blue-700 mr-2">Invoice #{getInvoiceNumber(bill)}</span>
                <span className="font-bold text-gray-800">{bill.clientName}</span>
              </div>
              <span className="font-bold text-emerald-700">{formatMoney(bill.totalAmount)}</span>
            </div>
          ))}
        </div>
        <div className="flex gap-3 justify-center">
          <button onClick={onClose} className="px-5 py-2.5 rounded-xl border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-50">
            Create Another Batch
          </button>
          <Link to="/bills" className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-md">
            Go to Bill History →
          </Link>
        </div>
      </div>
    </div>
  )
}
