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
import { askToConfirm } from "../services/confirm"
import dataService from "../services/DataService"
import { formatMoney } from "../services/money"
import { ClearListButton } from "./BillItemHelpers"
import BillItemModal from "./BillItemModal"
import BillItemsTable from "./BillItemsTable"
import { FilerBadge, HeaderFigure, HeaderFigures, PersonField } from "./BillParts"
import Icon from "./Icon"
import { CardHeader, DialogHeader, EmptyState, PageHeader, PageLayout, PageWindow, TableHead } from "./PageParts"
import { ClientPicker } from "./SearchPicker"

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

  const removeFromQueue = async (index) => {
    const isConfirmed = await askToConfirm({
      title: "Remove bill from batch?",
      message: `Remove the bill for ${queue[index].client.clientName} from this batch queue?`,
      confirmLabel: "Remove bill",
    })
    if (!isConfirmed) return
    setQueue(queue.filter((_, i) => i !== index))
    toast.success("Bill removed from batch")
  }

  const clearQueue = async () => {
    const isConfirmed = await askToConfirm({
      title: "Clear batch queue?",
      message: "Remove all queued bills? This action cannot be undone.",
      confirmLabel: "Clear queue",
    })
    if (!isConfirmed) return
    setQueue([])
    toast.success("Batch queue cleared")
  }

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

  const askToSaveBatch = async () => {
    if (isSaving) return
    const bills = getBillsToSave()
    const problem = findBatchProblem(bills)
    if (problem) return showProblem(problem)
    const isConfirmed = await askToConfirm({
      title: "Save all bills?",
      message: `Save ${bills.length} bills dated ${configService.formatDate(billDate)} with a total of ${formatMoney(batchTotal)}?`,
      confirmLabel: `Save ${bills.length} bills`,
      variant: "primary",
    })
    if (isConfirmed) saveBatch(bills)
  }

  // Registered on every render, so the shortcuts always act on what is on screen
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (editor.handleShortcut(event)) return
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
    <PageLayout>
      <PageHeader title="Bulk Bill Creation" subtitle="Save many bills with the same date, field officer and salesman">
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/bill/new" className="pill-light">Single Bill Mode</Link>
          <Link to="/bills" className="pill-light">Bill History</Link>
        </div>
      </PageHeader>

      <BatchDetails
        billDate={billDate}
        onDateChange={setBillDate}
        fieldOfficerField={{ people: fieldOfficers, selected: fieldOfficer, onSelect: setFieldOfficer, inputRef: fieldOfficerSearchRef }}
        salesmanField={{ people: salesmen, selected: salesman, onSelect: setSalesman, inputRef: salesmanSearchRef }}
      />

      <section className="glass-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Bills in this Batch</h2>
            <p className="mt-0.5 text-sm text-ink-soft">They are saved together, with invoice numbers in this order.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {queue.length > 0 && <button onClick={clearQueue} className="pill-light text-danger-text">Clear Queue</button>}
            <button onClick={openNewBill} title="Add a bill to batch (Ctrl+Shift+B)" className={queue.length > 0 ? "pill-light" : "pill-dark"}>
              <Icon name="plus" className="w-4 h-4" />
              Add a Bill to Batch
              <kbd className="key">Ctrl+Shift+B</kbd>
            </button>
          </div>
        </div>

        {queue.length === 0 ? (
          <EmptyState title="No bills added yet" text="Choose the field officer and salesman above, then add the first bill." />
        ) : (
          <>
            <QueueTable queue={queue} onEdit={openQueuedBill} onRemove={removeFromQueue} />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-4 border-t border-ink/10 pt-5">
              <HeaderFigures>
                <HeaderFigure label="Queued Bills">{queue.length}</HeaderFigure>
                <HeaderFigure label="Total Items">
                  {queue.reduce((count, bill) => count + flattenBillItems(bill.items).length, 0)}
                </HeaderFigure>
                <HeaderFigure label="Total Amount">{formatMoney(batchTotal)}</HeaderFigure>
              </HeaderFigures>
              <button onClick={askToSaveBatch} disabled={isSaving} title="Save all queued bills (Ctrl+S)" className="pill-dark px-7 py-3.5 text-base">
                <Icon name="check" className="w-5 h-5" />
                {isSaving ? "Saving..." : <span>Save All {queue.length} Bills Now <kbd className="key">Ctrl+S</kbd></span>}
              </button>
            </div>
          </>
        )}
      </section>

      {draft.isOpen && (
        <BillWindow
          draft={draft}
          subtitle={`Date: ${configService.formatDate(billDate)}, Officer: ${fieldOfficer?.name}, Salesman: ${salesman?.name}`}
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
    </PageLayout>
  )
}

function BatchDetails({ billDate, onDateChange, fieldOfficerField, salesmanField }) {
  return (
    <section className="glass-card mb-4">
      <CardHeader title="Details of all Bills" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="field-label" htmlFor="batch-date">Invoice Date *</label>
          <input id="batch-date" type="date" value={billDate} onChange={(event) => onDateChange(event.target.value)} className="field" />
        </div>
        <div>
          <label className="field-label">Field Officer *</label>
          <PersonField {...fieldOfficerField} placeholder={fieldOfficerField.selected?.name || "Search Field Officer..."} />
        </div>
        <div>
          <label className="field-label">Salesman *</label>
          <PersonField {...salesmanField} placeholder={salesmanField.selected?.name || "Search Salesman..."} />
        </div>
      </div>
    </section>
  )
}

function QueueTable({ queue, onEdit, onRemove }) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <TableHead columns={["#", "Client", "Address", "Products", "Bill Total", "Actions"]} />
        <tbody>
          {queue.map(({ client, items }, index) => {
            const flatItems = flattenBillItems(items)
            return (
              <tr key={index}>
                <td className="text-ink-soft">#{index + 1}</td>
                <td>
                  <div className="font-semibold">{client.clientName}</div>
                  {client.clientNumber && <div className="text-xs text-ink-soft">{client.clientNumber}</div>}
                </td>
                <td className="max-w-[200px] truncate text-ink-soft">{client.clientAddress || "-"}</td>
                <td>
                  <div>{flatItems.length} items</div>
                  <div className="max-w-[220px] truncate text-xs text-ink-soft">{flatItems.map((item) => item.productName).join(", ")}</div>
                </td>
                <td className="whitespace-nowrap font-semibold tabular-nums">{formatMoney(calculateBillTotal(items))}</td>
                <td>
                  <div className="flex justify-end gap-2">
                    <button onClick={() => onEdit(index)} className="chip">Edit</button>
                    <button onClick={() => onRemove(index)} className="chip-red">Remove</button>
                  </div>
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
    <PageWindow>
      <div className="overlay">
        <div className="dialog flex max-h-[92vh] max-w-5xl flex-col">
          <DialogHeader title={index === null ? "Add Bill to Batch" : `Edit Bill #${index + 1}`} subtitle={subtitle} onClose={onClose} />

          <div className="flex-1 space-y-4 scroll-fade overflow-y-auto px-6 pb-5">
            <div className="tile p-5">
              <label className="field-label">Select Client *</label>
              <ClientPicker
                clients={clients}
                onSelect={onSelectClient}
                inputRef={clientSearchRef}
                placeholder="Search client by name or phone..."
                listClassName="max-h-56"
              />
              {client && (
                <div className="mt-3 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-semibold">{client.clientName}</div>
                    <div className="text-ink-soft">{[client.clientNumber, client.clientAddress].filter(Boolean).join(", ")}</div>
                  </div>
                  <FilerBadge client={client} showNtn={false} />
                </div>
              )}
            </div>

            <div className="tile p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Products in This Bill ({items.length})</h3>
                <div className="flex items-center gap-3">
                  <ClearListButton itemCount={items.length} onClear={editor.clearItems} />
                  {items.length > 0 && <span className="font-semibold tabular-nums">{formatMoney(calculateBillTotal(items))}</span>}
                  <button type="button" onClick={onAddProduct} ref={addProductButtonRef} title="Add product (Ctrl+Shift+A)" className="pill-light">
                    <Icon name="plus" className="w-4 h-4" />
                    Add Product <kbd className="key">Ctrl+Shift+A</kbd>
                  </button>
                </div>
              </div>
              {items.length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-soft">
                  No products added to this bill yet.{!client && " Select a client first."}
                </p>
              ) : (
                <BillItemsTable items={items} onEdit={editor.editItem} onRemove={editor.removeItem} />
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-ink/10 px-6 py-4">
            <button type="button" onClick={onClose} className="pill-light">Cancel</button>
            <button type="button" onClick={onDone} title="Add this bill to the batch queue (Ctrl+Enter)" className="pill-dark">
              Add Bill to Queue <kbd className="key">Ctrl+Enter</kbd>
            </button>
          </div>
        </div>
      </div>
    </PageWindow>
  )
}

function SavedBatch({ bills, onClose }) {
  return (
    <section className="glass-card mt-4">
      <CardHeader title={`Saved ${bills.length} bills`}>
        <div className="flex gap-2">
          <button onClick={onClose} className="pill-light">Create Another Batch</button>
          <Link to="/bills" className="pill-dark">Go to Bill History</Link>
        </div>
      </CardHeader>
      <ul className="max-h-60 overflow-y-auto text-sm">
        {bills.map((bill) => (
          <li key={bill._id} className="flex items-center justify-between gap-3 border-t border-ink/10 py-2.5">
            <span>
              <span className="mr-3 font-semibold tabular-nums">Invoice #{getInvoiceNumber(bill)}</span>
              {bill.clientName}
            </span>
            <span className="font-semibold tabular-nums">{formatMoney(bill.totalAmount)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
