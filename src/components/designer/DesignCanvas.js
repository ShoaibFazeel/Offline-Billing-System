import { useRef, useState } from "react"
import { POINTS_PER_MM } from "../../printing/layout"
import { TABLE_ID, findSnap, moveItems, resizeColumn, resizeItem } from "../../printing/editing"

const SNAP_PIXELS = 5
const MIN_CLICK_AREA = 8 // pixels, so that thin lines can be picked up
const FONT_FAMILIES = { helvetica: "Arial, Helvetica, sans-serif", times: "'Times New Roman', 'Segoe UI', serif", courier: "'Courier New', monospace" }
const HANDLES = {
  nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5],
}

const toMm = (points) => points / POINTS_PER_MM
/** Where everything is on a page, in millimetres */
export const getShownPositions = (page) => ({
  tableEnd: toMm(page.tableEnd),
  boxes: Object.fromEntries(page.boxes.map(({ id, x, y, w, h }) => [id, { x: toMm(x), y: toMm(y), w: toMm(w), h: toMm(h) }])),
})

function Operation({ operation }) {
  const { kind, x, y, w, h, color, thickness } = operation
  if (kind === "text") {
    const [family, ...styles] = operation.fontKey.split("-")
    return (
      <text
        x={x}
        y={y}
        fontSize={operation.size}
        fill={color}
        style={{ whiteSpace: "pre", fontFamily: FONT_FAMILIES[family], fontWeight: styles.includes("bold") ? 700 : 400, fontStyle: styles.includes("italic") ? "italic" : "normal" }}
      >
        {operation.text}
      </text>
    )
  }
  if (kind === "line") {
    const { x1, y1, x2, y2 } = operation
    return <line {...{ x1, y1, x2, y2 }} stroke={color} strokeWidth={thickness} strokeDasharray={operation.dashed ? "3 2" : undefined} />
  }
  if (kind === "rect") return <rect x={x} y={y} width={w} height={h} fill={operation.fill || "none"} stroke={thickness > 0 ? color : "none"} strokeWidth={thickness} />
  return <image x={x} y={y} width={w} height={h} href={operation.src} preserveAspectRatio="none" />
}

const getHandles = (element, isTable) => {
  if (isTable || element.type !== "line") return Object.keys(HANDLES)
  return element.h > element.w ? ["n", "s"] : ["w", "e"]
}

/** The pages as they will be printed, with everything on them movable and resizable by mouse */
function DesignCanvas({ design, pages, scale, isSnapping, selectedIds, onSelect, onChange, onDropNew }) {
  const [guides, setGuides] = useState(null) // { pageIndex, x, y } in mm, shown while something snaps
  const dragCount = useRef(0)

  /** update(dx, dy) gets how far the mouse moved since the start, in mm */
  const startDrag = (event, update) => {
    const { clientX, clientY } = event
    dragCount.current += 1
    const step = `drag-${dragCount.current}`
    let isDragging = false

    const handleMove = (moveEvent) => {
      const [dx, dy] = [moveEvent.clientX - clientX, moveEvent.clientY - clientY]
      if (!isDragging && Math.hypot(dx, dy) < 3) return // a click with an unsteady hand
      isDragging = true
      const next = update(dx / scale, dy / scale)
      onChange(() => next, step)
    }
    const handleEnd = () => {
      window.removeEventListener("pointermove", handleMove)
      window.removeEventListener("pointerup", handleEnd)
      window.removeEventListener("pointercancel", handleEnd)
      setGuides(null)
    }
    window.addEventListener("pointermove", handleMove)
    window.addEventListener("pointerup", handleEnd)
    window.addEventListener("pointercancel", handleEnd)
  }

  /** Sides and middles of everything that stays in place, to snap to */
  const getTargets = (boxes, movingIds) => {
    const { width, height, margin, continuous } = design.page
    const still = Object.entries(boxes).filter(([id]) => !movingIds.includes(id)).map(([, box]) => box)
    return {
      x: [margin, width / 2, width - margin, ...still.flatMap(({ x, w }) => [x, x + w / 2, x + w])],
      y: [margin, ...(continuous ? [] : [height - margin]), ...still.flatMap(({ y, h }) => [y, y + h / 2, y + h])],
    }
  }

  const snap = (pageIndex, targets, xPositions, yPositions) => {
    if (!isSnapping) return { x: 0, y: 0 }
    const x = findSnap(xPositions, targets.x, SNAP_PIXELS / scale)
    const y = findSnap(yPositions, targets.y, SNAP_PIXELS / scale)
    setGuides(x || y ? { pageIndex, x: x?.target, y: y?.target } : null)
    return { x: x?.offset || 0, y: y?.offset || 0 }
  }

  const startMove = (event, pageIndex, id) => {
    if (event.button !== 0) return
    event.stopPropagation()
    if (event.shiftKey || event.ctrlKey) {
      onSelect(selectedIds.includes(id) ? selectedIds.filter((selected) => selected !== id) : [...selectedIds, id])
      return
    }
    const ids = selectedIds.includes(id) ? selectedIds : [id]
    onSelect(ids)
    const shown = getShownPositions(pages[pageIndex])
    const targets = getTargets(shown.boxes, ids)
    const box = shown.boxes[id]
    startDrag(event, (dx, dy) => {
      const [x, y] = [box.x + dx, box.y + dy]
      const offset = snap(pageIndex, targets, [x, x + box.w / 2, x + box.w], [y, y + box.h / 2, y + box.h])
      return moveItems(design, ids, dx + offset.x, dy + offset.y, shown)
    })
  }

  const startResize = (event, pageIndex, id, handle) => {
    if (event.button !== 0) return
    event.stopPropagation()
    const { boxes } = getShownPositions(pages[pageIndex])
    const targets = getTargets(boxes, [id])
    const box = boxes[id]
    const keepsRatio = design.elements.find((element) => element.id === id)?.keepRatio
    startDrag(event, (dx, dy) => {
      const xPositions = handle.includes("e") ? [box.x + box.w + dx] : handle.includes("w") ? [box.x + dx] : []
      const yPositions = handle.includes("s") ? [box.y + box.h + dy] : handle.includes("n") ? [box.y + dy] : []
      const offset = keepsRatio ? { x: 0, y: 0 } : snap(pageIndex, targets, xPositions, yPositions)
      return resizeItem(design, id, handle, dx + offset.x, dy + offset.y)
    })
  }

  const startColumnResize = (event, index) => {
    if (event.button !== 0) return
    event.stopPropagation()
    startDrag(event, (dx) => resizeColumn(design, index, dx))
  }

  const handleDrop = (event, pageIndex) => {
    const item = event.dataTransfer.getData("application/x-design-item")
    if (!item) return
    event.preventDefault()
    const page = event.currentTarget.getBoundingClientRect()
    onDropNew(JSON.parse(item), pageIndex, { x: (event.clientX - page.left) / scale, y: (event.clientY - page.top) / scale })
  }

  const totalColumnWidth = design.table.columns.reduce((sum, column) => sum + column.width, 0)
  const columnEnds = design.table.columns.slice(0, -1).map((_, index) => design.table.columns.slice(0, index + 1).reduce((sum, column) => sum + column.width, 0) / totalColumnWidth)

  return (
    <div className="flex flex-col items-center gap-6 min-w-max mx-auto">
      {pages.map((page, pageIndex) => {
        const { boxes } = getShownPositions(page)
        // The largest are at the back, so that a small thing on top of them can be clicked
        const byArea = Object.entries(boxes).sort(([, a], [, b]) => b.w * b.h - a.w * a.h)
        return (
          <div key={pageIndex}>
            <p className="text-xs font-semibold text-slate-500 mb-1.5">Page {pageIndex + 1} of {pages.length}</p>
            <div
              data-testid={`design-page-${pageIndex + 1}`}
              className="relative bg-white shadow-lg select-none overflow-hidden"
              style={{ width: toMm(page.width) * scale, height: toMm(page.height) * scale }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => handleDrop(event, pageIndex)}
            >
              <svg viewBox={`0 0 ${page.width} ${page.height}`} className="absolute inset-0 w-full h-full pointer-events-none">
                {page.operations.map((operation, index) => (
                  <Operation key={index} operation={operation} />
                ))}
              </svg>
              {byArea.map(([id, box]) => {
                const isTable = id === TABLE_ID
                const isSelected = selectedIds.includes(id)
                const width = Math.max(MIN_CLICK_AREA, box.w * scale)
                const height = Math.max(MIN_CLICK_AREA, box.h * scale)
                const element = design.elements.find((candidate) => candidate.id === id)
                return (
                  <div
                    key={id}
                    data-design-id={id}
                    onPointerDown={(event) => startMove(event, pageIndex, id)}
                    className={`absolute cursor-move outline outline-1 ${isSelected ? "outline-blue-600 bg-blue-500/10 z-10" : isTable ? "outline-dashed outline-slate-300 hover:outline-blue-400" : "outline-transparent hover:outline-blue-400"}`}
                    style={{ left: box.x * scale - (width - box.w * scale) / 2, top: box.y * scale - (height - box.h * scale) / 2, width, height }}
                  >
                    {isSelected && isTable &&
                      columnEnds.map((end, index) => (
                        <div
                          key={index}
                          title="Drag to change the column width"
                          onPointerDown={(event) => startColumnResize(event, index)}
                          className="absolute inset-y-0 w-2 -ml-1 cursor-col-resize flex justify-center"
                          style={{ left: `${end * 100}%` }}
                        >
                          <div className="w-px bg-blue-400" />
                        </div>
                      ))}
                    {isSelected && selectedIds.length === 1 &&
                      getHandles(element, isTable).map((handle) => (
                        <div
                          key={handle}
                          data-handle={handle}
                          onPointerDown={(event) => startResize(event, pageIndex, id, handle)}
                          className="absolute w-2 h-2 -ml-1 -mt-1 bg-white border border-blue-600"
                          style={{ left: `${HANDLES[handle][0] * 100}%`, top: `${HANDLES[handle][1] * 100}%`, cursor: `${handle}-resize` }}
                        />
                      ))}
                  </div>
                )
              })}
              {guides?.pageIndex === pageIndex && guides.x !== undefined && <div className="absolute inset-y-0 w-px bg-pink-500 pointer-events-none z-20" style={{ left: guides.x * scale }} />}
              {guides?.pageIndex === pageIndex && guides.y !== undefined && <div className="absolute inset-x-0 h-px bg-pink-500 pointer-events-none z-20" style={{ top: guides.y * scale }} />}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default DesignCanvas
