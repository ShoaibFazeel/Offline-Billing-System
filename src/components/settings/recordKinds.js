/** The kinds of records that can be saved to a file, replaced from one, and cleared */
export const RECORD_KINDS = [
  { kind: "products", label: "Products", file: "products.json", clear: "clearProducts", import: "importProducts" },
  { kind: "clients", label: "Clients", file: "clients.json", clear: "clearClients", import: "importClients" },
  { kind: "bills", label: "Bills", file: "bills.json", clear: "clearBills", import: "importBills" },
  { kind: "fieldOfficers", label: "Field Officers", file: "field-officers.json", clear: "clearFieldOfficers", import: "importFieldOfficers" },
  { kind: "salesmen", label: "Salesmen", file: "salesmen.json", clear: "clearSalesmen", import: "importSalesmen" },
]
