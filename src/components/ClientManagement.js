import { useState } from "react"
import { useLazyData } from "../hooks/useLazyData"
import { useRecordEditor } from "../hooks/useRecordEditor"
import { useSession } from "../hooks/useSession"
import { CheckboxField, TextAreaField, TextField } from "./FormFields"
import { Badge, LoadMoreButton, PageLayout } from "./PageParts"
import { RecordForm, RecordPageHeader, RecordTable, SearchCard } from "./RecordPage"

const EMPTY_CLIENT = { clientName: "", clientNumber: "", clientAddress: "", isFiler: false, ntnNumber: "" }

const COLUMNS = [
  { title: "Client Name", look: "main", render: (client) => client.clientName },
  { title: "Contact Phone", render: (client) => `📞 ${client.clientNumber}` },
  { title: "Address", look: "light", render: (client) => client.clientAddress },
  {
    title: "Filer Status",
    look: "badge",
    render: (client) =>
      client.isFiler ? <Badge color="green">Filer (NTN: {client.ntnNumber})</Badge> : <Badge color="amber">Non-Filer</Badge>,
  },
]

function findClientProblem({ clientName, clientNumber, clientAddress, isFiler, ntnNumber }) {
  if (!clientName || !clientNumber || !clientAddress) return "Please fill in all required fields"
  if (isFiler && !ntnNumber) return "NTN Number is required for filers"
  return null
}

export default function ClientManagement() {
  const { can } = useSession()
  const [searchTerm, setSearchTerm] = useState("")
  const clients = useLazyData("clients", { search: searchTerm })
  const editor = useRecordEditor({
    kind: "clients",
    label: "Client",
    emptyRecord: EMPTY_CLIENT,
    canEdit: can("clients", "write"),
    api: {
      add: (client) => window.api.addClient(client),
      update: (client) => window.api.updateClient(client),
      remove: (id) => window.api.deleteClient(id),
    },
    findProblem: findClientProblem,
    onChanged: clients.refresh,
  })

  return (
    <PageLayout>
      <RecordPageHeader
        icon="users"
        title="Client Directory"
        subtitle="Manage customer accounts, tax filer status, and contact details"
        addLabel="Add New Client"
        editor={editor}
      />
      <SearchCard value={searchTerm} onChange={setSearchTerm} placeholder="Search clients by name, contact number, or address..." />
      <RecordTable
        title="Client Records"
        count={`${clients.data.length} shown of ${clients.total}`}
        columns={COLUMNS}
        records={clients.data}
        emptyText={searchTerm ? "No clients found matching your search." : "No clients available. Add your first client!"}
        editor={editor}
        loading={clients.loading}
        loadingText="Loading client records..."
        error={clients.error}
        onRetry={clients.refresh}
      />
      {clients.hasMore && <LoadMoreButton label="Load More Clients" isLoading={clients.loading} onClick={clients.loadMore} />}

      {editor.record && (
        <RecordForm
          title={editor.isNew ? "Add New Client" : "Edit Client"}
          submitLabel={editor.isNew ? "Add Client" : "Update Client"}
          editor={editor}
        >
          <TextField label="Client / Party Name *" type="text" required autoFocus {...editor.field("clientName")} />
          <TextField label="Contact Phone Number *" type="text" required {...editor.field("clientNumber")} />
          <TextAreaField label="Address *" required {...editor.field("clientAddress")} />
          <CheckboxField label="Registered Tax Filer" checked={editor.record.isFiler} onChange={editor.field("isFiler").onChange} />
          {editor.record.isFiler && (
            <TextField label="NTN Registration Number *" type="text" required {...editor.field("ntnNumber")} />
          )}
        </RecordForm>
      )}
    </PageLayout>
  )
}
