/** The permission each page needs, in menu order */
export const PAGE_ACCESS = [
  { path: "/", permission: "dashboard", level: "read" },
  { path: "/bill/new", permission: "bills", level: "write" },
  { path: "/bills/bulk", permission: "bills", level: "write" },
  { path: "/bills", permission: "bills", level: "read" },
  { path: "/inventory", permission: "inventory", level: "read" },
  { path: "/clients", permission: "clients", level: "read" },
  { path: "/field-officers", permission: "fieldOfficers", level: "read" },
  { path: "/salesmen", permission: "salesmen", level: "read" },
  { path: "/reports", permission: "reports", level: "read" },
]

export const canOpenPage = (can, path) => {
  const page = PAGE_ACCESS.find((candidate) => candidate.path === path)
  return can(page.permission, page.level)
}

/** The first page this user may open; everyone has a profile */
export const getHomePath = (can) => PAGE_ACCESS.find(({ path }) => canOpenPage(can, path))?.path || "/profile"

export const hasSettingsAccess = (session, can) =>
  session.isAdmin || ["company", "application", "backup", "clearData"].some((key) => can(key, "read"))
