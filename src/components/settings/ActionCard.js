/** A card with buttons. actions is a list of { label, onClick, isMain }. isDanger is for deleting everything. */
export default function ActionCard({ title, text, actions, isDanger }) {
  return (
    <div className={`tile p-5 ${isDanger ? "ring-1 ring-inset ring-danger-line" : ""}`}>
      <h3 className={`font-semibold ${isDanger ? "text-danger-text" : ""}`}>{title}</h3>
      <p className="mb-4 mt-0.5 text-sm text-ink-soft">{text}</p>
      <div className="flex flex-wrap gap-2">
        {actions.map(({ label, onClick, isMain }) => (
          <button key={label} onClick={onClick} className={isMain ? (isDanger ? "pill-danger" : "pill-dark") : "pill-light"}>
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
