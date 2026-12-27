import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import toast from "react-hot-toast"
import { createDefaultDesign } from "../../printing/defaultDesigns"
import { checkDesign } from "../../printing/designs"
import { createSampleData } from "../../printing/documentData"
import { DOCUMENT_TYPES } from "../../printing/documentTypes"
import { TABLE_ID, clearDesign, moveItems, resizeItem, showTable, updateTable } from "../../printing/editing"
import { layoutDocument } from "../../printing/layout"
import { loadTextMeasure, openPdf, renderPdf } from "../../printing/pdf"
import { askToConfirm } from "../../services/confirm"
import DesignCanvas, { getShownPositions } from "./DesignCanvas"
import { AddPanel, ElementPanel, PagePanel, TablePanel } from "./DesignPanels"
import { CheckField, NumberField, panelButtonClass } from "./PanelFields"
import { useDesignHistory } from "./useDesignHistory"

const MAX_IMAGE_PIXELS = 1000
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const createId = () => `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

/** Any picture the browser can read, as a PNG that isn't larger than printing needs */
async function readImage(file) {
  const bitmap = await createImageBitmap(file)
  const shrink = Math.min(1, MAX_IMAGE_PIXELS / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(bitmap.width * shrink))
  canvas.height = Math.max(1, Math.round(bitmap.height * shrink))
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return { src: canvas.toDataURL("image/png"), ratio: canvas.height / canvas.width }
}

const chooseImage = () =>
  new Promise((resolve) => {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = "image/*"
    input.onchange = () => resolve(input.files[0])
    input.click()
  })

/**
 * Full-screen editor for one design: the pages on the left, the options on the right.
 * onSave resolves to whether the design was saved.
 */
function DesignEditor({ documentType, printer, savedDesign, companyInfo, onSave, onClose }) {
  const { design, change, undo, redo, canUndo, canRedo } = useDesignHistory(savedDesign)
  const [lastSaved, setLastSaved] = useState(savedDesign)
  const [pickedIds, setSelectedIds] = useState([])
  const [panel, setPanel] = useState("add")
  const [itemCount, setItemCount] = useState(3)
  const [bonusCount, setBonusCount] = useState(1)
  const [isSnapping, setIsSnapping] = useState(true)
  const [scale, setScale] = useState(4) // pixels per mm
  const [measure, setMeasure] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [addedId, setAddedId] = useState(null)
  const canvasArea = useRef(null)

  useEffect(() => {
    loadTextMeasure()
      .then((loaded) => setMeasure(() => loaded))
      .catch((error) => {
        console.error("Error loading fonts:", error)
        toast.error("Failed to open the design")
      })
  }, [])

  const fitWidth = () => {
    const free = canvasArea.current.clientWidth - 64
    setScale(Math.min(6, Math.max(1.5, free / design.page.width)))
  }
  useEffect(fitWidth, [])

  useEffect(() => {
    if (addedId) canvasArea.current.querySelector(`[data-design-id="${addedId}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [addedId])

  const hasTable = !design.table.hidden
  const hasBonus = Object.hasOwn(DOCUMENT_TYPES[documentType].columns, "bonus")
  const sampleData = useMemo(() => createSampleData(documentType, companyInfo, itemCount, hasBonus ? bonusCount : 0), [documentType, companyInfo, itemCount, bonusCount, hasBonus])
  const pages = useMemo(() => (measure ? layoutDocument(design, sampleData, measure) : null), [design, sampleData, measure])

  const isChanged = design !== lastSaved
  // Undo can remove what was selected
  const selectedIds = pickedIds.filter((id) => (id === TABLE_ID ? hasTable : design.elements.some((element) => element.id === id)))
  const selectedElement = selectedIds.length === 1 ? design.elements.find((element) => element.id === selectedIds[0]) : null
  /** The positions on a page that shows the selected thing */
  const getShown = () => {
    const page = pages.find(({ boxes }) => boxes.some((box) => box.id === selectedIds[0])) || pages[0]
    return getShownPositions(page)
  }
  const isOutside = pages?.some(({ width, height, boxes }) => boxes.some(({ x, y, w, h }) => x < -1 || y < -1 || x + w > width + 1 || y + h > height + 1))

  const select = (ids) => {
    setSelectedIds(ids)
    if (ids.length > 0) setPanel("edit")
  }

  const addElement = (item, position) => {
    if (item.type === "table") {
      change((current) => showTable(current, position?.y))
      select([TABLE_ID])
      return
    }
    const following = design.elements.filter((element) => element.follow)
    const { page } = design
    const id = createId()
    const place = position || {
      x: page.margin,
      y: item.follow ? Math.max(1, ...following.map(({ y, h }) => y + h)) : page.margin,
    }
    const element = { ...item, ...place, id, w: Math.min(item.w, page.width - page.margin * 2) }
    // checkDesign fills in everything that was not given
    change((current) => checkDesign(documentType, { ...current, elements: [...current.elements, element] }))
    select([id])
    setAddedId(id)
  }

  const handleDropNew = (item, pageIndex, position) => {
    const { tableEnd } = getShownPositions(pages[pageIndex])
    const follow = design.page.continuous ? position.y > (design.table.y + tableEnd) / 2 : Boolean(item.follow) && position.y > tableEnd
    addElement({ ...item, follow }, { x: position.x, y: follow ? Math.max(0, position.y - tableEnd) : position.y })
  }

  const handleAddImage = async () => {
    const file = await chooseImage()
    if (!file) return
    try {
      const { src, ratio } = await readImage(file)
      addElement({ type: "image", src, w: 25, h: 25 * ratio, keepRatio: true, pages: "first" })
    } catch (error) {
      console.error("Error reading image:", error)
      toast.error("This image could not be read")
    }
  }

  const deleteSelected = () => {
    if (selectedIds.length === 0) return
    change((current) => {
      const rest = { ...current, elements: current.elements.filter((element) => !selectedIds.includes(element.id)) }
      return selectedIds.includes(TABLE_ID) ? updateTable(rest, { hidden: true }) : rest
    })
    setSelectedIds([])
  }

  const duplicateSelected = () => {
    const copies = design.elements.filter((element) => selectedIds.includes(element.id)).map((element) => ({ ...element, id: createId(), x: element.x + 3, y: element.y + 3 }))
    if (copies.length === 0) return
    change((current) => ({ ...current, elements: [...current.elements, ...copies] }))
    setSelectedIds(copies.map((copy) => copy.id))
  }

  const save = async () => {
    setIsSaving(true)
    if (await onSave(design)) setLastSaved(design)
    setIsSaving(false)
  }

  const close = async () => {
    const question = {
      title: "Close without saving?",
      message: "Your changes to this design are lost when you close it.",
      confirmLabel: "Close",
      cancelLabel: "Keep editing",
    }
    if (!isChanged || (await askToConfirm(question))) onClose()
  }

  const resetToDefault = () => {
    change(() => createDefaultDesign(documentType, printer))
    setSelectedIds([])
    toast.success("Default template loaded. Save to use it, or undo.")
  }

  const startEmpty = () => {
    change(clearDesign)
    setSelectedIds([])
    setPanel("add")
  }

  const openTestPdf = () => openPdf(() => renderPdf(design, sampleData))

  // Registered on every render, so the keys always act on what is on screen
  useEffect(() => {
    const handleKeyDown = (event) => {
      const { target } = event
      if (["TEXTAREA", "SELECT"].includes(target.tagName) || (target.tagName === "INPUT" && target.type !== "checkbox")) return
      const isCtrl = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      const run = (action) => {
        event.preventDefault()
        action()
      }

      if (isCtrl && (key === "y" || (event.shiftKey && key === "z"))) return run(redo)
      if (isCtrl && key === "z") return run(undo)
      if (isCtrl && key === "s") return run(() => isChanged && !isSaving && save())
      if (isCtrl && key === "d") return run(duplicateSelected)
      if (key === "delete" || key === "backspace") return run(deleteSelected)
      if (key === "escape") return run(() => setSelectedIds([]))

      const arrow = ARROWS[event.key]
      if (!arrow || selectedIds.length === 0 || !pages) return
      const step = event.shiftKey ? 5 : 0.5
      const [dx, dy] = [arrow[0] * step, arrow[1] * step]
      run(() => {
        if (!isCtrl) change((current) => moveItems(current, selectedIds, dx, dy, getShown()), `move-${selectedIds.join()}`)
        else if (selectedIds.length === 1) change((current) => resizeItem(current, selectedIds[0], dx ? "e" : "s", dx, dy), `resize-${selectedIds[0]}`)
      })
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  })

  const renderEditPanel = () => {
    if (selectedIds.length === 0) return <p className="text-sm text-ink-soft">Click something on the page to change it. Hold Shift to select several.</p>
    if (selectedIds.length > 1) return <p className="text-sm text-ink-soft">{selectedIds.length} things selected. Drag them, or move them with the arrow keys.</p>
    if (selectedIds[0] === TABLE_ID) return <TablePanel documentType={documentType} design={design} onChange={change} />
    if (!selectedElement || !pages) return null
    return <ElementPanel key={selectedElement.id} documentType={documentType} design={design} element={selectedElement} shown={getShown()} onChange={change} />
  }

  const canCopy = selectedIds.some((id) => id !== TABLE_ID)
  const panels = [["add", "Add"], ["edit", "Selected"], ["page", "Page"]]

  return createPortal(
    <div className="fixed inset-0 z-40 bg-sand flex flex-col" role="dialog" aria-label="Design editor">
      <header className="border-b border-ink/10 bg-paper px-4 py-3 flex flex-wrap items-center gap-2">
        <button type="button" className={panelButtonClass} onClick={close}>← Back</button>
        <h2 className="mx-2 text-lg font-semibold tracking-tight">
          {DOCUMENT_TYPES[documentType].label} <span className="font-normal text-ink-soft">({printer === "thermal" ? "thermal printer" : "normal printer"})</span>
        </h2>
        <button type="button" className={panelButtonClass} disabled={!canUndo} onClick={undo}>Undo</button>
        <button type="button" className={panelButtonClass} disabled={!canRedo} onClick={redo}>Redo</button>
        <button type="button" className={panelButtonClass} onClick={resetToDefault}>Default template</button>
          <button type="button" className={panelButtonClass} onClick={startEmpty}>Empty page</button>
        <div className="ml-auto flex items-center gap-2">
          {isChanged && <span className="text-xs font-semibold text-warn-text">Not saved</span>}
          <button type="button" className={panelButtonClass} disabled={!pages} onClick={openTestPdf}>Open test PDF</button>
          <button type="button" className="pill-dark px-5 py-1.5" disabled={!isChanged || isSaving} onClick={save}>Save</button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        <main className="flex-1 min-w-0 flex flex-col">
          <div className="flex flex-wrap items-end gap-4 px-4 py-2 border-b border-ink/10 bg-paper/60">
            <div className="w-36"><NumberField label="Items in the example" value={itemCount} min={1} max={200} step={1} onChange={(count) => setItemCount(Math.round(count))} /></div>
            {hasBonus && <div className="w-36"><NumberField label="Bonus items" value={bonusCount} max={200} step={1} onChange={(count) => setBonusCount(Math.round(count))} /></div>}
            <div className="flex items-center gap-1">
              <button type="button" className={panelButtonClass} aria-label="Zoom out" onClick={() => setScale((current) => Math.max(1, current / 1.2))}>−</button>
              <button type="button" className={panelButtonClass} onClick={fitWidth}>Fit</button>
              <button type="button" className={panelButtonClass} aria-label="Zoom in" onClick={() => setScale((current) => Math.min(12, current * 1.2))}>+</button>
            </div>
            <div className="pb-1.5"><CheckField label="Snap in line" checked={isSnapping} onChange={setIsSnapping} /></div>
            {!hasTable && <p className="pb-1.5 text-xs font-semibold text-warn-text">There is no item table, so no items are printed. Add one under Add.</p>}
            {isOutside && <p className="pb-1.5 text-xs font-semibold text-warn-text">Something is outside the page. "Fit to page width" is under Page.</p>}
          </div>
          <div ref={canvasArea} className="flex-1 overflow-auto p-6" onPointerDown={(event) => event.button === 0 && setSelectedIds([])}>
            {pages ? (
              <DesignCanvas design={design} pages={pages} scale={scale} isSnapping={isSnapping} selectedIds={selectedIds} onSelect={select} onChange={change} onDropNew={handleDropNew} />
            ) : (
              <p className="text-center text-sm text-ink-soft mt-10">Loading...</p>
            )}
          </div>
        </main>

        <aside className="w-80 shrink-0 border-l border-ink/10 bg-paper flex flex-col">
          <div className="mx-4 mt-3 flex gap-1 rounded-full bg-ink/5 p-1" role="tablist">
            {panels.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={panel === id} onClick={() => setPanel(id)} className={`pill flex-1 px-3 py-1.5 ${panel === id ? "bg-main text-on-main" : "hover:bg-surface"}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            {panel === "add" && (
              <>
                <AddPanel documentType={documentType} hasTable={hasTable} onAdd={(item) => addElement(item)} onAddImage={handleAddImage} />
                {hasTable && <button type="button" className={`${panelButtonClass} w-full mt-5`} onClick={() => select([TABLE_ID])}>Change the item table</button>}
              </>
            )}
            {panel === "edit" && (
              <>
                {selectedIds.length > 0 && (
                  <div className="flex gap-2 mb-5">
                    {canCopy && <button type="button" className={panelButtonClass} onClick={duplicateSelected}>Copy</button>}
                    <button type="button" className={`${panelButtonClass} text-danger-text`} onClick={deleteSelected}>Delete</button>
                  </div>
                )}
                {renderEditPanel()}
              </>
            )}
            {panel === "page" && <PagePanel design={design} printer={printer} onChange={change} />}
          </div>
          <p className="border-t border-ink/10 px-4 py-2.5 text-xs text-ink-soft">
            Arrow keys move, with Shift in larger steps. Ctrl + arrows resize. Ctrl + Z undoes.
          </p>
        </aside>
      </div>
    </div>,
    document.body,
  )
}

export default DesignEditor
