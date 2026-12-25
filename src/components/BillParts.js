// The parts that the bill screens share
import { ClearListButton } from "./BillItemHelpers"
import Icon from "./Icon"
import { PersonPicker } from "./SearchPicker"

/** A figure in the blue bar at the top of a page */
export function HeaderFigure({ label, children }) {
  return (
    <div>
      <span className="text-xs uppercase tracking-wider text-blue-200 font-semibold block">{label}</span>
      {children}
    </div>
  )
}

export function HeaderFigures({ children }) {
  return (
    <div className="flex items-center gap-3 bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-xl border border-white/15">
      <Icon name="money" className="w-5 h-5 text-blue-300" />
      {children}
    </div>
  )
}

export function CancelledBadge() {
  return (
    <span className="px-2 py-0.5 bg-red-100 text-red-700 border border-red-200 text-[10px] font-extrabold uppercase rounded-md">
      Cancelled
    </span>
  )
}

export function FilerBadge({ client, showNtn = true, className }) {
  const colors = client.isFiler ? "bg-green-100 text-green-800 border-green-200" : "bg-amber-100 text-amber-800 border-amber-200"
  const filerText = showNtn ? `Filer (NTN: ${client.ntnNumber})` : "Filer"
  return (
    <span className={`inline-flex font-semibold py-0.5 rounded-full border ${colors} ${className}`}>
      {client.isFiler ? filerText : "Non-Filer"}
    </span>
  )
}

const PERSON_CARD_COLORS = {
  indigo: "bg-indigo-50/50 border-indigo-100",
  emerald: "bg-emerald-50/50 border-emerald-100",
}

/** Search box for a field officer or salesman, with the chosen one below it. color tells the two apart. */
export function PersonField({ selected, color, ...pickerProps }) {
  return (
    <>
      <PersonPicker color={color} {...pickerProps} />
      {selected && (
        <div className={`mt-2 p-3 border rounded-xl ${PERSON_CARD_COLORS[color]}`}>
          <div className="font-bold text-gray-900 text-sm">{selected.name}</div>
          {selected.phoneNumber && <div className="text-xs text-gray-600 mt-0.5">📞 {selected.phoneNumber}</div>}
        </div>
      )}
    </>
  )
}

/** A white card with an icon and a label above its field */
export function FieldCard({ icon, iconColor = "text-blue-600", label, htmlFor, isRequired, note, children }) {
  return (
    <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-5">
      <div className="flex items-center justify-between mb-3">
        <label className="text-gray-800 font-semibold text-sm flex items-center gap-2" htmlFor={htmlFor}>
          <Icon name={icon} className={`w-4 h-4 ${iconColor}`} />
          {label} {isRequired && <span className="text-red-500">*</span>}
        </label>
        {note && (
          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
            {note}
          </span>
        )}
      </div>
      {children}
    </div>
  )
}

const addButtonClass =
  "flex items-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold px-5 py-2.5 rounded-xl shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5 active:translate-y-0"

/** The card with the products of a bill. Leave out onAdd when the bill cannot be changed. */
export function BillItemsCard({ countText, itemCount, onAdd, onClear, addButtonRef, children }) {
  return (
    <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 mb-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-bold text-gray-900">Products in Bill</h2>
          <span className="px-3 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-full border border-blue-200">
            {countText}
          </span>
          {onAdd && <ClearListButton itemCount={itemCount} onClear={onClear} />}
        </div>
        {onAdd && (
          <button type="button" onClick={onAdd} ref={addButtonRef} title="Add Product to Bill (Ctrl+Shift+A)" className={addButtonClass}>
            <Icon name="plus" className="w-5 h-5" strokeWidth="2.5" />
            Add Product to Bill
            <kbd className="ml-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px]">Ctrl+Shift+A</kbd>
          </button>
        )}
      </div>
      {children}
    </div>
  )
}
