const LOOKS = {
  amber: {
    card: "bg-amber-50 border-amber-200",
    title: "text-amber-900",
    text: "text-amber-700",
    button: "bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300",
  },
  blue: {
    card: "bg-blue-50 border-blue-200",
    title: "text-blue-900",
    text: "text-blue-700",
    button: "bg-blue-100 hover:bg-blue-200 text-blue-900 border border-blue-300",
    mainButton: "bg-blue-600 hover:bg-blue-700 text-white shadow-md",
  },
  emerald: {
    card: "bg-emerald-50 border-emerald-200",
    title: "text-emerald-900",
    text: "text-emerald-700",
    button: "bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300",
    mainButton: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-md",
  },
  slate: {
    card: "bg-slate-50 border-slate-200",
    title: "text-slate-900",
    text: "text-slate-600",
    button: "bg-slate-200 hover:bg-slate-300 text-slate-900",
  },
  red: {
    card: "bg-red-50 border-red-200",
    title: "text-red-900",
    text: "text-red-600",
    mainButton: "bg-red-600 hover:bg-red-700 text-white shadow-md",
  },
}

/** A coloured card with buttons. actions is a list of { label, onClick, isMain }. */
export default function ActionCard({ color, title, text, actions }) {
  const look = LOOKS[color]
  return (
    <div className={`p-5 border rounded-2xl ${look.card}`}>
      <h3 className={`text-sm font-extrabold mb-1 ${look.title}`}>{title}</h3>
      <p className={`text-xs mb-4 ${look.text}`}>{text}</p>
      <div className="flex flex-wrap gap-2">
        {actions.map(({ label, onClick, isMain }) => (
          <button
            key={label}
            onClick={onClick}
            className={`font-bold py-2 px-4 rounded-xl text-xs transition-all ${isMain ? look.mainButton : look.button}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
