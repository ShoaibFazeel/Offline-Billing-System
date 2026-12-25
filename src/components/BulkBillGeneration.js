"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"
import toast from "react-hot-toast"
import { useBillFormData } from "../hooks/useBillFormData"
import { useBillItemEditor } from "../hooks/useBillItemEditor"
import { useRunOnce } from "../hooks/useRunOnce"
import { useUnsavedChanges } from "../hooks/useUnsavedChanges"
import { calculateBillTotal, findBillProblem, findStockShortages, flattenBillItems } from "../services/billItems"
import configService from "../services/ConfigService"
import dataService, { getBillSaveErrorMessage } from "../services/DataService"
import { ClearListButton } from "./BillItemHelpers"
import BillItemModal from "./BillItemModal"
import BillItemsTable from "./BillItemsTable"
import { ClientPicker, PersonPicker } from "./SearchPicker"

const PICKER_INPUT_CLASS =
  "w-full px-3.5 py-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm font-semibold transition-all"

export default function BulkBillGeneration() {
  const { clients, products, fieldOfficers, salesmen } = useBillFormData()

  // Shared batch params
  const [billDate, setBillDate] = useState(configService.getTodayIsoDate())
  const [selectedFieldOfficer, setSelectedFieldOfficer] = useState(null)
  const [selectedSalesman, setSelectedSalesman] = useState(null)

  // Batch queue
  const [queuedBills, setQueuedBills] = useState([])
  const [editingBillIndex, setEditingBillIndex] = useState(null)
  const [isBillModalOpen, setIsBillModalOpen] = useState(false)
  const [isSavingBatch, runOnce] = useRunOnce()
  const [savedBatchResult, setSavedBatchResult] = useState(null)
  const [confirmationDialog, setConfirmationDialog] = useState(null)

  // Bill composer (inside modal)
  const [currentBillClient, setCurrentBillClient] = useState(null)
  const [currentBillItems, setCurrentBillItems] = useState([])
  const billTotal = calculateBillTotal(currentBillItems)

  // Refs
  const fieldOfficerSearchRef = useRef(null)
  const salesmanSearchRef = useRef(null)
  const clientSearchRef = useRef(null)
  const addProductButtonRef = useRef(null)
  const confirmationButtonRef = useRef(null)
  const confirmationReturnFocusRef = useRef(null)

  const editor = useBillItemEditor({
    items: currentBillItems,
    onItemsChange: setCurrentBillItems,
    products,
    clientId: currentBillClient?._id,
    returnFocusRef: addProductButtonRef,
  })

  useUnsavedChanges(queuedBills.length > 0 || (isBillModalOpen && currentBillItems.length > 0))

  const selectBillClient = (client) => {
    setCurrentBillClient(client)
    editor.offerClientPrices(client)
  }

  // Registered on every render, so the shortcuts always act on what is on screen
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (confirmationDialog) {
        if (event.key === "Escape") {
          event.preventDefault()
          setConfirmationDialog(null)
        }
        return
      }
      if (editor.handleShortcut(event)) return
      if (editor.isOpen || (!event.ctrlKey && !event.metaKey)) return

      const shortcut = `${event.shiftKey ? "shift+" : ""}${event.key.toLowerCase()}`
      const actions = isBillModalOpen
        ? { "shift+a": openProductWindow, enter: handleDoneCurrentBill }
        : { "shift+b": openNewBillModal, s: () => queuedBills.length > 0 && handleSaveAllBills() }
      if (!actions[shortcut]) return
      event.preventDefault()
      actions[shortcut]()
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  })

  useEffect(() => {
    if (confirmationDialog) {
      confirmationButtonRef.current?.focus()
    } else if (confirmationReturnFocusRef.current) {
      confirmationReturnFocusRef.current.focus()
      confirmationReturnFocusRef.current = null
    }
  }, [confirmationDialog])

  const openConfirmationDialog = (dialog) => {
    confirmationReturnFocusRef.current = document.activeElement
    setConfirmationDialog(dialog)
  }

  const confirmDialogAction = () => {
    const action = confirmationDialog?.onConfirm
    setConfirmationDialog(null)
    action?.()
  }

  const batchStats = useMemo(() => ({
    totalBills: queuedBills.length,
    totalAmount: Math.round(queuedBills.reduce((s, b) => s + Number(b.totalAmount || 0), 0) * 100) / 100,
    totalItems: queuedBills.reduce((s, b) => s + (b.items ? b.items.length : 0), 0),
  }), [queuedBills])

  const openProductWindow = () => {
    if (!currentBillClient) { toast.error("Please select a client first"); clientSearchRef.current?.focus(); return }
    editor.open()
  }

  // Bill modal open/close/commit
  const openNewBillModal = () => {
    if (!selectedFieldOfficer) { toast.error("Please select a Field Officer first"); fieldOfficerSearchRef.current?.focus(); return }
    if (!selectedSalesman) { toast.error("Please select a Salesman first"); salesmanSearchRef.current?.focus(); return }
    setEditingBillIndex(null); setCurrentBillClient(null); setCurrentBillItems([])
    setIsBillModalOpen(true)
    setTimeout(() => clientSearchRef.current?.focus(), 150)
  }
  const openEditBillModal = (index) => {
    const b = queuedBills[index]
    setEditingBillIndex(index)
    setCurrentBillClient({ _id: b.clientId, clientName: b.clientName, clientAddress: b.clientAddress, isFiler: b.isFiler, clientNumber: b.clientNumber || "" })
    setCurrentBillItems(b.rawItems); setIsBillModalOpen(true)
  }

  const handleDoneCurrentBill = () => {
    if (!currentBillClient) { toast.error("Please select a client for this bill"); clientSearchRef.current?.focus(); return }
    if (!currentBillItems.length) { toast.error("Please add at least one product to this bill"); return }

    const billPayload = {
      clientId: currentBillClient._id, clientName: currentBillClient.clientName, clientAddress: currentBillClient.clientAddress || "",
      clientNumber: currentBillClient.clientNumber || "", isFiler: currentBillClient.isFiler,
      items: flattenBillItems(currentBillItems), rawItems: currentBillItems, totalAmount: billTotal,
    }

    if (editingBillIndex !== null) {
      const updated = [...queuedBills]; updated[editingBillIndex] = billPayload; setQueuedBills(updated)
      toast.success(`Updated bill for ${currentBillClient.clientName}`)
    } else {
      setQueuedBills((prev) => [...prev, billPayload]); toast.success(`Added bill for ${currentBillClient.clientName} to batch!`)
    }
    setIsBillModalOpen(false)
  }

  const removeBillFromQueue = (index) => {
    const bill = queuedBills[index]
    openConfirmationDialog({
      title: "Remove bill from batch?",
      message: `Remove the bill for ${bill.clientName} from this batch queue?`,
      confirmLabel: "Remove bill",
      variant: "danger",
      onConfirm: () => {
        setQueuedBills((prev) => prev.filter((_, billIndex) => billIndex !== index))
        toast.success("Bill removed from batch")
      },
    })
  }

  // The date, officer and salesman above the queue are for all of its bills, also after a change
  const getBillsToSave = () => queuedBills.map((bill) => ({
    clientId: bill.clientId, clientName: bill.clientName, clientAddress: bill.clientAddress,
    fieldOfficerId: selectedFieldOfficer._id, salesmanId: selectedSalesman._id,
    billDate, items: bill.items, totalAmount: bill.totalAmount,
  }))

  const saveAllQueuedBills = () => runOnce(async () => {
    try {
      const payload = getBillsToSave()
      const savedBills = await window.api.addBills(payload)
      dataService.invalidateCacheOnModification("bills"); dataService.invalidateCacheOnModification("products"); dataService.invalidateCacheOnModification("dashboardStats")
      setSavedBatchResult(savedBills)
      setQueuedBills([])
      setIsBillModalOpen(false)
      toast.success(`Successfully saved ${savedBills.length} bills!`)
    } catch (error) {
      console.error("Error saving bulk bills:", error); toast.error(getBillSaveErrorMessage(error, "Failed to save bills batch"))
    }
  })

  const handleSaveAllBills = () => {
    if (isSavingBatch) return
    if (!queuedBills.length) { toast.error("There are no bills in the batch queue to save"); return }
    const problem = getBillsToSave().map(findBillProblem).find(Boolean)
    if (problem) { toast.error(problem); return }
    const [shortage] = findStockShortages(queuedBills.flatMap((bill) => bill.items), products)
    if (shortage) {
      toast.error(`Batch requires ${shortage.required} of "${shortage.product.productName}", but only ${shortage.product.quantity} are in stock.`)
      return
    }
    openConfirmationDialog({
      title: "Save all bills?",
      message: `Save ${queuedBills.length} bills dated ${configService.formatDate(billDate)} with a total of PKR ${batchStats.totalAmount.toLocaleString()}?`,
      confirmLabel: `Save ${queuedBills.length} bills`,
      variant: "primary",
      onConfirm: saveAllQueuedBills,
    })
  }

  // ── RENDER ──────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-7xl mx-auto pb-16 px-2 sm:px-4">
      {/* Header */}
      <div className="mb-6 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 rounded-2xl shadow-xl p-6 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-blue-600/30 border border-blue-400/20 text-blue-300">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
            </span>
            <h1 className="text-2xl font-black tracking-tight text-white">Bulk Bill Creation</h1>
          </div>
          <p className="text-xs text-blue-200/80 mt-1 font-medium">Create and save multiple customer invoices together under the same date, field officer, and salesman.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/bill/new" className="px-4 py-2 text-xs font-bold text-blue-200 hover:text-white bg-white/10 hover:bg-white/20 rounded-xl transition-all">← Single Bill Mode</Link>
          <Link to="/bills" className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md transition-all">Bill History</Link>
        </div>
      </div>

      {/* Shared batch details */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 mb-6">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-gray-100">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
          <h2 className="text-sm font-bold uppercase tracking-wider text-gray-800">1. Shared Batch Details (Applies to all bills in this session)</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Date */}
          <div>
            <label className="block text-gray-700 font-semibold text-xs uppercase tracking-wider mb-2">📅 Invoice Date *</label>
            <input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} className="w-full px-3.5 py-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm font-semibold transition-all" />
          </div>
          {/* Field Officer */}
          <div>
            <label className="block text-gray-700 font-semibold text-xs uppercase tracking-wider mb-2">👔 Field Officer *</label>
            <PersonPicker
              people={fieldOfficers}
              onSelect={setSelectedFieldOfficer}
              inputRef={fieldOfficerSearchRef}
              placeholder={selectedFieldOfficer ? selectedFieldOfficer.name : "Search Field Officer..."}
              inputClassName={PICKER_INPUT_CLASS}
              color="indigo"
            />
            {selectedFieldOfficer && (
              <div className="mt-2 p-2.5 bg-indigo-50/50 border border-indigo-100 rounded-xl">
                <div className="font-bold text-gray-900 text-sm">{selectedFieldOfficer.name}</div>
                <div className="text-xs text-gray-600">📞 {selectedFieldOfficer.phoneNumber}</div>
              </div>
            )}
          </div>
          {/* Salesman */}
          <div>
            <label className="block text-gray-700 font-semibold text-xs uppercase tracking-wider mb-2">💼 Salesman *</label>
            <PersonPicker
              people={salesmen}
              onSelect={setSelectedSalesman}
              inputRef={salesmanSearchRef}
              placeholder={selectedSalesman ? selectedSalesman.name : "Search Salesman..."}
              inputClassName={PICKER_INPUT_CLASS}
              color="emerald"
            />
            {selectedSalesman && (
              <div className="mt-2 p-2.5 bg-emerald-50/50 border border-emerald-100 rounded-xl">
                <div className="font-bold text-gray-900 text-sm">{selectedSalesman.name}</div>
                <div className="text-xs text-gray-600">📞 {selectedSalesman.phoneNumber}</div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Stats + Add Bill */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-3">
          <div className="p-3 rounded-xl bg-blue-50 text-blue-700"><svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg></div>
          <div><div className="text-xs font-semibold uppercase text-gray-500">Queued Bills</div><div className="text-xl font-black text-gray-900">{batchStats.totalBills}</div></div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-3">
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700"><svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg></div>
          <div><div className="text-xs font-semibold uppercase text-gray-500">Total Amount</div><div className="text-xl font-black text-emerald-700">PKR {batchStats.totalAmount.toLocaleString()}</div></div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-3">
          <div className="p-3 rounded-xl bg-indigo-50 text-indigo-700"><svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg></div>
          <div><div className="text-xs font-semibold uppercase text-gray-500">Total Items</div><div className="text-xl font-black text-gray-900">{batchStats.totalItems}</div></div>
        </div>
        <button onClick={openNewBillModal} title="Add a bill to batch (Ctrl+Shift+B)" className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold p-4 rounded-2xl shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 transform hover:-translate-y-0.5 active:translate-y-0">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" /></svg>
          <span>Add a Bill to Batch <kbd className="ml-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px]">Ctrl+Shift+B</kbd></span>
        </button>
      </div>

      {/* Queued bills */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 mb-8">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4 pb-3 border-b border-gray-100">
          <div>
            <h3 className="text-lg font-bold text-gray-900">2. Bills in this Batch Queue</h3>
            <p className="text-xs text-gray-500">Each bill will be saved with sequential invoice numbers.</p>
          </div>
          {queuedBills.length > 0 && (
            <button
              onClick={() => openConfirmationDialog({
                title: "Clear batch queue?",
                message: "Remove all queued bills? This action cannot be undone.",
                confirmLabel: "Clear queue",
                variant: "danger",
                onConfirm: () => setQueuedBills([]),
              })}
              className="text-xs font-bold text-red-600 hover:text-red-700 hover:bg-red-50 px-3 py-1.5 rounded-xl border border-red-200 transition-colors"
            >Clear Queue</button>
          )}
        </div>

        {queuedBills.length === 0 ? (
          <div className="py-16 text-center border-2 border-dashed border-gray-200 rounded-2xl bg-slate-50/50">
            <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mx-auto mb-3"><svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg></div>
            <h4 className="text-base font-bold text-gray-800">No bills added yet</h4>
            <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-4">Select Field Officer &amp; Salesman above, then click "+ Add a Bill to Batch".</p>
            <button onClick={openNewBillModal} className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow transition-all">Add First Bill</button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-slate-50 text-xs font-bold text-gray-500 uppercase tracking-wider">
                <tr><th className="px-4 py-3 text-left">#</th><th className="px-4 py-3 text-left">Client</th><th className="px-4 py-3 text-left">Address</th><th className="px-4 py-3 text-left">Products</th><th className="px-4 py-3 text-right">Bill Total</th><th className="px-4 py-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200 text-sm">
                {queuedBills.map((b, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-bold text-gray-500">#{idx + 1}</td>
                    <td className="px-4 py-3"><div className="font-bold text-gray-900">{b.clientName}</div>{b.clientNumber && <div className="text-xs text-gray-500">📞 {b.clientNumber}</div>}</td>
                    <td className="px-4 py-3 text-xs text-gray-600 max-w-[200px] truncate">{b.clientAddress || "—"}</td>
                    <td className="px-4 py-3 text-xs"><span className="font-bold text-gray-900">{b.items.length} items</span><div className="text-[11px] text-gray-500 truncate max-w-[220px]">{b.items.map((it) => it.productName).join(", ")}</div></td>
                    <td className="px-4 py-3 text-right font-black text-emerald-700 text-base">PKR {b.totalAmount.toLocaleString("en-PK", { minimumFractionDigits: 2 })}</td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button onClick={() => openEditBillModal(idx)} className="px-2.5 py-1 text-xs font-bold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors">Edit</button>
                      <button onClick={() => removeBillFromQueue(idx)} className="px-2.5 py-1 text-xs font-bold rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors">Remove</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {queuedBills.length > 0 && (
          <div className="mt-8 pt-6 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-sm text-gray-600">Ready to save <strong className="text-gray-900">{queuedBills.length} bills</strong> — <strong className="text-emerald-700">PKR {batchStats.totalAmount.toLocaleString()}</strong></div>
            <button onClick={handleSaveAllBills} disabled={isSavingBatch} title="Save all queued bills (Ctrl+S)" className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-green-700 hover:from-emerald-700 hover:to-green-800 text-white font-extrabold text-base shadow-lg hover:shadow-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2 transform hover:-translate-y-0.5 active:translate-y-0">
              {isSavingBatch ? (<><svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path></svg><span>Saving...</span></>) : (<><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" /></svg><span>Save All {queuedBills.length} Bills Now <kbd className="ml-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px]">Ctrl+S</kbd></span></>)}
            </button>
          </div>
        )}
      </div>

      {/* ── Bill Composer Modal ─────────────────────────────────────────────── */}
      {isBillModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="p-4 sm:p-5 border-b border-gray-200 bg-gradient-to-r from-slate-900 to-blue-950 text-white flex justify-between items-center">
              <div>
                <h3 className="text-lg font-bold text-white">{editingBillIndex !== null ? `Edit Bill #${editingBillIndex + 1}` : "Add Bill to Batch"}</h3>
                <p className="text-xs text-blue-200">Date: {billDate} • Officer: {selectedFieldOfficer?.name} • Salesman: {selectedSalesman?.name}</p>
              </div>
              <button onClick={() => setIsBillModalOpen(false)} className="text-gray-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" /></svg></button>
            </div>
            <div className="p-5 overflow-y-auto flex-1 space-y-5 bg-slate-50/50">
              {/* Client */}
              <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-gray-800 font-bold text-xs uppercase tracking-wider">Select Client *</label>
                  {currentBillClient && <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200">Selected ✓</span>}
                </div>
                <ClientPicker
                  clients={clients}
                  onSelect={selectBillClient}
                  inputRef={clientSearchRef}
                  placeholder="Search client by name or phone..."
                  inputClassName={PICKER_INPUT_CLASS}
                  listClassName="mt-1.5 rounded-xl max-h-56"
                />
                {currentBillClient && (
                  <div className="mt-3 p-3 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-between">
                    <div>
                      <div className="font-extrabold text-gray-900 text-sm">{currentBillClient.clientName}</div>
                      <div className="text-xs text-gray-600 mt-0.5">📞 {currentBillClient.clientNumber} • 📍 {currentBillClient.clientAddress}</div>
                    </div>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${currentBillClient.isFiler ? "bg-green-100 text-green-800 border-green-200" : "bg-amber-100 text-amber-800 border-amber-200"}`}>{currentBillClient.isFiler ? "Filer" : "Non-Filer"}</span>
                  </div>
                )}
              </div>

              {/* Products in bill */}
              <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex justify-between items-center mb-3">
                  <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">Products in This Bill ({currentBillItems.length})</h4>
                  <div className="flex items-center gap-2">
                    <ClearListButton itemCount={currentBillItems.length} onClear={editor.clearItems} />
                    {currentBillItems.length > 0 && <span className="text-sm font-black text-blue-800">PKR {billTotal.toLocaleString("en-PK", { minimumFractionDigits: 2 })}</span>}
                    <button type="button" onClick={openProductWindow} ref={addProductButtonRef} title="Add product (Ctrl+Shift+A)" className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm transition-all flex items-center gap-1">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" /></svg>
                      Add Product <kbd className="rounded bg-white/15 px-1 py-0.5 text-[10px]">Ctrl+Shift+A</kbd>
                    </button>
                  </div>
                </div>
                {currentBillItems.length === 0 ? (
                  <div className="p-8 text-center border-2 border-dashed border-gray-200 rounded-xl text-xs text-gray-400">
                    No products added to this bill yet.{!currentBillClient && " Select a client first."}
                  </div>
                ) : (
                  <BillItemsTable items={currentBillItems} onEdit={editor.editItem} onRemove={editor.removeItem} />
                )}
              </div>
            </div>
            <div className="p-4 border-t border-gray-200 bg-white flex justify-end gap-3">
              <button type="button" onClick={() => setIsBillModalOpen(false)} className="px-4 py-2 rounded-xl border border-gray-300 text-gray-700 text-xs font-bold hover:bg-gray-50">Cancel</button>
              <button type="button" onClick={handleDoneCurrentBill} title="Add this bill to the batch queue (Ctrl+Enter)" className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-md transition-all">Done — Add Bill to Batch Queue <kbd className="ml-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px]">Ctrl+Enter</kbd> ✓</button>
            </div>
          </div>
        </div>
      )}

      {editor.isOpen && <BillItemModal editor={editor} clientName={currentBillClient?.clientName} />}

      {/* ── Batch Saved Success Modal ────────────────────────────────────────── */}
      {savedBatchResult && (
        <div className="mb-6 flex justify-center animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-gray-200 text-center">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4"><svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" /></svg></div>
            <h3 className="text-xl font-black text-gray-900 mb-1">Batch Saved Successfully!</h3>
            <p className="text-xs text-gray-500 mb-6">Saved {savedBatchResult.length} invoices to the SQLite database. Stock quantities and pricing histories have been updated.</p>
            <div className="max-h-48 overflow-y-auto border border-gray-100 rounded-xl p-2 mb-6 divide-y divide-gray-100 text-left text-xs">
              {savedBatchResult.map((b) => (
                <div key={b._id} className="py-2 flex justify-between items-center">
                  <div><span className="font-extrabold text-blue-700 mr-2">Invoice #{b.billId || b._id}</span><span className="font-bold text-gray-800">{b.clientName}</span></div>
                  <span className="font-bold text-emerald-700">PKR {Number(b.totalAmount).toLocaleString()}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-3 justify-center">
              <button onClick={() => setSavedBatchResult(null)} className="px-5 py-2.5 rounded-xl border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-50">Create Another Batch</button>
              <Link to="/bills" className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-md">Go to Bill History →</Link>
            </div>
          </div>
        </div>
      )}

      {confirmationDialog && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fadeIn"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setConfirmationDialog(null)
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="bulk-confirmation-title"
            aria-describedby="bulk-confirmation-message"
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-start gap-4 border-b border-slate-100 p-5">
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${confirmationDialog.variant === "danger" ? "bg-red-50 text-red-600" : "bg-blue-50 text-blue-700"}`}>
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  {confirmationDialog.variant === "danger" ? (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v4m0 4h.01M10.3 3.86L1.82 18a2 2 0 001.7 3h16.96a2 2 0 001.7-3L13.7 3.86a2 2 0 00-3.4 0z" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  )}
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="bulk-confirmation-title" className="text-base font-extrabold text-slate-900">{confirmationDialog.title}</h2>
                <p id="bulk-confirmation-message" className="mt-1.5 text-sm leading-5 text-slate-600">{confirmationDialog.message}</p>
              </div>
              <button type="button" onClick={() => setConfirmationDialog(null)} aria-label="Close confirmation" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
            <div className="flex justify-end gap-2 bg-slate-50 px-5 py-4">
              <button type="button" onClick={() => setConfirmationDialog(null)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100">Cancel <kbd className="ml-1 text-[10px] text-slate-400">Esc</kbd></button>
              <button
                ref={confirmationButtonRef}
                type="button"
                onClick={confirmDialogAction}
                className={`rounded-lg px-4 py-2 text-sm font-extrabold text-white shadow-sm ${confirmationDialog.variant === "danger" ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-700"}`}
              >{confirmationDialog.confirmLabel}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
