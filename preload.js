const { contextBridge, ipcRenderer } = require("electron")

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld("api", {
  // Login, roles and users
  getSession: () => ipcRenderer.invoke("get-session"),
  login: (credentials) => ipcRenderer.invoke("login", credentials),
  logout: () => ipcRenderer.invoke("logout"),
  lockSession: () => ipcRenderer.invoke("lock-session"),
  unlockSession: (password) => ipcRenderer.invoke("unlock-session", password),
  updateOwnAccount: (changes) => ipcRenderer.invoke("update-own-account", changes),
  setOwnTheme: (theme) => ipcRenderer.invoke("set-own-theme", theme),
  getRoles: () => ipcRenderer.invoke("get-roles"),
  saveRole: (role) => ipcRenderer.invoke("save-role", role),
  deleteRole: (roleId) => ipcRenderer.invoke("delete-role", roleId),
  addUser: (user) => ipcRenderer.invoke("add-user", user),
  updateUser: (changes) => ipcRenderer.invoke("update-user", changes),
  resetUserPassword: (reset) => ipcRenderer.invoke("reset-user-password", reset),
  deleteUser: (userId) => ipcRenderer.invoke("delete-user", userId),
  getActivity: (opts) => ipcRenderer.invoke("get-activity", opts),

  // Products
  getProducts: (opts) => ipcRenderer.invoke("get-products", opts),
  getLowStockProducts: (opts) => ipcRenderer.invoke("get-low-stock-products", opts),
  deleteProduct: (id) => ipcRenderer.invoke("delete-product", id),
  addProduct: (product) => ipcRenderer.invoke("add-product", product),
  updateProduct: (product) => ipcRenderer.invoke("update-product", product),
  importProducts: (products) => ipcRenderer.invoke("import-products", products),

  // Clients
  getClients: (opts) => ipcRenderer.invoke("get-clients", opts),
  deleteClient: (id) => ipcRenderer.invoke("delete-client", id),
  addClient: (client) => ipcRenderer.invoke("add-client", client),
  updateClient: (client) => ipcRenderer.invoke("update-client", client),
  importClients: (clients) => ipcRenderer.invoke("import-clients", clients),
  getClient: (clientId) => ipcRenderer.invoke("get-client", clientId),

  // Field Officers
  getFieldOfficers: (opts) => ipcRenderer.invoke("get-field-officers", opts),
  addFieldOfficer: (fieldOfficer) => ipcRenderer.invoke("add-field-officer", fieldOfficer),
  updateFieldOfficer: (fieldOfficer) => ipcRenderer.invoke("update-field-officer", fieldOfficer),
  deleteFieldOfficer: (id) => ipcRenderer.invoke("delete-field-officer", id),
  clearFieldOfficers: () => ipcRenderer.invoke("clear-field-officers"),
  importFieldOfficers: (fieldOfficers) => ipcRenderer.invoke("import-field-officers", fieldOfficers),
  getFieldOfficer: (fieldOfficerId) => ipcRenderer.invoke("get-field-officer", fieldOfficerId),

  // Salesmen
  getSalesmen: (opts) => ipcRenderer.invoke("get-salesmen", opts),
  addSalesman: (salesman) => ipcRenderer.invoke("add-salesman", salesman),
  updateSalesman: (salesman) => ipcRenderer.invoke("update-salesman", salesman),
  deleteSalesman: (id) => ipcRenderer.invoke("delete-salesman", id),
  clearSalesmen: () => ipcRenderer.invoke("clear-salesmen"),
  importSalesmen: (salesmen) => ipcRenderer.invoke("import-salesmen", salesmen),
  getSalesman: (salesmanId) => ipcRenderer.invoke("get-salesman", salesmanId),

  // Bills
  getBills: (opts) => ipcRenderer.invoke("get-bills", opts),
  getBill: (billId) => ipcRenderer.invoke("get-bill", billId),
  getBillActivity: (billId) => ipcRenderer.invoke("get-bill-activity", billId),
  getLatestBill: () => ipcRenderer.invoke("get-latest-bill"),
  addBill: (bill) => ipcRenderer.invoke("add-bill", bill),
  addBills: (bills) => ipcRenderer.invoke("add-bills", bills),
  updateBill: (bill) => ipcRenderer.invoke("update-bill", bill),
  cancelBill: (billId) => ipcRenderer.invoke("cancel-bill", billId),
  importBills: (bills) => ipcRenderer.invoke("import-bills", bills),

  // Dashboard
  getDashboardStats: () => ipcRenderer.invoke("get-dashboard-stats"),
  getSalesSummary: (today) => ipcRenderer.invoke("get-sales-summary", today),

  // Client-Product history
  getClientProduct: (clientId, productId, excludeBillId) =>
    ipcRenderer.invoke("get-client-product", { clientId, productId, excludeBillId }),

  // Settings and Company Info
  getCompanyName: () => ipcRenderer.invoke("get-company-name"),
  getCompanyInfo: () => ipcRenderer.invoke("get-company-info"),
  updateCompanyInfo: (companyInfo) => ipcRenderer.invoke("update-company-info", companyInfo),
  getPrintDesigns: () => ipcRenderer.invoke("get-print-designs"),
  savePrintDesigns: (designs) => ipcRenderer.invoke("save-print-designs", designs),

  // Database Management
  clearProducts: () => ipcRenderer.invoke("clear-products"),
  clearClients: () => ipcRenderer.invoke("clear-clients"),
  clearBills: () => ipcRenderer.invoke("clear-bills"),
  clearAllData: () => ipcRenderer.invoke("clear-all-data"),
  openBackupFolder: () => ipcRenderer.invoke("open-backup-folder"),

  // PDF Handling
  openPdf: (pdfData) => ipcRenderer.invoke("open-pdf", pdfData),
  // Application Configuration
  getAppConfig: () => ipcRenderer.invoke("get-app-config"),
  updateAppConfig: (config) => ipcRenderer.invoke("update-app-config", config),
  exportData: (type) => ipcRenderer.invoke("export-data", type),
  importAllData: (data) => ipcRenderer.invoke("import-all-data", data),

  // Auto-updates
  checkForUpdates: () => ipcRenderer.invoke("check-for-updates"),
  installUpdate: () => ipcRenderer.invoke("install-update"),
  onUpdateStatus: (callback) => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on("update-status", listener)
    return () => ipcRenderer.removeListener("update-status", listener)
  },
})
