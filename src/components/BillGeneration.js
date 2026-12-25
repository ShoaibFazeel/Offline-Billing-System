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
import { BillItemsCard, ChosenCard, FieldCard, FilerBadge, HeaderFigure, HeaderFigures, PersonField } from "./BillParts"
import Icon from "./Icon"
import { EmptyState, PageHeader, PageLayout } from "./PageParts"
import { ClientPicker } from "./SearchPicker"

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
      <PageHeader title="Generate New Bill" subtitle="Choose the client, then add the products">
        <HeaderFigures>
          <HeaderFigure label="Bill Subtotal">{formatMoney(billTotal)}</HeaderFigure>
        </HeaderFigures>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <FieldCard label="Select Client *">
          <ClientPicker
            clients={clients}
            onSelect={selectClient}
            inputRef={clientSearchRef}
          />
          <SelectedClient client={client} />
        </FieldCard>

        <FieldCard label="Bill Date *" htmlFor="billDate">
          <input
            type="date"
            id="billDate"
            value={billDate}
            onChange={(event) => setBillDate(event.target.value)}
            className="field"
          />
        </FieldCard>

        <FieldCard label="Field Officer *">
          <PersonField
            people={fieldOfficers}
            selected={fieldOfficer.selected}
            onSelect={fieldOfficer.select}
            onSearch={fieldOfficer.markTouched}
            placeholder="Search field officer by name or phone..."
          />
        </FieldCard>

        <FieldCard label="Salesman *">
          <PersonField
            people={salesmen}
            selected={salesman.selected}
            onSelect={salesman.select}
            onSearch={salesman.markTouched}
            placeholder="Search salesman by name or phone..."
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

      <section className="glass-card flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-sm text-ink-soft">Grand Total</div>
          <div className="text-3xl font-semibold tracking-tight tabular-nums">{formatMoney(billTotal)}</div>
        </div>
        <button onClick={saveBill} disabled={isSaving} title="Save and print bill (Ctrl+S)" className="pill-dark px-7 py-3.5 text-base">
          <Icon name="check" className="w-5 h-5" />
          {isSaving ? "Saving..." : "Save & Print Bill"}
          <kbd className="key">Ctrl+S</kbd>
        </button>
      </section>

      {editor.isOpen && <BillItemModal editor={editor} clientName={client?.clientName} />}
    </PageLayout>
  )
}

function SelectedClient({ client }) {
  if (!client) return <p className="mt-2 text-sm text-ink-soft">Please select a client to view prices and add products.</p>
  return (
    <ChosenCard name={client.clientName} details={[client.clientNumber, client.clientAddress]}>
      <FilerBadge client={client} />
    </ChosenCard>
  )
}

function NoItems({ onAdd }) {
  return (
    <EmptyState title="No products added to this bill yet" text="Search your products and add them with their quantity and rate.">
      <button type="button" onClick={onAdd} className="pill-dark">
        <Icon name="plus" className="w-4 h-4" />
        Add Product Now
      </button>
    </EmptyState>
  )
}
