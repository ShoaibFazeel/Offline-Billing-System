import { useEffect, useMemo, useState } from "react"
import toast from "react-hot-toast"
import { completeSettings, readDesignFile, toDesignFile } from "../../printing/designs"
import { DOCUMENT_TYPES } from "../../printing/documentTypes"
import { downloadFile } from "../../printing/pdf"
import { getApiErrorMessage } from "../../services/apiError"
import { askToConfirm } from "../../services/confirm"
import { SectionTitle } from "../PageParts"
import DesignEditor from "./DesignEditor"

const PRINTERS = [["normal", "Normal printer"], ["thermal", "Thermal printer"]]

const describePage = ({ width, height, continuous }) => (continuous ? `${width} mm wide, continuous` : `${width} × ${height} mm`)

/** Settings tab for Tech Admin: which printer each PDF is made for, and how it looks */
function BillDesigns() {
  const [saved, setSaved] = useState(null)
  const [companyInfo, setCompanyInfo] = useState(null)
  const [editing, setEditing] = useState(null) // { documentType, printer }
  const settings = useMemo(() => completeSettings(saved), [saved])

  useEffect(() => {
    const load = async () => {
      try {
        const [designs, info] = await Promise.all([window.api.getPrintDesigns(), window.api.getCompanyInfo()])
        setCompanyInfo(info)
        setSaved(designs || {})
      } catch (error) {
        console.error("Error loading designs:", error)
        toast.error("Failed to load the designs")
      }
    }
    load()
  }, [])

  const save = async (designs, message) => {
    try {
      await window.api.savePrintDesigns(designs)
      setSaved(designs)
      toast.success(message)
      return true
    } catch (error) {
      console.error("Error saving designs:", error)
      toast.error(getApiErrorMessage(error))
      return false
    }
  }
  /** Only what was changed is stored; everything else keeps using the default template */
  const saveDocument = (documentType, changes, message) => save({ ...saved, [documentType]: { ...saved[documentType], ...changes } }, message)

  const exportDesigns = () => downloadFile(toDesignFile(settings), "bill-designs.json", "application/json")

  const importDesigns = () => {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = ".json"
    input.onchange = async () => {
      const file = input.files[0]
      if (!file) return
      try {
        const imported = readDesignFile(await file.text())
        const question = {
          title: "Replace all designs?",
          message: "The designs in this file take the place of all your current ones.",
          confirmLabel: "Replace designs",
        }
        if (await askToConfirm(question)) await save(imported, "Designs imported")
      } catch (error) {
        toast.error(error.message)
      }
    }
    input.click()
  }

  if (!saved) return <p className="text-sm text-ink-soft">Loading designs...</p>

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <SectionTitle
          className=""
          title="Bill Design"
          subtitle="Choose the printer for each PDF and change how it looks. Only Tech Admin can see this."
        />
        <div className="flex gap-2">
          <button type="button" className="pill-light" onClick={importDesigns}>Import designs</button>
          <button type="button" className="pill-light" onClick={exportDesigns}>Export designs</button>
        </div>
      </div>

      <div className="tile divide-y divide-ink/10 px-5 py-1">
        {Object.entries(DOCUMENT_TYPES).map(([documentType, { label }]) => {
          const { printer } = settings[documentType]
          return (
            <div key={documentType} data-document={documentType} className="flex flex-wrap items-center gap-3 py-4">
              <div className="flex-1 min-w-[180px]">
                <h3 className="font-semibold">{label}</h3>
                <p className="text-xs text-ink-soft">{describePage(settings[documentType][printer].page)}</p>
              </div>
              <select
                aria-label={`Printer for ${label}`}
                value={printer}
                onChange={(event) => saveDocument(documentType, { printer: event.target.value }, `${label} is now for the ${event.target.value} printer`)}
                className="field w-auto py-1.5"
              >
                {PRINTERS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
              {PRINTERS.map(([value]) => (
                <button key={value} type="button" className="pill-light px-4 py-1.5" onClick={() => setEditing({ documentType, printer: value })}>
                  Edit {value} design
                </button>
              ))}
            </div>
          )
        })}
      </div>

      {editing && (
        <DesignEditor
          documentType={editing.documentType}
          printer={editing.printer}
          savedDesign={settings[editing.documentType][editing.printer]}
          companyInfo={companyInfo}
          onSave={(design) => saveDocument(editing.documentType, { [editing.printer]: design }, "Design saved")}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

export default BillDesigns
