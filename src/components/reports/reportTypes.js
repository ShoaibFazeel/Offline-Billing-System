export const REPORT_TYPES = [
  { type: "daily", label: "Daily Sale Report", icon: "bars", color: "blue", totalLabel: "Daily Total" },
  { type: "item", label: "Item Report", icon: "list", color: "emerald", totalLabel: "Item Total" },
  { type: "itemCompany", label: "Item Company Report", icon: "building", color: "purple", totalLabel: "Item Company Total" },
  { type: "company", label: "Company Report", icon: "package", color: "indigo", totalLabel: "Company Total" },
]

// Written out in full, because Tailwind only finds whole class names
export const REPORT_COLORS = {
  blue: {
    tab: "bg-blue-600 text-white shadow-md shadow-blue-200",
    button: "bg-blue-600 hover:bg-blue-700",
    tag: "bg-blue-100 text-blue-800",
    text: "text-blue-700",
    invoice: "bg-blue-50 border-blue-200",
    link: "bg-blue-50 text-blue-700 hover:bg-blue-100",
    row: "hover:bg-slate-50/80",
    note: "bg-blue-50 border-blue-200 text-blue-900",
  },
  emerald: {
    tab: "bg-emerald-600 text-white shadow-md shadow-emerald-200",
    button: "bg-emerald-600 hover:bg-emerald-700",
    tag: "bg-emerald-100 text-emerald-800",
    text: "text-emerald-700",
    invoice: "bg-emerald-50 border-emerald-200",
    link: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
    row: "hover:bg-slate-50/80",
    note: "bg-emerald-50 border-emerald-200 text-emerald-900",
  },
  purple: {
    tab: "bg-purple-600 text-white shadow-md shadow-purple-200",
    button: "bg-purple-600 hover:bg-purple-700",
    tag: "bg-purple-100 text-purple-800",
    text: "text-purple-700",
    invoice: "bg-purple-50 border-purple-200",
    link: "bg-purple-50 text-purple-700 hover:bg-purple-100",
    row: "hover:bg-purple-50/40",
    note: "bg-purple-50 border-purple-200 text-purple-900",
  },
  indigo: {
    tab: "bg-indigo-600 text-white shadow-md shadow-indigo-200",
    button: "bg-indigo-600 hover:bg-indigo-700",
    tag: "bg-indigo-100 text-indigo-800",
    text: "text-indigo-700",
    invoice: "bg-indigo-50 border-indigo-200",
    link: "bg-indigo-50 text-indigo-700 hover:bg-indigo-100",
    row: "hover:bg-indigo-50/40",
  },
}

export const getReportType = (type) => REPORT_TYPES.find((reportType) => reportType.type === type)
