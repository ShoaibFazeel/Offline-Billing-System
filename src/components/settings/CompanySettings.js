import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import { useSession } from "../../hooks/useSession"
import dataService from "../../services/DataService"
import { primaryButtonClass, TextAreaField, TextField } from "../FormFields"
import { SectionTitle } from "../PageParts"

const EMPTY = { companyName: "", companyAddress: "", ownerName: "", ownerPhone: "", managerName: "", managerPhone: "" }

const CONTACT_FIELDS = [
  ["ownerName", "Owner Name *"],
  ["ownerPhone", "Owner Phone *"],
  ["managerName", "General Manager Name *"],
  ["managerPhone", "General Manager Phone *"],
]

export default function CompanySettings() {
  const { can } = useSession()
  const canEdit = can("company", "write")
  const [companyInfo, setCompanyInfo] = useState(EMPTY)

  useEffect(() => {
    window.api
      .getCompanyInfo()
      .then((info) => info && setCompanyInfo(info))
      .catch((error) => console.error("Error fetching company info:", error))
  }, [])

  const getFieldProps = (name) => ({
    id: name,
    value: companyInfo[name],
    onChange: (value) => setCompanyInfo((current) => ({ ...current, [name]: value })),
    required: true,
  })

  const save = async (event) => {
    event.preventDefault()
    try {
      await window.api.updateCompanyInfo(companyInfo)
      dataService.clearAllCache() // the dashboard shows it
      toast.success("Company information saved successfully")
    } catch (error) {
      console.error("Error saving company info:", error)
      toast.error("Failed to save company information")
    }
  }

  return (
    <div className="max-w-lg">
      <SectionTitle title="Company Information" subtitle="This info will appear on all generated invoices and reports" />
      <form onSubmit={save}>
        <fieldset disabled={!canEdit} className="space-y-4">
          <TextField label="Company Name *" {...getFieldProps("companyName")} />
          <TextAreaField label="Company Address *" {...getFieldProps("companyAddress")} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {CONTACT_FIELDS.map(([name, label]) => (
              <TextField key={name} label={label} {...getFieldProps(name)} />
            ))}
          </div>
          {canEdit && <button type="submit" className={primaryButtonClass}>Save Company Information</button>}
        </fieldset>
      </form>
    </div>
  )
}
