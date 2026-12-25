import { useEffect, useMemo, useState } from "react"
import toast from "react-hot-toast"
import { completeSettings, readDesignFile, toDesignFile } from "../../printing/designs"
import { DOCUMENT_TYPES } from "../../printing/documentTypes"
import { downloadFile } from "../../printing/pdf"
import { getApiErrorMessage } from "../../services/apiError"
import DesignEditor from "./DesignEditor"
import { panelButtonClass } from "./PanelFields"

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
        if (window.confirm("Replace all designs with the ones in this file?")) await save(imported, "Designs imported")
      } catch (error) {
        toast.error(error.message)
      }
    }
    input.click()
  }

  if (!saved) return <p className="text-sm text-gray-500">Loading designs...</p>

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div>
          <h2 className="text-xl font-extrabold text-gray-900">Bill Design</h2>
          <p className="text-sm text-gray-500 mt-1">Choose the printer for each PDF and change how it looks. Only Tech Admin can see this.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={panelButtonClass} onClick={importDesigns}>Import designs</button>
          <button type="button" className={panelButtonClass} onClick={exportDesigns}>Export designs</button>
        </div>
      </div>

      <div className="border border-gray-200 rounded-xl divide-y divide-gray-200">
        {Object.entries(DOCUMENT_TYPES).map(([documentType, { label }]) => {
          const { printer } = settings[documentType]
          return (
            <div key={documentType} data-document={documentType} className="p-4 flex flex-wrap items-center gap-4">
              <div className="flex-1 min-w-[180px]">
                <h3 className="font-bold text-gray-900">{label}</h3>
                <p className="text-xs text-gray-500">{describePage(settings[documentType][printer].page)}</p>
              </div>
              <select
                aria-label={`Printer for ${label}`}
                value={printer}
                onChange={(event) => saveDocument(documentType, { printer: event.target.value }, `${label} is now for the ${event.target.value} printer`)}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
              >
                {PRINTERS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
              {PRINTERS.map(([value]) => (
                <button key={value} type="button" className={panelButtonClass} onClick={() => setEditing({ documentType, printer: value })}>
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
