/** Fields call onChange with the new value, not with the event */
function Field({ id, label, isOptional, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
        {isOptional && <span className="font-normal text-ink-soft"> (optional)</span>}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-ink-soft">{hint}</p>}
    </div>
  )
}

export function TextField({ id, label, isOptional, hint, onChange, ...inputProps }) {
  return (
    <Field id={id} label={label} isOptional={isOptional} hint={hint}>
      <input id={id} onChange={(event) => onChange(event.target.value)} className="field" {...inputProps} />
    </Field>
  )
}

export function TextAreaField({ id, label, onChange, ...inputProps }) {
  return (
    <Field id={id} label={label}>
      <textarea id={id} onChange={(event) => onChange(event.target.value)} className="field" rows="3" {...inputProps} />
    </Field>
  )
}

/** options is a list of { value, label } */
export function SelectField({ id, label, hint, options, onChange, ...selectProps }) {
  return (
    <Field id={id} label={label} hint={hint}>
      <select id={id} onChange={(event) => onChange(event.target.value)} className="field" {...selectProps}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </Field>
  )
}

export function CheckboxField({ label, checked, onChange }) {
  return (
    <label className="tile flex cursor-pointer items-center gap-3 text-sm font-semibold transition-colors hover:bg-surface">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4" />
      {label}
    </label>
  )
}
