import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import { useAllRecords } from "../hooks/useAllRecords"
import { useRecordEditor } from "../hooks/useRecordEditor"
import { useSession } from "../hooks/useSession"
import { TextField } from "./FormFields"
import { PageLayout } from "./PageParts"
import { RecordForm, RecordPageHeader, RecordTable, SearchCard } from "./RecordPage"

const EMPTY_PERSON = { name: "", phoneNumber: "" }

const FIELD_OFFICERS = {
  kind: "fieldOfficers", // also the name of the permission
  label: "Field officer",
  plural: "field officers",
  shortLabel: "Officer",
  icon: "check-circle",
  title: "Field Officer Management",
  subtitle: "Manage field officers and contact credentials",
  tableTitle: "Registered Officers",
  addLabel: "Add Field Officer",
  formTitles: { add: "Add Field Officer", edit: "Edit Field Officer" },
  api: {
    add: (person) => window.api.addFieldOfficer(person),
    update: (person) => window.api.updateFieldOfficer(person),
    remove: (id) => window.api.deleteFieldOfficer(id),
  },
}

const SALESMEN = {
  kind: "salesmen",
  label: "Salesman",
  plural: "salesmen",
  shortLabel: "Salesman",
  icon: "person-add",
  title: "Salesman Management",
  subtitle: "Manage salesmen representatives and contact info",
  tableTitle: "Registered Salesmen",
  addLabel: "Add New Salesman",
  formTitles: { add: "Add Salesman", edit: "Edit Salesman" },
  api: {
    add: (person) => window.api.addSalesman(person),
    update: (person) => window.api.updateSalesman(person),
    remove: (id) => window.api.deleteSalesman(id),
  },
}

/** Field officers and salesmen are both only a name and a phone number */
function PeopleManagement({ people }) {
  const { kind, label, plural, shortLabel, formTitles } = people
  const { can } = useSession()
  const { data, error, refresh } = useAllRecords(kind)
  const [searchTerm, setSearchTerm] = useState("")
  const editor = useRecordEditor({
    kind,
    label,
    emptyRecord: EMPTY_PERSON,
    canEdit: can(kind, "write"),
    api: people.api,
    findProblem: ({ name, phoneNumber }) => (name && phoneNumber ? null : "Please fill in all required fields"),
    onChanged: refresh,
  })

  useEffect(() => {
    if (error) toast.error(`Failed to load ${plural}`)
  }, [error, plural])

  const term = searchTerm.trim().toLowerCase()
  const shownPeople = data.filter(({ name, phoneNumber }) => name.toLowerCase().includes(term) || phoneNumber.includes(term))

  return (
    <PageLayout>
      <RecordPageHeader icon={people.icon} title={people.title} subtitle={people.subtitle} addLabel={people.addLabel} editor={editor} />
      <SearchCard value={searchTerm} onChange={setSearchTerm} placeholder={`Search ${plural} by name or phone number...`} />
      <RecordTable
        title={people.tableTitle}
        count={`${shownPeople.length} records`}
        columns={[
          { title: `${shortLabel} Name`, look: "main", render: (person) => person.name },
          { title: "Phone Number", render: (person) => `📞 ${person.phoneNumber}` },
        ]}
        records={shownPeople}
        emptyText={
          searchTerm
            ? `No ${plural} found matching your search.`
            : `No ${plural} available. Add your first ${label.toLowerCase()}!`
        }
        editor={editor}
      />
      {editor.record && (
        <RecordForm
          title={editor.isNew ? formTitles.add : formTitles.edit}
          submitLabel={`${editor.isNew ? "Add" : "Update"} ${shortLabel}`}
          widthClass="max-w-md"
          editor={editor}
        >
          <TextField label={`${shortLabel} Name *`} type="text" required autoFocus {...editor.field("name")} />
          <TextField label="Phone Number *" type="text" required {...editor.field("phoneNumber")} />
        </RecordForm>
      )}
    </PageLayout>
  )
}

export const FieldOfficerManagement = () => <PeopleManagement people={FIELD_OFFICERS} />
export const SalesmanManagement = () => <PeopleManagement people={SALESMEN} />
