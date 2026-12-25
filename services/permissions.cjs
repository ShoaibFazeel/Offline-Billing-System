/**
 * Everything a role can be given access to. Used by the backend to check each action and by the
 * screens to decide what to show. Permissions that others require must come first in the list.
 */
const PERMISSIONS = [
  { key: "dashboard", group: "Billing", label: "Dashboard", levels: ["none", "read"], description: "Totals, low stock and recent invoices" },
  { key: "salesSummary", group: "Billing", label: "Sales on the dashboard", levels: ["none", "read"], requires: { read: { dashboard: "read" } }, description: "Total sales and bills of today and the last 7 days" },
  { key: "bills", group: "Billing", label: "Bills", levels: ["none", "read", "write"], description: "Read: history, download and print. Write: create single and bulk bills, add to saved bills" },
  { key: "cancelInvoices", group: "Billing", label: "Cancel invoices", levels: ["none", "write"], requires: { write: { bills: "read" } }, description: "Cancel an invoice and return its stock, or make a saved bill smaller" },
  { key: "reports", group: "Billing", label: "Reports", levels: ["none", "read"], description: "View, download and print sales reports" },
  { key: "inventory", group: "Records", label: "Inventory", levels: ["none", "read", "write"], description: "Write: add, edit and delete products" },
  { key: "profit", group: "Records", label: "Profit and purchase prices", levels: ["none", "read", "write"], requires: { write: { inventory: "write" } }, description: "Read: see profit and purchase prices. Write: change purchase prices" },
  { key: "clients", group: "Records", label: "Clients", levels: ["none", "read", "write"], description: "Write: add, edit and delete clients" },
  { key: "fieldOfficers", group: "Records", label: "Field officers", levels: ["none", "read", "write"], description: "Write: add, edit and delete field officers" },
  { key: "salesmen", group: "Records", label: "Salesmen", levels: ["none", "read", "write"], description: "Write: add, edit and delete salesmen" },
  { key: "company", group: "Settings", label: "Company information", levels: ["none", "read", "write"], description: "Name, address and contacts printed on invoices" },
  { key: "application", group: "Settings", label: "Application settings and updates", levels: ["none", "read", "write"], description: "Date format and time zone. Write also installs updates" },
  { key: "backup", group: "Settings", label: "Backup", levels: ["none", "read", "write"], description: "Read: export all data, including purchase prices. Write: import, which replaces the data" },
  { key: "clearData", group: "Settings", label: "Clear data", levels: ["none", "write"], description: "Permanently delete all records of a kind" },
]

const RANK = { none: 0, read: 1, write: 2 }

const hasLevel = (permissions, key, level) => RANK[permissions?.[key] || "none"] >= RANK[level]

const meetsRequirements = (permissions, permission) =>
  Object.entries(permission.requires?.[permissions[permission.key]] || {}).every(([key, level]) => hasLevel(permissions, key, level))

/**
 * Set one permission and keep the others consistent: giving access also gives what it requires,
 * and taking access away also takes away what depends on it.
 */
function changePermission(permissions, key, level) {
  const changed = { ...permissions, [key]: level }
  const { requires } = PERMISSIONS.find((permission) => permission.key === key)
  for (const [requiredKey, requiredLevel] of Object.entries(requires?.[level] || {})) {
    if (!hasLevel(changed, requiredKey, requiredLevel)) changed[requiredKey] = requiredLevel
  }
  for (const permission of PERMISSIONS) {
    while (!meetsRequirements(changed, permission)) {
      changed[permission.key] = permission.levels[permission.levels.indexOf(changed[permission.key]) - 1]
    }
  }
  return changed
}

const allPermissions = (pickLevel) => Object.fromEntries(PERMISSIONS.map((permission) => [permission.key, pickLevel(permission)]))
const NO_ACCESS = allPermissions(() => "none")
const FULL_ACCESS = allPermissions(({ levels }) => levels[levels.length - 1])

/** A complete, valid set of permissions; anything unknown becomes "none" */
function normalizePermissions(input) {
  return PERMISSIONS.reduce((permissions, { key, levels }) => {
    const level = input?.[key]
    return levels.includes(level) && level !== "none" ? changePermission(permissions, key, level) : permissions
  }, NO_ACCESS)
}

module.exports = { PERMISSIONS, NO_ACCESS, FULL_ACCESS, hasLevel, changePermission, normalizePermissions }
