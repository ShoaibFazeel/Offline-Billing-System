// The parts that most pages are built from
import Icon from "./Icon"

export function PageLayout({ children }) {
  return <div className="max-w-7xl mx-auto pb-12 px-2 sm:px-4">{children}</div>
}

/** The blue bar at the top of a page. children go to its right side. */
export function PageHeader({ icon, title, subtitle, children }) {
  return (
    <div className="mb-6 bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 rounded-2xl shadow-xl p-6 text-white flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
      <div className="flex items-center gap-3">
        {icon && (
          <div className="p-2.5 bg-white/10 backdrop-blur-md rounded-xl border border-white/10">
            <Icon name={icon} className="w-7 h-7 text-blue-200" />
          </div>
        )}
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{title}</h1>
          <p className="text-blue-200 text-sm mt-0.5">{subtitle}</p>
        </div>
      </div>
      {children}
    </div>
  )
}

export function Spinner({ text, className = "p-12" }) {
  return (
    <div className={`${className} text-center`}>
      <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      <p className="mt-2 text-sm font-semibold text-gray-600">{text}</p>
    </div>
  )
}

/** Why a list could not be loaded. Shows nothing without a message. */
export function LoadError({ message, onRetry }) {
  if (!message) return null
  return (
    <div className="border-b border-red-200 bg-red-50 p-4 text-sm text-red-700">
      <div className="flex items-center justify-between gap-3">
        <span>{message}</span>
        <button
          onClick={onRetry}
          className="rounded-md border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
        >
          Retry
        </button>
      </div>
    </div>
  )
}

const ALIGN_CLASSES = { left: "text-left", center: "text-center", right: "text-right" }

/** The headings of a table: titles, or { title, align }. The buttons under Action or Actions are on the right. */
export function TableHead({ columns, cellClass = "px-6 py-3.5" }) {
  return (
    <thead className="bg-slate-50">
      <tr>
        {columns.map((column) => {
          const title = column.title || column
          const align = column.align || (/^Actions?$/.test(title) ? "right" : "left")
          return (
            <th key={title} className={`${cellClass} ${ALIGN_CLASSES[align]} text-xs font-bold text-gray-500 uppercase tracking-wider`}>
              {title}
            </th>
          )
        })}
      </tr>
    </thead>
  )
}

const BADGE_COLORS = {
  green: "bg-emerald-100 text-emerald-800 border-emerald-200",
  amber: "bg-amber-100 text-amber-800 border-amber-200",
  red: "bg-red-100 text-red-800 border-red-200",
  blue: "bg-blue-100 text-blue-800 border-blue-200",
}

export function Badge({ color, children }) {
  return <span className={`px-2.5 py-1 text-xs font-bold rounded-full border ${BADGE_COLORS[color]}`}>{children}</span>
}

/** The title above a table with the number of rows in it */
export function TableTitle({ title, count }) {
  return (
    <div className="p-4 bg-slate-50 border-b border-gray-200 flex justify-between items-center">
      <div className="flex items-center gap-2">
        <h3 className="font-bold text-gray-800 text-sm">{title}</h3>
        <span className="px-2.5 py-0.5 bg-blue-100 text-blue-800 text-xs font-bold rounded-full">{count}</span>
      </div>
    </div>
  )
}

export function LoadMoreButton({ label, isLoading, onClick }) {
  return (
    <div className="mt-6 text-center">
      <button
        onClick={onClick}
        disabled={isLoading}
        className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-bold text-sm px-6 py-2.5 rounded-xl shadow-md hover:shadow-lg transition-all"
      >
        {isLoading ? "Loading..." : label}
      </button>
    </div>
  )
}

/** The title of a settings tab */
export function SectionTitle({ title, subtitle, className = "mb-6" }) {
  return (
    <div className={`${className} pb-4 border-b border-gray-100`}>
      <h2 className="text-lg font-extrabold text-gray-900">{title}</h2>
      <p className="text-xs text-gray-500 mt-1">{subtitle}</p>
    </div>
  )
}
