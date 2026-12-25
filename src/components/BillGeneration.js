import { useEffect, useRef, useState } from "react"
import toast from "react-hot-toast"
import { useNavigate } from "react-router-dom"
import { useBillFormData } from "../hooks/useBillFormData"
import { useBillItemEditor } from "../hooks/useBillItemEditor"
import { useBillShortcuts } from "../hooks/useBillShortcuts"
import { useRunOnce } from "../hooks/useRunOnce"
import { useUnsavedChanges } from "../hooks/useUnsavedChanges"
import { getSaveErrorMessage } from "../services/apiError"
import { calculateBillTotal, findSaveProblems, flattenBillItems } from "../services/billItems"
import configService from "../services/ConfigService"
import dataService from "../services/DataService"
import { formatMoney } from "../services/money"
import BillItemModal from "./BillItemModal"
import BillItemsTable from "./BillItemsTable"
import { BillItemsCard, FieldCard, FilerBadge, HeaderFigure, HeaderFigures, PersonField } from "./BillParts"
import Icon from "./Icon"
import { PageHeader, PageLayout } from "./PageParts"
import { ClientPicker } from "./SearchPicker"

const inputClass = "w-full pl-3 pr-4 py-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 text-sm transition-all"

/** Someone chosen from people. Until the user chooses, the one with defaultId. */
function usePersonChoice(people, defaultId) {
  const [chosen, setChosen] = useState(null)
  const [isTouched, setIsTouched] = useState(false)
  const [suggested, setSuggested] = useState(null)

  // Kept once found: typing in the search box must not clear the person who is already shown
  useEffect(() => {
    if (isTouched) return
    const person = people.find((candidate) => candidate._id === defaultId)
    if (person) setSuggested(person)
  }, [people, defaultId, isTouched])

  return { selected: chosen || suggested, select: setChosen, markTouched: () => setIsTouched(true) }
}

function useLatestBill() {
  const [latestBill, setLatestBill] = useState(null)

  useEffect(() => {
    window.api
      .getLatestBill()
      .then(setLatestBill)
      .catch((error) => console.error("Failed to load the last bill:", error))
  }, [])

  return latestBill
}

export default function BillGeneration() {
  const navigate = useNavigate()
  const { clients, products, fieldOfficers, salesmen } = useBillFormData()

  // The officer and salesman start out the same as on the last bill
  const latestBill = useLatestBill()
  const fieldOfficer = usePersonChoice(fieldOfficers, latestBill?.fieldOfficerId)
  const salesman = usePersonChoice(salesmen, latestBill?.salesmanId)

  const [client, setClient] = useState(null)
  const [billDate, setBillDate] = useState(configService.getTodayIsoDate())
  const [billItems, setBillItems] = useState([])
  const [isSaving, runOnce] = useRunOnce()
  const billTotal = calculateBillTotal(billItems)

  const clientSearchRef = useRef(null)
  const addProductButtonRef = useRef(null)

  const editor = useBillItemEditor({
    items: billItems,
    onItemsChange: setBillItems,
    products,
    clientId: client?._id,
    returnFocusRef: addProductButtonRef,
  })

  useUnsavedChanges(billItems.length > 0)

  useEffect(() => {
    clientSearchRef.current?.focus()
  }, [])

  const selectClient = (newClient) => {
    setClient(newClient)
    editor.offerClientPrices(newClient)
  }

  const openProductWindow = () => {
    if (!client) toast.error("Please select a client first")
    editor.open()
  }

  const findProblems = (items) => {
    if (!client) return ["Please select a client"]
    if (!fieldOfficer.selected) return ["Please select a field officer"]
    if (!salesman.selected) return ["Please select a salesman"]
    return findSaveProblems({ clientId: client._id, billDate, items }, products)
  }

  const saveBill = () =>
    runOnce(async () => {
      const items = flattenBillItems(billItems)
      const problems = findProblems(items)
      if (problems.length > 0) {
        problems.forEach((problem) => toast.error(problem))
        return
      }

      try {
        const savedBill = await window.api.addBill({
          clientId: client._id,
          clientName: client.clientName,
          clientAddress: client.clientAddress,
          fieldOfficerId: fieldOfficer.selected._id,
          fieldOfficerName: fieldOfficer.selected.name,
          salesmanId: salesman.selected._id,
          salesmanName: salesman.selected.name,
          billDate,
          items,
          totalAmount: billTotal,
        })
        dataService.markBillsChanged()
        toast.success("Bill saved successfully")
        navigate(`/bill/${savedBill._id}`)
        return true
      } catch (error) {
        console.error("Error saving bill:", error)
        toast.error(getSaveErrorMessage(error, "Failed to save bill"))
      }
    })

  useBillShortcuts({ editor, openProductWindow, save: saveBill })

  return (
    <PageLayout>
      <PageHeader icon="document" title="Generate New Bill" subtitle="Fill in bill details and add items via interactive modal">
        <HeaderFigures>
          <HeaderFigure label="Bill Subtotal">
            <span className="text-xl font-bold tracking-tight text-white">{formatMoney(billTotal)}</span>
          </HeaderFigure>
        </HeaderFigures>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <FieldCard icon="person" label="Select Client" isRequired note={client && "Selected"}>
          <ClientPicker
            clients={clients}
            onSelect={selectClient}
            inputRef={clientSearchRef}
            inputClassName={`${inputClass} focus:ring-blue-500 focus:border-blue-500`}
          />
          <SelectedClient client={client} />
        </FieldCard>

        <FieldCard icon="calendar" label="Bill Date" htmlFor="billDate" isRequired>
          <input
            type="date"
            id="billDate"
            value={billDate}
            onChange={(event) => setBillDate(event.target.value)}
            className={`${inputClass} focus:ring-blue-500 focus:border-blue-500`}
          />
        </FieldCard>

        <FieldCard icon="briefcase" iconColor="text-indigo-600" label="Field Officer" isRequired>
          <PersonField
            people={fieldOfficers}
            selected={fieldOfficer.selected}
            onSelect={fieldOfficer.select}
            onSearch={fieldOfficer.markTouched}
            placeholder="Search field officer by name or phone..."
            inputClassName={`${inputClass} focus:ring-indigo-500 focus:border-indigo-500`}
            color="indigo"
          />
        </FieldCard>

        <FieldCard icon="team" iconColor="text-emerald-600" label="Salesman" isRequired>
          <PersonField
            people={salesmen}
            selected={salesman.selected}
            onSelect={salesman.select}
            onSearch={salesman.markTouched}
            placeholder="Search salesman by name or phone..."
            inputClassName={`${inputClass} focus:ring-emerald-500 focus:border-emerald-500`}
            color="emerald"
          />
        </FieldCard>
      </div>

      <BillItemsCard
        countText={`${billItems.length} ${billItems.length === 1 ? "item" : "items"}`}
        itemCount={billItems.length}
        onAdd={openProductWindow}
        onClear={editor.clearItems}
        addButtonRef={addProductButtonRef}
      >
        {billItems.length > 0 ? (
          <BillItemsTable items={billItems} onEdit={editor.editItem} onRemove={editor.removeItem} />
        ) : (
          <NoItems onAdd={openProductWindow} />
        )}
      </BillItemsCard>

      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 flex flex-col sm:flex-row justify-between items-center gap-4">
        <div>
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Grand Total</span>
          <div className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight mt-0.5">{formatMoney(billTotal)}</div>
        </div>
        <button
          onClick={saveBill}
          disabled={isSaving}
          title="Save and print bill (Ctrl+S)"
          className="disabled:opacity-60 disabled:cursor-not-allowed w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-green-700 hover:from-emerald-700 hover:to-green-800 text-white font-bold text-base px-8 py-3.5 rounded-xl shadow-lg hover:shadow-xl transition-all transform hover:-translate-y-0.5 active:translate-y-0"
        >
          <Icon name="check" className="w-5 h-5" strokeWidth="2.5" />
          {isSaving ? "Saving..." : "Save & Print Bill"}
          <kbd className="rounded bg-white/15 px-1.5 py-0.5 text-[10px]">Ctrl+S</kbd>
        </button>
      </div>

      {editor.isOpen && <BillItemModal editor={editor} clientName={client?.clientName} />}
    </PageLayout>
  )
}

function SelectedClient({ client }) {
  if (!client) {
    return (
      <p className="text-xs text-gray-400 mt-2 flex items-center gap-1">
        <Icon name="warning" className="w-3.5 h-3.5 text-amber-500" />
        Please select a client to view prices & add products.
      </p>
    )
  }
  return (
    <div className="mt-3 p-3.5 bg-gradient-to-br from-blue-50/60 to-slate-50 border border-blue-100 rounded-xl">
      <div className="font-bold text-gray-900 text-base">{client.clientName}</div>
      <div className="text-xs text-gray-600 mt-1 flex flex-wrap gap-x-4 gap-y-1">
        <span><strong>Phone:</strong> {client.clientNumber}</span>
        <span><strong>Address:</strong> {client.clientAddress}</span>
      </div>
      <div className="mt-2">
        <FilerBadge client={client} className="text-xs px-2.5" />
      </div>
    </div>
  )
}

function NoItems({ onAdd }) {
  return (
    <div className="py-12 px-4 text-center bg-slate-50/70 border-2 border-dashed border-gray-200 rounded-2xl">
      <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-3">
        <Icon name="bag" className="w-8 h-8" strokeWidth="1.5" />
      </div>
      <h3 className="text-base font-bold text-gray-800">No products added to this bill yet</h3>
      <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
        Click the button below to launch the modal and start adding products to your bill.
      </p>
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm px-4 py-2.5 rounded-xl shadow-md transition-all"
      >
        <Icon name="plus" className="w-4 h-4" />
        Add Product Now
      </button>
    </div>
  )
}
