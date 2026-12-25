export const primaryButtonClass =
  "bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold py-2.5 px-6 rounded-xl shadow-md transition-all text-sm"

const labelClass = "block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5"
const inputClass =
  "w-full p-2.5 bg-slate-50 border border-gray-300 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500"

/** Fields call onChange with the new value, not with the event */
function Field({ id, label, isOptional, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
        {isOptional && <span className="normal-case font-medium text-gray-400"> (optional)</span>}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-gray-500">{hint}</p>}
    </div>
  )
}

export function TextField({ id, label, isOptional, hint, onChange, ...inputProps }) {
  return (
    <Field id={id} label={label} isOptional={isOptional} hint={hint}>
      <input id={id} onChange={(event) => onChange(event.target.value)} className={inputClass} {...inputProps} />
    </Field>
  )
}

export function TextAreaField({ id, label, onChange, ...inputProps }) {
  return (
    <Field id={id} label={label}>
      <textarea id={id} onChange={(event) => onChange(event.target.value)} className={inputClass} rows="3" {...inputProps} />
    </Field>
  )
}

/** options is a list of { value, label } */
export function SelectField({ id, label, hint, options, onChange, ...selectProps }) {
  return (
    <Field id={id} label={label} hint={hint}>
      <select id={id} onChange={(event) => onChange(event.target.value)} className={inputClass} {...selectProps}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </Field>
  )
}

export function CheckboxField({ label, checked, onChange }) {
  return (
    <div className="pt-2">
      <label className="flex items-center gap-2 cursor-pointer bg-slate-50 p-3 rounded-xl border border-gray-200">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
        />
        <span className="text-gray-800 text-xs font-bold">{label}</span>
      </label>
    </div>
  )
}
