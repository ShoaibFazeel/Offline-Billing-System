import { DOCUMENT_TYPES, isCustomColumn } from "./documentTypes.js"
import { createDefaultDesign } from "./defaultDesigns.js"

export const PAGE_SIZES = [
  { label: "A4", width: 210, height: 297 },
  { label: "A5", width: 148, height: 210 },
  { label: "A6", width: 105, height: 148 },
  { label: "Letter", width: 215.9, height: 279.4 },
  { label: "Legal", width: 215.9, height: 355.6 },
]
export const PAPER_WIDTHS = [58, 80, 110]

const oneOf = (value, allowed) => (allowed.includes(value) ? value : allowed[0])
const number = (value, min, max, fallback) => (Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback)
const color = (value, fallback = "#000000") => (/^#[0-9a-f]{6}$/i.test(value) ? value : fallback)
const text = (value, fallback = "") => (typeof value === "string" ? value.slice(0, 2000) : fallback)

const checkElement = (element, index) => ({
  id: text(element?.id) || `element-${index}`,
  type: oneOf(element?.type, ["text", "line", "box", "image"]),
  text: text(element?.text),
  src: /^data:image\/(png|jpeg);base64,[a-z0-9+/=]+$/i.test(element?.src) ? element.src : "",
  x: number(element?.x, -500, 1000, 0),
  y: number(element?.y, element?.follow ? 0 : -500, 2000, 0),
  w: number(element?.w, 0, 1000, 20),
  h: number(element?.h, 0, 2000, 5),
  pages: oneOf(element?.pages, ["every", "first", "last"]),
  follow: element?.follow === true,
  keepRatio: element?.keepRatio === true,
  size: number(element?.size, 4, 100, 9),
  family: oneOf(element?.family, ["helvetica", "times", "courier"]),
  bold: element?.bold === true,
  italic: element?.italic === true,
  align: oneOf(element?.align, ["left", "center", "right"]),
  fit: element?.fit !== false,
  color: color(element?.color),
  fill: element?.fill ? color(element.fill, "") : "",
  thickness: number(element?.thickness, 0, 10, 0.5),
  dashed: element?.dashed === true,
})

/** A complete design with only valid values, whatever a file contains */
export function checkDesign(documentType, design) {
  if (!design || typeof design !== "object" || !Array.isArray(design.elements) || !Array.isArray(design.table?.columns)) {
    throw new Error("This is not a valid design")
  }
  const { page = {}, table } = design
  const knownColumns = DOCUMENT_TYPES[documentType].columns
  return {
    page: {
      width: number(page.width, 20, 1000, 210),
      height: number(page.height, 20, 2000, 297),
      continuous: page.continuous === true,
      margin: number(page.margin, 0, 100, 5),
    },
    table: {
      hidden: table.hidden === true,
      x: number(table.x, -500, 1000, 5),
      y: number(table.y, 0, 2000, 40),
      w: number(table.w, 10, 1000, 100),
      h: number(table.h, 10, 2000, 100),
      columns: table.columns
        .filter((column, index, all) => (Object.hasOwn(knownColumns, column?.key) || isCustomColumn(column?.key)) && all.findIndex((other) => other?.key === column.key) === index)
        .map((column) => ({
          key: column.key,
          label: text(column.label, knownColumns[column.key]?.label),
          text: typeof column.text === "string" ? text(column.text) : null, // null: what this column normally shows
          lightLines: column.lightLines !== false,
          width: number(column.width, 1, 1000, 20),
          align: oneOf(column.align, ["left", "center", "right"]),
          bold: column.bold === true,
          size: column.size ? number(column.size, 4, 100, 0) : 0,
        })),
      size: number(table.size, 4, 100, 9),
      headerSize: number(table.headerSize, 4, 100, 9),
      family: oneOf(table.family, ["helvetica", "times", "courier"]),
      italic: table.italic === true,
      color: color(table.color),
      thickness: number(table.thickness, 0, 10, 0.5),
      lines: oneOf(table.lines, ["header", "rows", "grid", "none"]),
      dashed: table.dashed === true,
      rowPadding: number(table.rowPadding, 0, 50, 0.5),
      maxRows: Math.round(number(table.maxRows, 0, 1000, 0)),
      showHeader: table.showHeader !== false,
      moveUp: table.moveUp !== false,
    },
    elements: design.elements.slice(0, 500).map(checkElement),
  }
}

const createDefaultSettings = (documentType) => ({
  printer: "normal",
  normal: createDefaultDesign(documentType, "normal"),
  thermal: createDefaultDesign(documentType, "thermal"),
})

/** The settings of every document. What was never saved, or can't be read, is the default. */
export function completeSettings(saved) {
  return Object.fromEntries(
    Object.keys(DOCUMENT_TYPES).map((documentType) => {
      const settings = createDefaultSettings(documentType)
      const stored = saved?.[documentType]
      for (const printer of ["normal", "thermal"]) {
        try {
          if (stored?.[printer]) settings[printer] = checkDesign(documentType, stored[printer])
        } catch (error) {
          console.error(`Using the default ${printer} design for ${documentType}:`, error)
        }
      }
      if (stored?.printer === "thermal") settings.printer = "thermal"
      return [documentType, settings]
    }),
  )
}

const FILE_TYPE = "offline-billing-designs"

export const toDesignFile = (settings) => JSON.stringify({ type: FILE_TYPE, version: 1, documents: settings }, null, 2)

/** Reads a file made by toDesignFile; throws when it is something else */
export function readDesignFile(content) {
  let file
  try {
    file = JSON.parse(content)
  } catch {
    file = null
  }
  if (file?.type !== FILE_TYPE || !file.documents) throw new Error("This file does not contain bill designs")
  for (const documentType of Object.keys(DOCUMENT_TYPES)) {
    const stored = file.documents[documentType]
    for (const printer of ["normal", "thermal"]) if (stored?.[printer]) checkDesign(documentType, stored[printer])
  }
  return completeSettings(file.documents)
}
