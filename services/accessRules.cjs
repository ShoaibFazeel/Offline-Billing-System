/**
 * Who may call each backend action:
 * - "public": anyone, also before login
 * - "signedIn": any user, also one who still has to choose a new password
 * - "user": any user
 * - "admin": Tech Admin and Admin
 * - "techAdmin": Tech Admin only
 * - a list of [permission, level]: a user with at least one of them
 *
 * Bills need clients, products, officers and salesmen to pick from and print, so access to bills or
 * reports also lets a user load those lists. It does not open their pages.
 */
const forBillsOr = (key) => [[key, "read"], ["bills", "read"], ["reports", "read"]]
const write = (key) => [[key, "write"]]

const ACCESS_RULES = {
  "get-session": "public",
  login: "public",
  logout: "public",
  "lock-session": "signedIn",
  "unlock-session": "public",
  "get-app-config": "public",
  "get-company-name": "public", // shown on the login page
  "update-own-account": "signedIn",
  "set-own-theme": "user",

  "get-roles": "admin",
  "save-role": "admin",
  "delete-role": "admin",
  "add-user": "admin",
  "update-user": "admin",
  "reset-user-password": "admin",
  "delete-user": "admin",
  "get-activity": "admin",

  "get-dashboard-stats": [["dashboard", "read"]],
  "get-low-stock-products": [["dashboard", "read"]],
  "get-sales-summary": [["salesSummary", "read"]],

  "get-products": forBillsOr("inventory"),
  "add-product": write("inventory"),
  "update-product": write("inventory"),
  "delete-product": write("inventory"),

  "get-clients": forBillsOr("clients"),
  "get-client": forBillsOr("clients"),
  "add-client": write("clients"),
  "update-client": write("clients"),
  "delete-client": write("clients"),

  "get-field-officers": forBillsOr("fieldOfficers"),
  "get-field-officer": forBillsOr("fieldOfficers"),
  "add-field-officer": write("fieldOfficers"),
  "update-field-officer": write("fieldOfficers"),
  "delete-field-officer": write("fieldOfficers"),

  "get-salesmen": forBillsOr("salesmen"),
  "get-salesman": forBillsOr("salesmen"),
  "add-salesman": write("salesmen"),
  "update-salesman": write("salesmen"),
  "delete-salesman": write("salesmen"),

  "get-bills": [["bills", "read"], ["reports", "read"]],
  "get-bill": [["bills", "read"]],
  "get-bill-activity": [["bills", "read"]],
  "get-latest-bill": [["bills", "read"]],
  "get-client-product": write("bills"),
  "add-bill": write("bills"),
  "add-bills": write("bills"),
  "update-bill": write("bills"),
  "cancel-bill": write("cancelInvoices"),
  "open-pdf": [["bills", "read"], ["reports", "read"]],

  // Printed on every invoice and shown on the dashboard
  "get-company-info": "user",
  "update-company-info": write("company"),
  // Every PDF is made with them
  "get-print-designs": "user",
  "save-print-designs": "techAdmin",
  "update-app-config": write("application"),
  "check-for-updates": write("application"),
  "install-update": write("application"),

  "export-data": [["backup", "read"]],
  "open-backup-folder": [["backup", "read"]],
  "import-products": write("backup"),
  "import-clients": write("backup"),
  "import-field-officers": write("backup"),
  "import-salesmen": write("backup"),
  "import-bills": write("backup"),
  "import-all-data": write("backup"),

  "clear-products": write("clearData"),
  "clear-clients": write("clearData"),
  "clear-field-officers": write("clearData"),
  "clear-salesmen": write("clearData"),
  "clear-bills": write("clearData"),
  "clear-all-data": write("clearData"),
}

module.exports = { ACCESS_RULES }
