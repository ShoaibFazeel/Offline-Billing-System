import { useEffect, useId, useState } from "react"

const inputClass = "field px-3 py-1.5"

export const panelButtonClass = "pill-light whitespace-normal rounded-2xl px-3.5 py-1.5 leading-snug"

export function Section({ title, children }) {
  return (
    <section className="space-y-3 border-b border-ink/10 pb-5 mb-5 last:border-0 last:mb-0">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}

/** children: gets the id that connects the input to its label */
function Field({ label, hint, children }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-ink-soft mb-1">{label}</label>
      {children(id)}
      {hint && <p className="text-xs text-ink-soft mt-1">{hint}</p>}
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
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-0.5 h-4 w-4" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {label}
        {hint && <span className="block text-xs text-ink-soft">{hint}</span>}
      </span>
    </label>
  )
}

export function ColorField({ label, value, onChange }) {
  return (
    <Field label={label}>
      {(id) => <input id={id} type="color" className="h-9 w-full cursor-pointer rounded-xl border border-line bg-surface p-1" value={value} onChange={(event) => onChange(event.target.value)} />}
    </Field>
  )
}
