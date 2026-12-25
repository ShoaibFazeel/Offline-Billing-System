import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import { useNavigate, useParams } from "react-router-dom"
import { useBillFormData } from "../hooks/useBillFormData"
import { useBillItemEditor } from "../hooks/useBillItemEditor"
import { useBillShortcuts } from "../hooks/useBillShortcuts"
import { useRunOnce } from "../hooks/useRunOnce"
import { useSession } from "../hooks/useSession"
import { confirmLeaving, useUnsavedChanges } from "../hooks/useUnsavedChanges"
import { createInvoicePdf, downloadPdf, getInvoiceFileName, openPdf } from "../printing/pdf"
import { getSaveErrorMessage } from "../services/apiError"
import { calculateBillTotal, findSaveProblems, flattenBillItems, getInvoiceNumber, groupBillItems } from "../services/billItems"
import configService from "../services/ConfigService"
import dataService from "../services/DataService"
import { formatMoney } from "../services/money"
import storageService from "../services/StorageService"
import { ActivityList } from "./ActivityLog"
import BillItemModal from "./BillItemModal"
import BillItemsTable from "./BillItemsTable"
import { BillItemsCard, FilerBadge, PersonField } from "./BillParts"
import CancelInvoiceButton from "./CancelInvoiceButton"
import Icon from "./Icon"
import { PageLayout, Spinner } from "./PageParts"
import { ClientPicker } from "./SearchPicker"

const SOURCE_PAGE_ROUTES = { dashboard: "/", reports: "/reports" }

const findById = (records, id) => records.find((record) => String(record._id) === String(id))

export default function ViewBill() {
  const { id } = useParams()
  const navigate = useNavigate()
  const formData = useBillFormData()

  const [bill, setBill] = useState(null)
  const [activity, setActivity] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [editedBill, setEditedBill] = useState(null) // items grouped with their bonus items
  const [isEditing, setIsEditing] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)
  const [showDiscountAsAmount, setShowDiscountAsAmount] = useState(true)
  const [isSaving, runOnce] = useRunOnce()
  useUnsavedChanges(isEditing && hasChanges)

  const changeBill = (changes) => {
    setHasChanges(true)
    setEditedBill((current) => ({ ...current, ...changes }))
  }

  const editor = useBillItemEditor({
    items: editedBill?.items || [],
    onItemsChange: (items) => changeBill({ items }),
    products: formData.products,
    clientId: editedBill?.clientId,
    excludeBillId: editedBill?._id,
  })

  const fetchBill = async () => {
    try {
      const data = await window.api.getBill(id)
      setBill(data)
      setEditedBill(data && { ...data, items: groupBillItems(data.items) })
      setHasChanges(false)
      setActivity(data ? await window.api.getBillActivity(data._id) : [])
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
      const items = flattenBillItems(editedBill.items)
      const problems = findSaveProblems({ ...editedBill, items }, formData.products, bill.items)
      if (problems.length > 0) {
        problems.forEach((problem) => toast.error(problem))
        return
      }

      try {
        await window.api.updateBill({ ...editedBill, items, totalAmount: calculateBillTotal(items) })
        dataService.markBillsChanged()
        toast.success("Bill updated successfully")
        await fetchBill()
        setIsEditing(false)
      } catch (error) {
        console.error("Error updating bill:", error)
        toast.error(getSaveErrorMessage(error, "Failed to update bill"))
      }
    })

  const discardChanges = () => {
    setIsEditing(false)
    fetchBill()
  }

  const goBack = () => {
    if (!confirmLeaving()) return
    const sourcePage = storageService.getLocalItem("billSourcePage")
    storageService.removeLocalItem("billSourcePage")
    navigate(SOURCE_PAGE_ROUTES[sourcePage] || "/bills")
  }

  useBillShortcuts({ isActive: isEditing, editor, openProductWindow, save: saveBill })

  if (isLoading) return <Spinner text="Loading invoice details..." />
  if (!bill) return <BillNotFound />

  const items = isEditing ? editedBill.items : bill.items
  const total = isEditing ? calculateBillTotal(items) : bill.totalAmount

  return (
    <PageLayout>
      <BillHeader bill={bill} total={total} isEditing={isEditing} onBack={goBack}>
        {isEditing ? (
          <EditButtons isSaving={isSaving} onSave={saveBill} onDiscard={discardChanges} />
        ) : (
          <ViewButtons
            bill={bill}
            products={formData.products}
            showDiscountAsAmount={showDiscountAsAmount}
            onToggleDiscount={() => setShowDiscountAsAmount(!showDiscountAsAmount)}
            onEdit={() => setIsEditing(true)}
            onCancelled={fetchBill}
          />
        )}
      </BillHeader>

      {bill.isCancelled && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">
          This invoice was cancelled. Its stock was returned and it is not counted in sales.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {isEditing ? (
          <>
            <PartyForm
              bill={editedBill}
              clients={formData.clients}
              onSelect={(client) => {
                changeBill({ clientId: client._id, clientName: client.clientName, clientAddress: client.clientAddress })
                editor.offerClientPrices(client)
              }}
            />
            <DetailsForm bill={editedBill} fieldOfficers={formData.fieldOfficers} salesmen={formData.salesmen} onChange={changeBill} />
          </>
        ) : (
          <>
            <PartyCard bill={bill} client={findById(formData.clients, bill.clientId)} />
            <DetailsCard bill={bill} fieldOfficers={formData.fieldOfficers} salesmen={formData.salesmen} />
          </>
        )}
      </div>

      <BillItemsCard
        countText={`${items.length} ${items.length === 1 ? "product" : "products"}`}
        itemCount={items.length}
        onAdd={isEditing ? openProductWindow : undefined}
        onClear={editor.clearItems}
      >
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
                <Icon name="plus" className="w-4 h-4" />
                Add Another Item
              </button>
            )}
          </div>
          <div className="text-right">
            <span className="text-xs uppercase font-bold text-gray-400">Invoice Total</span>
            <div className="text-2xl font-black text-gray-900">{formatMoney(total)}</div>
          </div>
        </div>
      </BillItemsCard>

      {!isEditing && activity.length > 0 && (
        <div className="mt-6 bg-white rounded-2xl shadow-md border border-slate-200/80 p-5">
          <h2 className="font-bold text-gray-800 text-sm mb-1">History</h2>
          <ActivityList entries={activity} />
        </div>
      )}

      {editor.isOpen && <BillItemModal editor={editor} clientName={editedBill.clientName} />}
    </PageLayout>
  )
}

function BillNotFound() {
  const navigate = useNavigate()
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

const statusClass = "px-2.5 py-0.5 font-black text-xs uppercase rounded-full shadow-sm"

/** The blue bar with the invoice number, the total and, as children, the buttons */
function BillHeader({ bill, total, isEditing, onBack, children }) {
  return (
    <div className="mb-6 bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 rounded-2xl shadow-xl p-6 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          className="p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl backdrop-blur-md border border-white/15 transition-all"
          title="Back to History"
        >
          <Icon name="arrow-left" className="w-5 h-5" strokeWidth="2.5" />
        </button>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Bill #{getInvoiceNumber(bill)}</h1>
            {isEditing && <span className={`${statusClass} bg-amber-400 text-amber-950`}>EDIT MODE</span>}
            {bill.isCancelled && <span className={`${statusClass} bg-red-500 text-white`}>Cancelled</span>}
          </div>
          <p className="text-blue-200 text-sm mt-0.5">Issued on: {configService.formatDate(bill.billDate)}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-between md:justify-end">
        <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/15">
          <span className="text-xs uppercase tracking-wider text-blue-200 font-semibold">Bill Total:</span>
          <span className="text-lg font-extrabold text-white">{formatMoney(total)}</span>
        </div>
        <div className="flex items-center gap-2">{children}</div>
      </div>
    </div>
  )
}

const pdfButtonClass = "text-white font-bold px-3.5 py-2 rounded-xl text-xs shadow-md transition-all flex items-center gap-1"

function ViewButtons({ bill, products, showDiscountAsAmount, onToggleDiscount, onEdit, onCancelled }) {
  const { can } = useSession()
  const createPdfBytes = () => createInvoicePdf(bill, { products, showDiscountAsAmount })

  return (
    <>
      <button
        onClick={onToggleDiscount}
        className="bg-white/10 hover:bg-white/20 text-white px-3 py-2 rounded-xl text-xs font-semibold backdrop-blur-md border border-white/15 transition-all"
        title="Toggle discount column view"
      >
        Show Disc as: <strong>{showDiscountAsAmount ? "Amount" : "%"}</strong>
      </button>
      {!bill.isCancelled && can("bills", "write") && (
        <button
          onClick={onEdit}
          className="bg-blue-500 hover:bg-blue-600 text-white font-bold px-4 py-2 rounded-xl text-xs shadow-md transition-all flex items-center gap-1.5"
        >
          <Icon name="edit" className="w-4 h-4" />
          Edit Bill
        </button>
      )}
      <button
        onClick={() => downloadPdf(createPdfBytes, getInvoiceFileName(bill))}
        className={`${pdfButtonClass} bg-purple-600 hover:bg-purple-700`}
      >
        Download PDF
      </button>
      <button onClick={() => openPdf(createPdfBytes)} className={`${pdfButtonClass} bg-indigo-600 hover:bg-indigo-700`}>
        Print PDF
      </button>
      <CancelInvoiceButton bill={bill} look="header" onCancelled={onCancelled} />
    </>
  )
}

function EditButtons({ isSaving, onSave, onDiscard }) {
  return (
    <>
      <button
        onClick={onSave}
        disabled={isSaving}
        className="disabled:opacity-60 disabled:cursor-not-allowed bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold px-5 py-2 rounded-xl text-xs shadow-lg transition-all flex items-center gap-1.5"
      >
        <Icon name="check" className="w-4 h-4" strokeWidth="2.5" />
        {isSaving ? "Saving..." : "Save Changes"}
      </button>
      <button
        onClick={onDiscard}
        disabled={isSaving}
        className="bg-white/20 hover:bg-white/30 text-white font-bold px-4 py-2 rounded-xl text-xs backdrop-blur-md transition-all"
      >
        Discard Changes
      </button>
    </>
  )
}

function PartyLayout({ children }) {
  return (
    <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-5">
      <h2 className="text-gray-800 font-semibold text-sm mb-3 flex items-center gap-2">
        <Icon name="person" className="w-4 h-4 text-blue-600" />
        Party Information
      </h2>
      {children}
    </div>
  )
}

function PartyCard({ bill, client }) {
  return (
    <PartyLayout>
      <div className="p-3.5 bg-slate-50 border border-slate-100 rounded-xl">
        <div className="font-bold text-gray-900 text-base">{bill.clientName}</div>
        {client && (
          <div className="text-xs text-gray-600 mt-1.5 space-y-1">
            <div>📞 <strong>Phone:</strong> {client.clientNumber}</div>
            <div>📍 <strong>Address:</strong> {client.clientAddress}</div>
            <div>
              <FilerBadge client={client} className="text-[11px] px-2 mt-1" />
            </div>
          </div>
        )}
      </div>
    </PartyLayout>
  )
}

function PartyForm({ bill, clients, onSelect }) {
  return (
    <PartyLayout>
      <ClientPicker
        clients={clients}
        onSelect={onSelect}
        placeholder="Search client by name or phone..."
        inputClassName="w-full pl-3 pr-4 py-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 text-sm"
      />
      {bill.clientId && (
        <div className="mt-3 p-3 bg-blue-50/60 border border-blue-100 rounded-xl">
          <div className="font-bold text-gray-900 text-base">{bill.clientName}</div>
          <div className="text-xs text-gray-600 mt-1">Address: {bill.clientAddress || "N/A"}</div>
        </div>
      )}
    </PartyLayout>
  )
}

function DetailsLayout({ date, fieldOfficer, salesman }) {
  const labelClass = "block text-gray-700 text-xs font-bold uppercase tracking-wider mb-1"
  return (
    <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-5 space-y-4">
      <div>
        <h2 className="text-gray-800 font-semibold text-sm mb-2 flex items-center gap-2">
          <Icon name="calendar" className="w-4 h-4 text-blue-600" />
          Invoice Date
        </h2>
        {date}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <h3 className={labelClass}>Field Officer</h3>
          {fieldOfficer}
        </div>
        <div>
          <h3 className={labelClass}>Salesman</h3>
          {salesman}
        </div>
      </div>
    </div>
  )
}

function DetailsCard({ bill, fieldOfficers, salesmen }) {
  const boxClass = "p-2.5 bg-slate-50 border border-slate-100 rounded-xl font-semibold text-gray-800"
  const renderPerson = (person, savedName) => (
    <div className={`${boxClass} text-xs`}>{person?.name || savedName || "Not specified"}</div>
  )
  return (
    <DetailsLayout
      date={<div className={`${boxClass} text-sm`}>{configService.formatDate(bill.billDate)}</div>}
      fieldOfficer={renderPerson(findById(fieldOfficers, bill.fieldOfficerId), bill.fieldOfficerName)}
      salesman={renderPerson(findById(salesmen, bill.salesmanId), bill.salesmanName)}
    />
  )
}

function DetailsForm({ bill, fieldOfficers, salesmen, onChange }) {
  const pickerProps = {
    inputClassName: "w-full p-2 bg-slate-50 border border-gray-300 rounded-xl text-xs",
    listClassName: "mt-1 rounded-xl max-h-48",
    itemClassName: "p-2",
  }
  // Someone who was deleted is still known by the name on the bill
  const getSelected = (people, id, savedName, fallbackName) =>
    id || savedName ? findById(people, id) || { name: savedName || fallbackName } : null

  return (
    <DetailsLayout
      date={
        <input
          type="date"
          value={configService.formatIsoDate(bill.billDate)}
          onChange={(event) => onChange({ billDate: event.target.value })}
          className="w-full p-2.5 bg-slate-50 border border-gray-300 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500"
        />
      }
      fieldOfficer={
        <PersonField
          people={fieldOfficers}
          selected={getSelected(fieldOfficers, bill.fieldOfficerId, bill.fieldOfficerName, "Selected officer")}
          onSelect={(person) => onChange({ fieldOfficerId: person._id, fieldOfficerName: person.name })}
          placeholder="Search officer..."
          color="indigo"
          {...pickerProps}
        />
      }
      salesman={
        <PersonField
          people={salesmen}
          selected={getSelected(salesmen, bill.salesmanId, bill.salesmanName, "Selected salesman")}
          onSelect={(person) => onChange({ salesmanId: person._id, salesmanName: person.name })}
          placeholder="Search salesman..."
          color="emerald"
          {...pickerProps}
        />
      }
    />
  )
}
