import { useState } from "react"
import { DOCUMENT_TYPES, getColumnName, getColumnText, getColumnValues, isCustomColumn } from "../../printing/documentTypes"
import { PAGE_SIZES, PAPER_WIDTHS } from "../../printing/designs"
import { TABLE_ID, fitToPage, setFollow, setItemSize, updateElements, updateTable } from "../../printing/editing"
import { CheckField, ColorField, NumberField, Section, SelectField, TextArea, TextInput, panelButtonClass } from "./PanelFields"

const FONTS = [["helvetica", "Helvetica (Arial)"], ["times", "Times"], ["courier", "Courier"]]
const ALIGNMENTS = [["left", "Left"], ["center", "Center"], ["right", "Right"]]
const PAGES = [["every", "Every page"], ["first", "First page only"], ["last", "Last page only"]]
const PLACES = [["fixed", "At a fixed place on the page"], ["follow", "Right after the item table"]]
const LINES = [["header", "Heading lines"], ["rows", "Line between rows"], ["grid", "Full grid"], ["none", "No lines"]]
const TOTAL_FIELDS = ["grossAmount", "discountAmount", "regularDiscountAmount", "extraDiscountAmount", "totalAmount", "itemCount", "totalQuantity", "recordCount"]
const WITHOUT_LABEL = ["companyName", "companyAddress"]

const createTextItem = (documentType, key) => ({
  type: "text",
  text: WITHOUT_LABEL.includes(key) ? `{${key}}` : `${DOCUMENT_TYPES[documentType].fields[key]}: {${key}}`,
  w: 60,
  h: 5,
  ...(TOTAL_FIELDS.includes(key) ? { pages: "last", follow: true } : {}),
})

export function AddPanel({ documentType, hasTable, onAdd, onAddImage }) {
  const { fields } = DOCUMENT_TYPES[documentType]
  const shapes = [
    ["Text", { type: "text", text: "Your text", w: 50, h: 5 }],
    ["Line", { type: "line", w: 60, h: 0 }],
    ["Box", { type: "box", w: 60, h: 20 }],
    ...(hasTable ? [] : [["Item table", { type: "table" }]]),
  ]
  const renderItem = (label, item) => (
    <button
      key={label}
      type="button"
      draggable
      onDragStart={(event) => event.dataTransfer.setData("application/x-design-item", JSON.stringify(item))}
      onClick={() => onAdd(item)}
      className={`${panelButtonClass} text-left cursor-grab`}
    >
      {label}
    </button>
  )
  return (
    <>
      <p className="text-xs text-slate-500 mb-4">Click to add, or drag onto the page.</p>
      <Section title="Basic">
        <div className="grid grid-cols-2 gap-2">
          {shapes.map(([label, item]) => renderItem(label, item))}
          <button type="button" onClick={onAddImage} className={`${panelButtonClass} text-left`}>Logo or image</button>
        </div>
      </Section>
      <Section title="Values filled in by the app">
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(fields).map(([key, label]) => renderItem(label, createTextItem(documentType, key)))}
        </div>
      </Section>
    </>
  )
}

function PositionFields({ design, id, item, onChange }) {
  const setPosition = (key) => (value) =>
    onChange((current) => (id === TABLE_ID ? updateTable(current, { [key]: value }) : updateElements(current, [id], () => ({ [key]: value }))), `${id}-${key}`)
  const setSize = (key) => (value) => onChange((current) => setItemSize(current, id, { [key]: value }), `${id}-${key}`)
  return (
    <div className="grid grid-cols-2 gap-2">
      <NumberField label="From left (mm)" value={item.x} min={-500} onChange={setPosition("x")} />
      <NumberField label={item.follow ? "Below table (mm)" : "From top (mm)"} value={item.y} min={item.follow || id === TABLE_ID ? 0 : -500} onChange={setPosition("y")} />
      <NumberField label="Width (mm)" value={item.w} onChange={setSize("w")} />
      {!(id === TABLE_ID && design.page.continuous) && <NumberField label="Height (mm)" value={item.h} onChange={setSize("h")} />}
    </div>
  )
}

export function ElementPanel({ documentType, design, element, shown, onChange }) {
  const { id, type } = element
  const set = (key) => (value) => onChange((current) => updateElements(current, [id], () => ({ [key]: value })), `${id}-${key}`)
  const { fields } = DOCUMENT_TYPES[documentType]
  return (
    <>
      {type === "text" && (
        <Section title="Text">
          <TextArea label="Text" hint="Names in { } are replaced with the real value." value={element.text} onChange={set("text")} />
          <SelectField
            label="Insert a value"
            value=""
            onChange={(key) => key && set("text")(`${element.text}{${key}}`)}
            options={[["", "Choose..."], ...Object.entries(fields)]}
          />
          <div className="grid grid-cols-2 gap-2">
            <SelectField label="Font" value={element.family} onChange={set("family")} options={FONTS} />
            <NumberField label="Font size" value={element.size} min={4} max={100} onChange={set("size")} />
            <SelectField label="Alignment" value={element.align} onChange={set("align")} options={ALIGNMENTS} />
            <ColorField label="Colour" value={element.color} onChange={set("color")} />
          </div>
          <div className="flex gap-5">
            <CheckField label="Bold" checked={element.bold} onChange={set("bold")} />
            <CheckField label="Italic" checked={element.italic} onChange={set("italic")} />
          </div>
          <CheckField label="Shrink long text to fit" checked={element.fit} onChange={set("fit")} />
        </Section>
      )}
      {(type === "line" || type === "box") && (
        <Section title={type === "line" ? "Line" : "Box"}>
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="Line thickness" value={element.thickness} max={10} step={0.25} onChange={set("thickness")} />
            <ColorField label="Line colour" value={element.color} onChange={set("color")} />
          </div>
          {type === "line" ? (
            <CheckField label="Dashed" checked={element.dashed} onChange={set("dashed")} />
          ) : (
            <>
              <CheckField label="Fill the box" checked={Boolean(element.fill)} onChange={(isFilled) => set("fill")(isFilled ? "#f0f0f0" : "")} />
              {element.fill && <ColorField label="Fill colour" value={element.fill} onChange={set("fill")} />}
            </>
          )}
        </Section>
      )}
      <Section title="Where it shows">
        <SelectField label="Pages" value={element.pages} onChange={set("pages")} options={PAGES} />
        {!design.page.continuous && (
          <SelectField
            label="Place"
            value={element.follow ? "follow" : "fixed"}
            onChange={(place) => onChange((current) => setFollow(current, id, place === "follow", shown))}
            options={PLACES}
          />
        )}
      </Section>
      <Section title="Position and size">
        <PositionFields design={design} id={id} item={element} onChange={onChange} />
        {type !== "line" && (
          <CheckField
            label="Change width and height together"
            hint={type === "text" ? "The font size changes with it." : undefined}
            checked={element.keepRatio}
            onChange={set("keepRatio")}
          />
        )}
        {type === "line" && (
          <button
            type="button"
            className={panelButtonClass}
            onClick={() => onChange((current) => updateElements(current, [id], ({ w, h }) => ({ w: h, h: w })))}
          >
            Turn the line
          </button>
        )}
      </Section>
    </>
  )
}

export function TablePanel({ documentType, design, onChange }) {
  const { table } = design
  const knownColumns = DOCUMENT_TYPES[documentType].columns
  const set = (key) => (value) => onChange((current) => updateTable(current, { [key]: value }), `table-${key}`)
  const changeColumns = (update, step) => onChange((current) => updateTable(current, { columns: update(current.table.columns) }), step)
  const setColumn = (key, name) => (value) =>
    changeColumns((columns) => columns.map((column) => (column.key === key ? { ...column, [name]: value } : column)), `column-${key}-${name}`)
  const moveColumn = (index, offset) =>
    changeColumns((columns) => {
      const next = [...columns]
      const [column] = next.splice(index, 1)
      next.splice(index + offset, 0, column)
      return next
    })
  const [newKey, setNewKey] = useState(null)
  const values = getColumnValues(documentType)
  const addOwnColumn = () => {
    const key = `custom-${Date.now()}`
    changeColumns((columns) => [...columns, { key, label: "New column", text: "", lightLines: true, width: 25, align: "left", bold: false, size: 0 }])
    setNewKey(key)
  }
  const unused = Object.keys(knownColumns).filter((key) => !table.columns.some((column) => column.key === key))

  return (
    <>
      <Section title={`Columns (${table.columns.length})`}>
        {table.columns.map((column, index) => {
          const name = isCustomColumn(column.key) ? column.label || "Column without heading" : getColumnName(documentType, column.key)
          const content = getColumnText(column)
          return (
            <details key={column.key} open={column.key === newKey || undefined} className="border border-slate-200 rounded-lg bg-white">
              <summary className="px-3 py-2 text-sm font-medium text-slate-800 cursor-pointer">{name}</summary>
              <div className="px-3 pb-3 space-y-2">
                <TextArea label="Shows" hint="Mix values and your own text. Press Enter for a new line in the same cell." value={content} onChange={setColumn(column.key, "text")} />
                <SelectField
                  label="Insert a value"
                  value=""
                  onChange={(key) => key && setColumn(column.key, "text")(`${content}${content && !/\s$/.test(content) ? " " : ""}{${key}}`)}
                  options={[["", "Choose..."], ...values]}
                />
                {content.includes("\n") && (
                  <CheckField label="Lighter text after the first line" checked={column.lightLines !== false} onChange={setColumn(column.key, "lightLines")} />
                )}
                <div className="grid grid-cols-2 gap-2">
                  <TextInput label="Heading" value={column.label} onChange={setColumn(column.key, "label")} />
                  <SelectField label="Alignment" value={column.align} onChange={setColumn(column.key, "align")} options={ALIGNMENTS} />
                  <NumberField label="Width share" value={column.width} min={1} max={1000} onChange={setColumn(column.key, "width")} />
                  <NumberField label="Font size (0 = same)" value={column.size} max={100} onChange={(size) => (size === 0 || size >= 4) && setColumn(column.key, "size")(size)} />
                </div>
                <CheckField label="Bold" checked={column.bold} onChange={setColumn(column.key, "bold")} />
                <div className="flex gap-2">
                  <button type="button" className={panelButtonClass} disabled={index === 0} onClick={() => moveColumn(index, -1)} aria-label={`Move ${name} left`}>← Left</button>
                  <button type="button" className={panelButtonClass} disabled={index === table.columns.length - 1} onClick={() => moveColumn(index, 1)} aria-label={`Move ${name} right`}>Right →</button>
                  <button type="button" className={`${panelButtonClass} text-red-600`} disabled={table.columns.length === 1} onClick={() => changeColumns((columns) => columns.filter(({ key }) => key !== column.key))} aria-label={`Remove ${name}`}>Remove</button>
                </div>
              </div>
            </details>
          )
        })}
        <button type="button" className={`${panelButtonClass} w-full`} onClick={addOwnColumn}>New column with your own values</button>
        {unused.length > 0 && (
          <SelectField
            label="Add a ready-made column"
            value=""
            onChange={(key) => key && changeColumns((columns) => [...columns, { key, bold: false, size: 0, ...knownColumns[key] }])}
            options={[["", "Choose..."], ...unused.map((key) => [key, getColumnName(documentType, key)])]}
          />
        )}
      </Section>
      <Section title="Rows">
        {!design.page.continuous && <p className="text-xs text-slate-500">The items fill the dashed frame. Resize it to leave more or less room for them.</p>}
        <div className="grid grid-cols-2 gap-2">
          {!design.page.continuous && <NumberField label="Most rows per page" hint="0 = as many as fit" value={table.maxRows} max={1000} step={1} onChange={(rows) => set("maxRows")(Math.round(rows))} />}
          <NumberField label="Space in rows (mm)" value={table.rowPadding} max={50} step={0.1} onChange={set("rowPadding")} />
        </div>
      </Section>
      <Section title="Style">
        <div className="grid grid-cols-2 gap-2">
          <SelectField label="Font" value={table.family} onChange={set("family")} options={FONTS} />
          <SelectField label="Lines" value={table.lines} onChange={set("lines")} options={LINES} />
          <NumberField label="Font size" value={table.size} min={4} max={100} onChange={set("size")} />
          <NumberField label="Heading size" value={table.headerSize} min={4} max={100} onChange={set("headerSize")} />
          <NumberField label="Line thickness" value={table.thickness} max={10} step={0.25} onChange={set("thickness")} />
          <ColorField label="Colour" value={table.color} onChange={set("color")} />
        </div>
        <CheckField label="Italic" checked={table.italic} onChange={set("italic")} />
        <CheckField label="Dashed lines" checked={table.dashed} onChange={set("dashed")} />
        <CheckField label="Show column headings" checked={table.showHeader} onChange={set("showHeader")} />
      </Section>
      <Section title="Position and size">
        <PositionFields design={design} id={TABLE_ID} item={table} onChange={onChange} />
        {!design.page.continuous && (
          <CheckField label="Start higher on later pages" hint="Uses the space of things that are only on the first page." checked={table.moveUp} onChange={set("moveUp")} />
        )}
      </Section>
    </>
  )
}

export function PagePanel({ design, printer, onChange }) {
  const { page } = design
  const setPage = (changes, step) => onChange((current) => ({ ...current, page: { ...current.page, ...changes } }), step)
  const setNumber = (key) => (value) => setPage({ [key]: value }, `page-${key}`)
  const isThermal = printer === "thermal"
  const presets = isThermal ? PAPER_WIDTHS.map((width) => ({ label: `${width} mm`, width })) : PAGE_SIZES
  const isPreset = (preset) => preset.width === page.width && (isThermal || preset.height === page.height)

  return (
    <>
      <Section title={isThermal ? "Thermal paper" : "Page size"}>
        <div className="flex flex-wrap gap-2">
          {presets.map(({ label, ...size }) => (
            <button key={label} type="button" aria-pressed={isPreset(size)} onClick={() => setPage(size)} className={`${panelButtonClass} ${isPreset(size) ? "!border-blue-600 !text-blue-700" : ""}`}>
              {label}
            </button>
          ))}
        </div>
        {isThermal && (
          <SelectField
            label="Paper length"
            value={page.continuous ? "continuous" : "fixed"}
            onChange={(length) => setPage({ continuous: length === "continuous" })}
            options={[["continuous", "Continuous: as long as the bill"], ["fixed", "Fixed length"]]}
          />
        )}
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="Width (mm)" value={page.width} min={20} max={1000} step={1} onChange={setNumber("width")} />
          {!page.continuous && <NumberField label="Length (mm)" value={page.height} min={20} max={2000} step={1} onChange={setNumber("height")} />}
          <NumberField label="Margin (mm)" value={page.margin} max={100} onChange={setNumber("margin")} />
        </div>
        {!isThermal && (
          <button type="button" className={panelButtonClass} onClick={() => setPage({ width: page.height, height: page.width })}>
            Turn the page
          </button>
        )}
      </Section>
      <Section title="After changing the size">
        <p className="text-xs text-slate-500">Stretches or shrinks everything sideways to fill the page between its margins.</p>
        <button type="button" className={panelButtonClass} onClick={() => onChange(fitToPage)}>Fit to page width</button>
      </Section>
    </>
  )
}
