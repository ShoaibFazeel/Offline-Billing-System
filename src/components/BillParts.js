// The parts that the bill screens share
import { ClearListButton } from "./BillItemHelpers"
import Icon from "./Icon"
import { PersonPicker } from "./SearchPicker"

/** A figure at the right side of the page title */
export function HeaderFigure({ label, children }) {
  return (
    <div>
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="text-xl font-semibold tracking-tight tabular-nums">{children}</dd>
    </div>
  )
}

export function HeaderFigures({ children }) {
  return <dl className="flex flex-wrap gap-x-8 gap-y-2">{children}</dl>
}

export const CancelledBadge = () => <span className="badge-red">Cancelled</span>

export function FilerBadge({ client, showNtn = true }) {
  if (!client.isFiler) return <span className="badge-amber">Non-Filer</span>
  return <span className="badge-teal">{showNtn ? `Filer (NTN: ${client.ntnNumber})` : "Filer"}</span>
}

/** Someone who was chosen from a search box: details are the lines below the name */
export function ChosenCard({ name, details = [], children }) {
  return (
    <div className="tile mt-2 text-sm">
      <div className="font-semibold">{name}</div>
      {details.filter(Boolean).map((detail) => (
        <div key={detail} className="mt-0.5 text-ink-soft">{detail}</div>
      ))}
      {children && <div className="mt-2">{children}</div>}
    </div>
  )
}

/** Search box for a field officer or salesman, with the chosen one below it */
export function PersonField({ selected, ...pickerProps }) {
  return (
    <>
      <PersonPicker {...pickerProps} />
      {selected && <ChosenCard name={selected.name} details={[selected.phoneNumber]} />}
    </>
  )
}

/** A card with a label above its field */
export function FieldCard({ label, htmlFor, children }) {
  return (
    <div className="glass-card">
      <label className="field-label" htmlFor={htmlFor}>{label}</label>
      {children}
    </div>
  )
}

/** The card with the products of a bill. Leave out onAdd when the bill cannot be changed. */
export function BillItemsCard({ countText, itemCount, onAdd, onClear, addButtonRef, children }) {
  return (
    <section className="glass-card mb-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-lg font-semibold tracking-tight">Products in Bill</h2>
          <span className="badge">{countText}</span>
          {onAdd && <ClearListButton itemCount={itemCount} onClear={onClear} />}
        </div>
        {onAdd && (
          <button type="button" onClick={onAdd} ref={addButtonRef} title="Add Product to Bill (Ctrl+Shift+A)" className="pill-light">
            <Icon name="plus" className="w-4 h-4" />
            Add Product to Bill
            <kbd className="key">Ctrl+Shift+A</kbd>
          </button>
        )}
      </div>
      {children}
    </section>
  )
}
