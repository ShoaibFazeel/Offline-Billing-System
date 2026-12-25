"use client"

import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import toast from "react-hot-toast"
import { useBillFormData } from "../hooks/useBillFormData"
import { useBillItemEditor } from "../hooks/useBillItemEditor"
import { useRunOnce } from "../hooks/useRunOnce"
import { calculateBillTotal, findStockShortages, flattenBillItems } from "../services/billItems"
import configService from "../services/ConfigService"
import dataService, { getBillSaveErrorMessage } from "../services/DataService"
import { ClearListButton } from "./BillItemHelpers"
import BillItemModal from "./BillItemModal"
import BillItemsTable from "./BillItemsTable"
import { ClientPicker, PersonPicker } from "./SearchPicker"

function BillGeneration() {
  const navigate = useNavigate()
  const { clients, products, fieldOfficers, salesmen } = useBillFormData()

  const [selectedClient, setSelectedClient] = useState(null)
  const [selectedFieldOfficer, setSelectedFieldOfficer] = useState(null)
  const [selectedSalesman, setSelectedSalesman] = useState(null)
  const [lastBillForDefaults, setLastBillForDefaults] = useState(null)
  const [billDate, setBillDate] = useState(configService.getTodayIsoDate())
  const [billItems, setBillItems] = useState([])
  const [isSaving, runOnce] = useRunOnce()
  const billTotal = calculateBillTotal(billItems)

  const clientSearchRef = useRef(null)
  const addProductButtonRef = useRef(null)
  const fieldOfficerSelectionTouched = useRef(false)
  const salesmanSelectionTouched = useRef(false)
  const billDateSelectionTouched = useRef(false)

  const editor = useBillItemEditor({
    items: billItems,
    onItemsChange: setBillItems,
    products,
    clientId: selectedClient?._id,
    returnFocusRef: addProductButtonRef,
  })

  useEffect(() => {
    clientSearchRef.current?.focus()
  }, [])

  // The officer, salesman and date start out the same as on the last bill
  useEffect(() => {
    let cancelled = false

    const loadLastBill = async () => {
      try {
        const lastBill = await window.api?.getLatestBill()
        if (!cancelled && lastBill) setLastBillForDefaults(lastBill)
      } catch (error) {
        console.error("Failed to load last bill defaults:", error)
      }
    }

    loadLastBill()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!lastBillForDefaults) return

    if (!fieldOfficerSelectionTouched.current) {
      const lastFieldOfficer = fieldOfficers.find((officer) => officer._id === lastBillForDefaults.fieldOfficerId)
      if (lastFieldOfficer) setSelectedFieldOfficer(lastFieldOfficer)
    }

    if (!salesmanSelectionTouched.current) {
      const lastSalesman = salesmen.find((salesman) => salesman._id === lastBillForDefaults.salesmanId)
      if (lastSalesman) setSelectedSalesman(lastSalesman)
    }

    if (!billDateSelectionTouched.current && lastBillForDefaults.billDate) {
      setBillDate(lastBillForDefaults.billDate)
    }
  }, [lastBillForDefaults, fieldOfficers, salesmen])

  const openProductWindow = () => {
    if (!selectedClient) toast.error("Please select a client first")
    editor.open()
  }

  const saveBill = () =>
    runOnce(async () => {
      if (!selectedClient) {
        toast.error("Please select a client")
        return
      }
      if (!selectedFieldOfficer) {
        toast.error("Please select a field officer")
        return
      }
      if (!selectedSalesman) {
        toast.error("Please select a salesman")
        return
      }
      if (billItems.length === 0) {
        toast.error("Please add at least one product to the bill")
        return
      }

      const items = flattenBillItems(billItems)
      const shortages = findStockShortages(items, products)
      if (shortages.length > 0) {
        shortages.forEach(({ product, required }) =>
          toast.error(
            `Insufficient inventory for ${product.productName}. Available: ${product.quantity}, Required: ${required}`,
          ),
        )
        return
      }

      try {
        const savedBill = await window.api.addBill({
          clientId: selectedClient._id,
          clientName: selectedClient.clientName,
          clientAddress: selectedClient.clientAddress,
          fieldOfficerId: selectedFieldOfficer._id,
          fieldOfficerName: selectedFieldOfficer.name,
          salesmanId: selectedSalesman._id,
          salesmanName: selectedSalesman.name,
          billDate,
          items,
          totalAmount: billTotal,
        })
        dataService.invalidateCacheOnModification("bills")
        dataService.invalidateCacheOnModification("products")
        dataService.invalidateCacheOnModification("dashboardStats")
        toast.success("Bill saved successfully")
        navigate(`/bill/${savedBill._id}`)
        return true
      } catch (error) {
        console.error("Error saving bill:", error)
        toast.error(getBillSaveErrorMessage(error, "Failed to save bill"))
      }
    })

  // Registered on every render, so the shortcuts always act on what is on screen
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (editor.handleShortcut(event)) return
      if (!event.ctrlKey && !event.metaKey) return

      const key = event.key.toLowerCase()
      if (event.shiftKey && key === "a" && !editor.isOpen) {
        event.preventDefault()
        openProductWindow()
      } else if (key === "s") {
        event.preventDefault()
        saveBill()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  })

  return (
    <div className="max-w-7xl mx-auto pb-12 px-2 sm:px-4">
      {/* Top Header Card */}
      <div className="mb-6 bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 rounded-2xl shadow-xl p-6 text-white flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/10 backdrop-blur-md rounded-xl border border-white/10">
              <svg className="w-7 h-7 text-blue-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Generate New Bill</h1>
              <p className="text-blue-200 text-sm mt-0.5">Fill in bill details and add items via interactive modal</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-xl border border-white/15">
          <svg className="w-5 h-5 text-blue-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div>
            <span className="text-xs uppercase tracking-wider text-blue-200 font-semibold block">Bill Subtotal</span>
            <span className="text-xl font-bold tracking-tight text-white">
              PKR {billTotal.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      </div>

      {/* Bill Information Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Client Selector Card */}
        <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-5 hover:shadow-lg transition-shadow">
          <div className="flex items-center justify-between mb-3">
            <label className="block text-gray-800 font-semibold text-sm flex items-center gap-2">
              <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              Select Client <span className="text-red-500">*</span>
            </label>
            {selectedClient && (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                Selected
              </span>
            )}
          </div>
          <ClientPicker
            clients={clients}
            onSelect={setSelectedClient}
            inputRef={clientSearchRef}
            inputClassName="w-full pl-3 pr-4 py-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all text-sm"
          />

          {selectedClient ? (
            <div className="mt-3 p-3.5 bg-gradient-to-br from-blue-50/60 to-slate-50 border border-blue-100 rounded-xl">
              <div className="font-bold text-gray-900 text-base">{selectedClient.clientName}</div>
              <div className="text-xs text-gray-600 mt-1 flex flex-wrap gap-x-4 gap-y-1">
                <span><strong>Phone:</strong> {selectedClient.clientNumber}</span>
                <span><strong>Address:</strong> {selectedClient.clientAddress}</span>
              </div>
              <div className="mt-2">
                <span
                  className={`inline-flex text-xs font-semibold px-2.5 py-0.5 rounded-full ${selectedClient.isFiler
                      ? "bg-green-100 text-green-800 border border-green-200"
                      : "bg-amber-100 text-amber-800 border border-amber-200"
                    }`}
                >
                  {selectedClient.isFiler ? `Filer (NTN: ${selectedClient.ntnNumber})` : "Non-Filer"}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-gray-400 mt-2 flex items-center gap-1">
              <svg className="w-3.5 h-3.5 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              Please select a client to view prices & add products.
            </p>
          )}
        </div>

        {/* Bill Date Selector Card */}
        <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-5 hover:shadow-lg transition-shadow flex flex-col justify-between">
          <div>
            <label className="block text-gray-800 font-semibold text-sm mb-3 flex items-center gap-2" htmlFor="billDate">
              <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              Bill Date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              id="billDate"
              value={billDate}
              onChange={(e) => {
                billDateSelectionTouched.current = true
                setBillDate(e.target.value)
              }}
              className="w-full p-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm transition-all"
            />
          </div>
        </div>

        {/* Field Officer Card */}
        <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-5 hover:shadow-lg transition-shadow">
          <label className="block text-gray-800 font-semibold text-sm mb-3 flex items-center gap-2">
            <svg className="w-4 h-4 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            Field Officer <span className="text-red-500">*</span>
          </label>
          <PersonPicker
            people={fieldOfficers}
            onSelect={setSelectedFieldOfficer}
            onSearch={() => (fieldOfficerSelectionTouched.current = true)}
            placeholder="Search field officer by name or phone..."
            inputClassName="w-full pl-3 pr-4 py-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm transition-all"
            color="indigo"
          />
          {selectedFieldOfficer && (
            <div className="mt-3 p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl">
              <div className="font-bold text-gray-900 text-sm">{selectedFieldOfficer.name}</div>
              <div className="text-xs text-gray-600 mt-0.5">📞 {selectedFieldOfficer.phoneNumber}</div>
            </div>
          )}
        </div>

        {/* Salesman Card */}
        <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-5 hover:shadow-lg transition-shadow">
          <label className="block text-gray-800 font-semibold text-sm mb-3 flex items-center gap-2">
            <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            Salesman <span className="text-red-500">*</span>
          </label>
          <PersonPicker
            people={salesmen}
            onSelect={setSelectedSalesman}
            onSearch={() => (salesmanSelectionTouched.current = true)}
            placeholder="Search salesman by name or phone..."
            inputClassName="w-full pl-3 pr-4 py-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm transition-all"
            color="emerald"
          />
          {selectedSalesman && (
            <div className="mt-3 p-3 bg-emerald-50/50 border border-emerald-100 rounded-xl">
              <div className="font-bold text-gray-900 text-sm">{selectedSalesman.name}</div>
              <div className="text-xs text-gray-600 mt-0.5">📞 {selectedSalesman.phoneNumber}</div>
            </div>
          )}
        </div>
      </div>

      {/* Bill Items Section Container */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 mb-8">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold text-gray-900">Products in Bill</h2>
            <span className="px-3 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-full border border-blue-200">
              {billItems.length} {billItems.length === 1 ? "item" : "items"}
            </span>
            <ClearListButton itemCount={billItems.length} onClear={editor.clearItems} />
          </div>

          {/* Action button to trigger modal */}
          <button
            type="button"
            onClick={openProductWindow}
            ref={addProductButtonRef}
            title="Add Product to Bill (Ctrl+Shift+A)"
            className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold px-5 py-2.5 rounded-xl shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5 active:translate-y-0"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
            </svg>
            Add Product to Bill
            <kbd className="ml-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px]">Ctrl+Shift+A</kbd>
          </button>
        </div>

        {/* Items Table */}
        {billItems.length > 0 ? (
          <BillItemsTable items={billItems} onEdit={editor.editItem} onRemove={editor.removeItem} />
        ) : (
          <div className="py-12 px-4 text-center bg-slate-50/70 border-2 border-dashed border-gray-200 rounded-2xl">
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-3">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
              </svg>
            </div>
            <h3 className="text-base font-bold text-gray-800">No products added to this bill yet</h3>
            <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
              Click the button below to launch the modal and start adding products to your bill.
            </p>
            <button
              type="button"
              onClick={openProductWindow}
              className="mt-4 inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm px-4 py-2.5 rounded-xl shadow-md transition-all"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
              </svg>
              Add Product Now
            </button>
          </div>
        )}
      </div>

      {/* Bottom Save Section */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 flex flex-col sm:flex-row justify-between items-center gap-4">
        <div>
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Grand Total</span>
          <div className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight mt-0.5">
            PKR {billTotal.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
        <button
          onClick={saveBill}
          disabled={isSaving}
          title="Save and print bill (Ctrl+S)"
          className="disabled:opacity-60 disabled:cursor-not-allowed w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-green-700 hover:from-emerald-700 hover:to-green-800 text-white font-bold text-base px-8 py-3.5 rounded-xl shadow-lg hover:shadow-xl transition-all transform hover:-translate-y-0.5 active:translate-y-0"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
          </svg>
          {isSaving ? "Saving..." : "Save & Print Bill"}
          <kbd className="rounded bg-white/15 px-1.5 py-0.5 text-[10px]">Ctrl+S</kbd>
        </button>
      </div>

      {editor.isOpen && <BillItemModal editor={editor} clientName={selectedClient?.clientName} />}
    </div>
  )
}

export default BillGeneration
