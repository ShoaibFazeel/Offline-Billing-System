import { useEffect, useId, useState } from "react"

const inputClass = "w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"

export const panelButtonClass =
  "px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"

export function Section({ title, children }) {
  return (
    <section className="space-y-3 border-b border-slate-200 pb-5 mb-5 last:border-0 last:mb-0">
      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      {children}
    </section>
  )
}

/** children: gets the id that connects the input to its label */
function Field({ label, hint, children }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      {children(id)}
      {hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
    </div>
  )
}

/** Keeps what is being typed, such as an empty field or "1.", and passes on every valid number */
export function NumberField({ label, hint, value, onChange, min = 0, max = 2000, step = 0.5 }) {
  const [typed, setTyped] = useState(String(value))

  useEffect(() => {
    setTyped((current) => (Number(current) === value && current !== "" ? current : String(value)))
  }, [value])

  const handleChange = (event) => {
    setTyped(event.target.value)
    const number = event.target.value === "" ? NaN : Number(event.target.value)
    if (Number.isFinite(number) && number >= min && number <= max) onChange(number)
  }

  return (
    <Field label={label} hint={hint}>
      {(id) => <input id={id} type="number" className={inputClass} value={typed} min={min} max={max} step={step} onChange={handleChange} onBlur={() => setTyped(String(value))} />}
    </Field>
  )
}

export function TextInput({ label, value, onChange, ...props }) {
  return (
    <Field label={label}>
      {(id) => <input id={id} className={inputClass} value={value} onChange={(event) => onChange(event.target.value)} {...props} />}
    </Field>
  )
}

export function TextArea({ label, hint, value, onChange }) {
  return (
    <Field label={label} hint={hint}>
      {(id) => <textarea id={id} rows={3} className={inputClass} value={value} onChange={(event) => onChange(event.target.value)} />}
    </Field>
  )
}

/** options: [value, label] pairs */
export function SelectField({ label, hint, value, onChange, options }) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <select id={id} className={inputClass} value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map(([optionValue, optionLabel]) => (
            <option key={optionValue} value={optionValue}>{optionLabel}</option>
          ))}
        </select>
      )}
    </Field>
  )
}

export function CheckField({ label, hint, checked, onChange }) {
  return (
    <label className="flex items-start gap-2 text-sm text-slate-700">
      <input type="checkbox" className="mt-0.5 h-4 w-4" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {label}
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
    </label>
  )
}

export function ColorField({ label, value, onChange }) {
  return (
    <Field label={label}>
      {(id) => <input id={id} type="color" className="h-9 w-full border border-slate-300 rounded-lg bg-white p-1" value={value} onChange={(event) => onChange(event.target.value)} />}
    </Field>
  )
}
