export const REPORT_TYPES = [
  { type: "daily", label: "Daily Sale Report", icon: "bars", totalLabel: "Daily Total" },
  { type: "item", label: "Item Report", icon: "list", totalLabel: "Item Total" },
  { type: "itemCompany", label: "Item Company Report", icon: "building", totalLabel: "Item Company Total" },
  { type: "company", label: "Company Report", icon: "package", totalLabel: "Company Total" },
]

export const getReportType = (type) => REPORT_TYPES.find((reportType) => reportType.type === type)
