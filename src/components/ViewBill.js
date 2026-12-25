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
import { BillItemsCard, CancelledBadge, ChosenCard, FilerBadge, HeaderFigure, HeaderFigures, PersonField } from "./BillParts"
import CancelInvoiceButton from "./CancelInvoiceButton"
import Icon from "./Icon"
import { CardHeader, EmptyState, PageLayout, Spinner } from "./PageParts"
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

  const goBack = async () => {
    if (!(await confirmLeaving())) return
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
        <div className="mb-4 rounded-2xl border border-danger-line bg-danger-soft px-5 py-4 text-sm font-semibold text-danger-text">
          This invoice was cancelled. Its stock was returned and it is not counted in sales.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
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
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-4">
          <div>
            {isEditing && (
              <button type="button" onClick={openProductWindow} className="pill-light">
                <Icon name="plus" className="w-4 h-4" />
                Add Another Item
              </button>
            )}
          </div>
          <div className="text-right">
            <div className="text-sm text-ink-soft">Invoice Total</div>
            <div className="text-2xl font-semibold tracking-tight tabular-nums">{formatMoney(total)}</div>
          </div>
        </div>
      </BillItemsCard>

      {!isEditing && activity.length > 0 && (
        <section className="glass-card">
          <CardHeader title="History" />
          <ActivityList entries={activity} />
        </section>
      )}

      {editor.isOpen && <BillItemModal editor={editor} clientName={editedBill.clientName} />}
    </PageLayout>
  )
}

function BillNotFound() {
  const navigate = useNavigate()
  return (
    <PageLayout>
      <section className="glass-card">
        <EmptyState title="Bill Not Found" text="The requested bill does not exist or was deleted.">
          <button onClick={() => navigate("/bills")} className="pill-dark">Return to Bill History</button>
        </EmptyState>
      </section>
    </PageLayout>
  )
}

/** The invoice number, the total and, as children, the buttons */
function BillHeader({ bill, total, isEditing, onBack, children }) {
  return (
    <header className="mb-5 px-1">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="flex items-center gap-3">
          <button onClick={onBack} title="Back to History" aria-label="Back to History" className="icon-button bg-surface/60">
            <Icon name="arrow-left" className="w-5 h-5" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-3xl font-semibold tracking-tight">Bill #{getInvoiceNumber(bill)}</h1>
              {isEditing && <span className="badge-amber">Editing</span>}
              {bill.isCancelled && <CancelledBadge />}
            </div>
            <p className="mt-1 text-ink-soft">Issued on {configService.formatDate(bill.billDate)}</p>
          </div>
        </div>
        <HeaderFigures>
          <HeaderFigure label="Bill Total">{formatMoney(total)}</HeaderFigure>
        </HeaderFigures>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">{children}</div>
    </header>
  )
}

function ViewButtons({ bill, products, showDiscountAsAmount, onToggleDiscount, onEdit, onCancelled }) {
  const { can } = useSession()
  const createPdfBytes = () => createInvoicePdf(bill, { products, showDiscountAsAmount })

  return (
    <>
      <button onClick={() => openPdf(createPdfBytes)} className="pill-dark">
        <Icon name="printer" className="w-4 h-4" />
        Print PDF
      </button>
      <button onClick={() => downloadPdf(createPdfBytes, getInvoiceFileName(bill))} className="pill-light">
        <Icon name="download" className="w-4 h-4" />
        Download PDF
      </button>
      {!bill.isCancelled && can("bills", "write") && (
        <button onClick={onEdit} className="pill-light">
          <Icon name="edit" className="w-4 h-4" />
          Edit Bill
        </button>
      )}
      <button onClick={onToggleDiscount} className="pill-light" title="Toggle discount column view">
        Show Disc as: {showDiscountAsAmount ? "Amount" : "%"}
      </button>
      <CancelInvoiceButton bill={bill} look="header" onCancelled={onCancelled} />
    </>
  )
}

function EditButtons({ isSaving, onSave, onDiscard }) {
  return (
    <>
      <button onClick={onSave} disabled={isSaving} className="pill-dark">
        <Icon name="check" className="w-4 h-4" />
        {isSaving ? "Saving..." : "Save Changes"}
      </button>
      <button onClick={onDiscard} disabled={isSaving} className="pill-light">Discard Changes</button>
    </>
  )
}

function PartyLayout({ children }) {
  return (
    <section className="glass-card">
      <CardHeader title="Party Information" />
      {children}
    </section>
  )
}

function PartyCard({ bill, client }) {
  return (
    <PartyLayout>
      <div className="text-lg font-semibold">{bill.clientName}</div>
      {client && (
        <>
          <p className="mb-3 mt-0.5 text-sm text-ink-soft">{[client.clientNumber, client.clientAddress].filter(Boolean).join(", ")}</p>
          <FilerBadge client={client} />
        </>
      )}
    </PartyLayout>
  )
}

function PartyForm({ bill, clients, onSelect }) {
  return (
    <PartyLayout>
      <ClientPicker clients={clients} onSelect={onSelect} placeholder="Search client by name or phone..." />
      {bill.clientId && <ChosenCard name={bill.clientName} details={[bill.clientAddress || "No address"]} />}
    </PartyLayout>
  )
}

function DetailsLayout({ date, fieldOfficer, salesman }) {
  return (
    <section className="glass-card">
      <CardHeader title="Invoice Details" />
      <div className="mb-4">
        <h3 className="field-label">Invoice Date</h3>
        {date}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <h3 className="field-label">Field Officer</h3>
          {fieldOfficer}
        </div>
        <div>
          <h3 className="field-label">Salesman</h3>
          {salesman}
        </div>
      </div>
    </section>
  )
}

function DetailsCard({ bill, fieldOfficers, salesmen }) {
  const getName = (person, savedName) => person?.name || savedName || "Not specified"
  return (
    <DetailsLayout
      date={configService.formatDate(bill.billDate)}
      fieldOfficer={getName(findById(fieldOfficers, bill.fieldOfficerId), bill.fieldOfficerName)}
      salesman={getName(findById(salesmen, bill.salesmanId), bill.salesmanName)}
    />
  )
}

function DetailsForm({ bill, fieldOfficers, salesmen, onChange }) {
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
          className="field"
        />
      }
      fieldOfficer={
        <PersonField
          people={fieldOfficers}
          selected={getSelected(fieldOfficers, bill.fieldOfficerId, bill.fieldOfficerName, "Selected officer")}
          onSelect={(person) => onChange({ fieldOfficerId: person._id, fieldOfficerName: person.name })}
          placeholder="Search officer..."
        />
      }
      salesman={
        <PersonField
          people={salesmen}
          selected={getSelected(salesmen, bill.salesmanId, bill.salesmanName, "Selected salesman")}
          onSelect={(person) => onChange({ salesmanId: person._id, salesmanName: person.name })}
          placeholder="Search salesman..."
        />
      }
    />
  )
}
