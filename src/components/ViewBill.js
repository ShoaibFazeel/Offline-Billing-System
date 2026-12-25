"use client"

import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import toast from "react-hot-toast"
import { useBillFormData } from "../hooks/useBillFormData"
import { useBillItemEditor } from "../hooks/useBillItemEditor"
import { useRunOnce } from "../hooks/useRunOnce"
import { useSession } from "../hooks/useSession"
import { calculateBillTotal, findStockShortages, flattenBillItems, groupBillItems } from "../services/billItems"
import configService from "../services/ConfigService"
import dataService, { getBillSaveErrorMessage } from "../services/DataService"
import storageService from "../services/StorageService"
import { ClearListButton } from "./BillItemHelpers"
import BillItemModal from "./BillItemModal"
import BillItemsTable from "./BillItemsTable"
import PdfGenerator from "./PdfGenerator"
import { ClientPicker, PersonPicker } from "./SearchPicker"

const SOURCE_PAGE_ROUTES = { dashboard: "/", reports: "/reports" }

function ViewBill() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { can } = useSession()
  const { clients, products, fieldOfficers, salesmen } = useBillFormData()

  const [bill, setBill] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isEditing, setIsEditing] = useState(false)
  const [editedBill, setEditedBill] = useState(null) // items grouped with their bonus items
  const [showDiscountAsAmount, setShowDiscountAsAmount] = useState(true)
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [isBusy, runOnce] = useRunOnce()

  const changeBill = (changes) => setEditedBill((current) => ({ ...current, ...changes }))

  const editor = useBillItemEditor({
    items: editedBill?.items || [],
    onItemsChange: (items) => changeBill({ items }),
    products,
    clientId: editedBill?.clientId,
    excludeBillId: editedBill?._id,
  })

  const fetchBill = async () => {
    try {
      const data = await window.api.getBill(id)
      setBill(data)
      setEditedBill(data && { ...data, items: groupBillItems(data.items) })
    } catch (error) {
      console.error("Error fetching bill:", error)
      toast.error("Failed to load bill")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchBill()
  }, [id])

  const openProductWindow = () => {
    if (!editedBill.clientId) toast.error("Please select a client first")
    editor.open()
  }

  const saveBill = () =>
    runOnce(async () => {
      if (!editedBill.clientId) {
        toast.error("Please select a client")
        return
      }
      if (editedBill.items.length === 0) {
        toast.error("Please add at least one product to the bill")
        return
      }

      const items = flattenBillItems(editedBill.items)
      const shortages = findStockShortages(items, products, bill.items)
      if (shortages.length > 0) {
        shortages.forEach(({ product, required }) =>
          toast.error(
            `Insufficient inventory for ${product.productName}. Available: ${product.quantity}, Additional required: ${required}`,
          ),
        )
        return
      }

      try {
        await window.api.updateBill({ ...editedBill, items, totalAmount: calculateBillTotal(items) })
        dataService.invalidateCacheOnModification("bills")
        dataService.invalidateCacheOnModification("products")
        toast.success("Bill updated successfully")
        await fetchBill()
        setIsEditing(false)
      } catch (error) {
        console.error("Error updating bill:", error)
        toast.error(getBillSaveErrorMessage(error, "Failed to update bill"))
      }
    })

  const cancelInvoice = () =>
    runOnce(async () => {
      try {
        await window.api.cancelBill(bill._id)
        dataService.invalidateCacheOnModification("bills")
        dataService.invalidateCacheOnModification("products")
        toast.success("Invoice cancelled")
        await fetchBill()
      } catch (error) {
        console.error("Error cancelling invoice:", error)
        toast.error("Failed to cancel invoice")
      } finally {
        setConfirmingCancel(false)
      }
    })

  const goBack = () => {
    const sourcePage = storageService.getLocalItem("billSourcePage")
    storageService.removeLocalItem("billSourcePage")
    navigate(SOURCE_PAGE_ROUTES[sourcePage] || "/bills")
  }

  // Registered on every render, so the shortcuts always act on what is on screen
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!isEditing || editor.handleShortcut(event)) return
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

  // PDF Generation helpers
  const generatePdfBytes = async () => {
    const client = await window.api.getClient(bill.clientId)
    const fieldOfficer = await window.api.getFieldOfficer(bill.fieldOfficerId)
    const salesman = await window.api.getSalesman(bill.salesmanId)
    const companyInfo = await window.api.getCompanyInfo()

    const pdfGenerator = new PdfGenerator()
    return await pdfGenerator.generateInvoicePdf(bill, client, companyInfo, fieldOfficer, salesman, showDiscountAsAmount, products)
  }

  const generatePDF = async () => {
    try {
      const pdfBytes = await generatePdfBytes()
      const blob = new Blob([pdfBytes], { type: "application/pdf" })
      const link = document.createElement("a")
      link.href = URL.createObjectURL(blob)
      link.download = `Invoice-${bill.billId ? bill.billId : bill._id.substring(0, 8)}.pdf`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(link.href)
      toast.success("PDF generated successfully")
    } catch (error) {
      console.error("Error generating PDF:", error)
      toast.error("Failed to generate PDF")
    }
  }

  const printPDF = async () => {
    try {
      const pdfBytes = await generatePdfBytes()
      const blob = new Blob([pdfBytes], { type: "application/pdf" })

      const base64String = await new Promise((resolve) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(reader.result.split(',')[1])
        reader.readAsDataURL(blob)
      })

      if (window.api && window.api.openPdf) {
        await window.api.openPdf(base64String)
        toast.success("Opening PDF...")
      } else {
        const blobUrl = URL.createObjectURL(blob)
        const printWindow = window.open(blobUrl)

        if (!printWindow) {
          URL.revokeObjectURL(blobUrl)
          toast.error("Popup blocked. Please allow popups to print.")
          return
        }

        const cleanup = () => {
          URL.revokeObjectURL(blobUrl)
          printWindow.onbeforeunload = null
          printWindow.onafterprint = null
        }

        printWindow.onload = () => {
          printWindow.focus()
          printWindow.print()
        }
        printWindow.onafterprint = cleanup
        printWindow.onbeforeunload = cleanup
        toast.success("Print dialog opened")
      }
    } catch (error) {
      console.error("Error printing PDF:", error)
      toast.error("Failed to print PDF")
    }
  }

  if (isLoading) {
    return (
      <div className="p-12 text-center">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        <p className="mt-2 text-sm font-medium text-gray-600">Loading invoice details...</p>
      </div>
    )
  }

  if (!bill) {
    return (
      <div className="p-12 text-center">
        <h2 className="text-xl font-bold text-gray-800">Bill Not Found</h2>
        <p className="text-sm text-gray-500 mt-1">The requested bill does not exist or was deleted.</p>
        <button onClick={() => navigate("/bills")} className="mt-4 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-semibold">
          Return to Bill History
        </button>
      </div>
    )
  }

  const fieldOfficer = fieldOfficers.find((o) => String(o._id) === String(bill.fieldOfficerId))
  const salesman = salesmen.find((s) => String(s._id) === String(bill.salesmanId))
  const editedFieldOfficer = fieldOfficers.find((o) => String(o._id) === String(editedBill?.fieldOfficerId))
  const editedSalesman = salesmen.find((s) => String(s._id) === String(editedBill?.salesmanId))
  const editedFieldOfficerName = editedFieldOfficer?.name || editedBill?.fieldOfficerName || "Selected officer"
  const editedFieldOfficerPhone = editedFieldOfficer?.phoneNumber || editedBill?.fieldOfficerPhone
  const editedSalesmanName = editedSalesman?.name || editedBill?.salesmanName || "Selected salesman"
  const editedSalesmanPhone = editedSalesman?.phoneNumber || editedBill?.salesmanPhone
  const activeClient = clients.find((c) => c._id === (isEditing ? editedBill.clientId : bill.clientId))

  const items = isEditing ? editedBill.items : bill.items
  const displayBillTotal = isEditing ? calculateBillTotal(items) : bill.totalAmount

  return (
    <div className="max-w-7xl mx-auto pb-12 px-2 sm:px-4">
      {/* Top Header Card */}
      <div className="mb-6 bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 rounded-2xl shadow-xl p-6 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={goBack}
            className="p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl backdrop-blur-md border border-white/15 transition-all"
            title="Back to History"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Bill #{bill.billId ? bill.billId : bill._id.substring(0, 8)}
              </h1>
              {isEditing && (
                <span className="px-2.5 py-0.5 bg-amber-400 text-amber-950 font-black text-xs uppercase rounded-full shadow-sm">
                  EDIT MODE
                </span>
              )}
              {bill.isCancelled && (
                <span className="px-2.5 py-0.5 bg-red-500 text-white font-black text-xs uppercase rounded-full shadow-sm">
                  Cancelled
                </span>
              )}
            </div>
            <p className="text-blue-200 text-sm mt-0.5">
              Issued on: {configService.formatDate(bill.billDate)}
            </p>
          </div>
        </div>

        {/* Action Controls & Total Chip */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-between md:justify-end">
          <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/15">
            <span className="text-xs uppercase tracking-wider text-blue-200 font-semibold">Bill Total:</span>
            <span className="text-lg font-extrabold text-white">
              PKR {displayBillTotal.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!isEditing ? (
              <>
                <button
                  onClick={() => setShowDiscountAsAmount(!showDiscountAsAmount)}
                  className="bg-white/10 hover:bg-white/20 text-white px-3 py-2 rounded-xl text-xs font-semibold backdrop-blur-md border border-white/15 transition-all"
                  title="Toggle discount column view"
                >
                  Show Disc as: <strong>{showDiscountAsAmount ? "Amount" : "%"}</strong>
                </button>
                {!bill.isCancelled && can("bills", "write") && (
                  <button
                    onClick={() => setIsEditing(true)}
                    className="bg-blue-500 hover:bg-blue-600 text-white font-bold px-4 py-2 rounded-xl text-xs shadow-md transition-all flex items-center gap-1.5"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                    Edit Bill
                  </button>
                )}
                <button
                  onClick={generatePDF}
                  className="bg-purple-600 hover:bg-purple-700 text-white font-bold px-3.5 py-2 rounded-xl text-xs shadow-md transition-all flex items-center gap-1"
                >
                  Download PDF
                </button>
                <button
                  onClick={printPDF}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3.5 py-2 rounded-xl text-xs shadow-md transition-all flex items-center gap-1"
                >
                  Print PDF
                </button>
                {bill.isCancelled || !can("cancelInvoices", "write") ? null : confirmingCancel ? (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={cancelInvoice}
                      disabled={isBusy}
                      className="bg-red-600 hover:bg-red-700 text-white font-bold px-3 py-2 rounded-xl text-xs shadow-md"
                    >
                      {isBusy ? "Cancelling..." : "Yes, cancel invoice"}
                    </button>
                    <button
                      onClick={() => setConfirmingCancel(false)}
                      disabled={isBusy}
                      className="bg-gray-200 text-gray-800 font-bold px-2.5 py-2 rounded-xl text-xs"
                    >
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmingCancel(true)}
                    title="Returns the stock and leaves the bill out of sales. The invoice number stays used."
                    className="bg-red-600/80 hover:bg-red-600 text-white font-bold px-3 py-2 rounded-xl text-xs transition-all"
                  >
                    Cancel Invoice
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  onClick={saveBill}
                  disabled={isBusy}
                  className="disabled:opacity-60 disabled:cursor-not-allowed bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold px-5 py-2 rounded-xl text-xs shadow-lg transition-all flex items-center gap-1.5"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                  </svg>
                  {isBusy ? "Saving..." : "Save Changes"}
                </button>
                <button
                  onClick={() => {
                    setIsEditing(false)
                    fetchBill()
                  }}
                  disabled={isBusy}
                  className="bg-white/20 hover:bg-white/30 text-white font-bold px-4 py-2 rounded-xl text-xs backdrop-blur-md transition-all"
                >
                  Discard Changes
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {bill.isCancelled && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">
          This invoice was cancelled. Its stock was returned and it is not counted in sales.
        </div>
      )}

      {/* Bill Header Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Party / Client Info */}
        <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-5">
          <label className="block text-gray-800 font-semibold text-sm mb-3 flex items-center gap-2">
            <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            Party Information
          </label>
          {isEditing ? (
            <div className="relative">
              <ClientPicker
                clients={clients}
                onSelect={(client) =>
                  changeBill({
                    clientId: client._id,
                    clientName: client.clientName,
                    clientAddress: client.clientAddress,
                  })
                }
                placeholder="Search client by name or phone..."
                inputClassName="w-full pl-3 pr-4 py-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 text-sm"
              />
              {editedBill.clientId && (
                <div className="mt-3 p-3 bg-blue-50/60 border border-blue-100 rounded-xl">
                  <div className="font-bold text-gray-900 text-base">{editedBill.clientName}</div>
                  <div className="text-xs text-gray-600 mt-1">
                    <span>Address: {editedBill.clientAddress || "N/A"}</span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="p-3.5 bg-slate-50 border border-slate-100 rounded-xl">
              <div className="font-bold text-gray-900 text-base">{bill.clientName}</div>
              {activeClient && (
                <div className="text-xs text-gray-600 mt-1.5 space-y-1">
                  <div>📞 <strong>Phone:</strong> {activeClient.clientNumber}</div>
                  <div>📍 <strong>Address:</strong> {activeClient.clientAddress}</div>
                  <div>
                    <span className={`inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full mt-1 ${
                      activeClient.isFiler ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"
                    }`}>
                      {activeClient.isFiler ? `Filer (NTN: ${activeClient.ntnNumber})` : "Non-Filer"}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Date & Officer / Salesman Info */}
        <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-5 space-y-4">
          <div>
            <label className="block text-gray-800 font-semibold text-sm mb-2 flex items-center gap-2">
              <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              Invoice Date
            </label>
            {isEditing ? (
              <input
                type="date"
                value={configService.formatIsoDate(editedBill.billDate)}
                onChange={(event) => changeBill({ billDate: event.target.value })}
                className="w-full p-2.5 bg-slate-50 border border-gray-300 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500"
              />
            ) : (
              <div className="p-2.5 bg-slate-50 border border-slate-100 rounded-xl text-sm font-semibold text-gray-800">
                {configService.formatDate(bill.billDate)}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Field Officer Picker/Display */}
            <div>
              <label className="block text-gray-700 text-xs font-bold uppercase tracking-wider mb-1">Field Officer</label>
              {isEditing ? (
                <div>
                  <PersonPicker
                    people={fieldOfficers}
                    onSelect={(person) => changeBill({ fieldOfficerId: person._id, fieldOfficerName: person.name })}
                    placeholder="Search officer..."
                    inputClassName="w-full p-2 bg-slate-50 border border-gray-300 rounded-xl text-xs"
                    listClassName="mt-1 rounded-xl max-h-48"
                    itemClassName="p-2"
                    color="indigo"
                  />
                  {(editedBill.fieldOfficerId || editedBill.fieldOfficerName) && (
                    <div className="mt-2 p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl">
                      <div className="font-bold text-gray-900 text-sm">
                        {editedFieldOfficerName}
                      </div>
                      {editedFieldOfficerPhone && (
                        <div className="text-xs text-gray-600 mt-0.5">
                          📞 {editedFieldOfficerPhone}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs font-semibold text-gray-800">
                  {fieldOfficer?.name || bill.fieldOfficerName || "Not specified"}
                </div>
              )}
            </div>

            {/* Salesman Picker/Display */}
            <div>
              <label className="block text-gray-700 text-xs font-bold uppercase tracking-wider mb-1">Salesman</label>
              {isEditing ? (
                <div>
                  <PersonPicker
                    people={salesmen}
                    onSelect={(person) => changeBill({ salesmanId: person._id, salesmanName: person.name })}
                    placeholder="Search salesman..."
                    inputClassName="w-full p-2 bg-slate-50 border border-gray-300 rounded-xl text-xs"
                    listClassName="mt-1 rounded-xl max-h-48"
                    itemClassName="p-2"
                    color="emerald"
                  />
                  {(editedBill.salesmanId || editedBill.salesmanName) && (
                    <div className="mt-2 p-3 bg-emerald-50/50 border border-emerald-100 rounded-xl">
                      <div className="font-bold text-gray-900 text-sm">
                        {editedSalesmanName}
                      </div>
                      {editedSalesmanPhone && (
                        <div className="text-xs text-gray-600 mt-0.5">
                          📞 {editedSalesmanPhone}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs font-semibold text-gray-800">
                  {salesman?.name || bill.salesmanName || "Not specified"}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bill Items Section Container */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 mb-8">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold text-gray-900">Products in Bill</h2>
            <span className="px-3 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-full border border-blue-200">
              {items.length} { items.length === 1 ? "product" : "products" }
            </span>
            {isEditing && <ClearListButton itemCount={items.length} onClear={editor.clearItems} />}
          </div>

          {/* Action button in edit mode to trigger product modal */}
          {isEditing && (
            <button
              type="button"
              onClick={openProductWindow}
              className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold px-5 py-2.5 rounded-xl shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
              </svg>
              Add Product to Bill
            </button>
          )}
        </div>

        {/* Table of Bill Items */}
        <BillItemsTable
          items={items}
          showDiscountAsAmount={!isEditing && showDiscountAsAmount}
          onEdit={isEditing ? editor.editItem : undefined}
          onRemove={isEditing ? editor.removeItem : undefined}
        />

        <div className="mt-6 flex justify-between items-center">
          <div>
            {isEditing && (
              <button
                type="button"
                onClick={openProductWindow}
                className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm px-4 py-2.5 rounded-xl shadow-md transition-all"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                </svg>
                Add Another Item
              </button>
            )}
          </div>
          <div className="text-right">
            <span className="text-xs uppercase font-bold text-gray-400">Invoice Total</span>
            <div className="text-2xl font-black text-gray-900">
              PKR {displayBillTotal.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
        </div>
      </div>

      {editor.isOpen && <BillItemModal editor={editor} clientName={editedBill.clientName} />}
    </div>
  )
}

export default ViewBill
