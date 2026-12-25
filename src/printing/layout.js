/**
 * Places a document on its pages. The design screen and the PDFs both draw what this returns, so
 * they always look the same. Designs are in millimetres; the result is in points, measured from
 * the top left corner of the page.
 */
export const POINTS_PER_MM = 72 / 25.4
const LINE_HEIGHT = 1.2
const BASELINE = 0.82 // of the font size, below the top of the line
const MIN_FONT_SIZE = 4
const CELL_PADDING = 1.5
const NOTE_COLOR = "#4d4d4d"
const MIN_PAPER_LENGTH = 40 * POINTS_PER_MM // of continuous paper without an item table

export const getFontKey = ({ family, bold, italic }) => `${family}${bold ? "-bold" : ""}${italic ? "-italic" : ""}`

/** Puts the values into a text such as "Date: {billDate}". Null when every value in it is empty. */
export function fillText(text, fields) {
  let found = 0
  let filled = 0
  const result = text.replace(/\{(\w+)\}/g, (placeholder, key) => {
    if (!Object.hasOwn(fields, key)) return placeholder
    found += 1
    const value = String(fields[key] ?? "")
    if (value) filled += 1
    return value
  })
  return found > 0 && filled === 0 ? null : result
}

const EMPTY = "\0"

/**
 * Puts a row's values into the text of a column. Lines without any value are left out, and so are
 * the brackets and separators around an empty value: "{company} - {packSize}" can become "Acme".
 */
export function fillCellText(text, cells) {
  let hasDash = false
  const lines = text.split(/\r?\n/).flatMap((line) => {
    let found = 0
    let filled = 0
    const result = line.replace(/\{(\w+)\}/g, (placeholder, key) => {
      if (!Object.hasOwn(cells, key)) return placeholder
      found += 1
      const cell = cells[key]
      const value = String((typeof cell === "object" ? cell?.text : cell) ?? "")
      if (value === "-") hasDash = true
      if (value === "" || value === "-") return EMPTY
      filled += 1
      return value
    })
    if (found > 0 && filled === 0) return []
    return result
      .replace(/[([]\s*\0\s*[)\]]/g, EMPTY)
      .replace(/[\s\-–/|,;+·]*\0/g, (match, offset, all) => (offset === 0 || "([".includes(all[offset - 1]) ? EMPTY : ""))
      .replace(/\0[\s\-–/|,;+·]*/g, "")
  })
  return lines.length === 0 && hasDash ? "-" : lines.join("\n")
}

/** What a column shows in a row, as { text, note }. The note is printed lighter, below the text. */
function getCell(column, row) {
  const cell = row.cells?.[column.key] ?? ""
  if (row.type !== "item") return { text: String(cell) }
  const standard = typeof cell === "object" ? [cell.text, cell.note].filter(Boolean).join("\n") : String(cell)
  const text = typeof column.text === "string" ? fillCellText(column.text, row.cells) : standard
  if (column.lightLines === false) return { text }
  const [first, ...others] = text.split("\n")
  return { text: first, note: others.join("\n") }
}

function wrapText(text, maxWidth, width) {
  const lines = []
  for (const paragraph of String(text).split(/\r?\n/)) {
    let line = ""
    for (const word of paragraph.split(" ")) {
      const longer = line ? `${line} ${word}` : word
      if (line && width(longer) > maxWidth) {
        lines.push(line)
        line = word
      } else {
        line = longer
      }
    }
    lines.push(line)
  }
  return lines
}

/** Wrap a text, making it smaller until its longest word (and, with a maxHeight, all of it) fits */
function fitText(text, { size, fontKey, maxWidth, maxHeight = Infinity }, measure) {
  for (let fittingSize = size; ; fittingSize -= 0.25) {
    const width = (part) => measure(part, fontKey, fittingSize)
    const lines = wrapText(text, maxWidth, width)
    const fits = lines.length * fittingSize * LINE_HEIGHT <= maxHeight + 1 && lines.every((line) => width(line) <= maxWidth + 0.1)
    if (fits || fittingSize <= MIN_FONT_SIZE) return { lines, size: fittingSize }
  }
}

const alignText = (line, { x, w, align, fontKey, size }, measure) => {
  if (align === "left") return x
  const free = w - measure(line, fontKey, size)
  return align === "center" ? x + free / 2 : x + free
}

function drawElement(element, box, text, measure) {
  const { color } = element
  if (element.type === "image") return element.src ? [{ kind: "image", ...box, src: element.src }] : []
  if (element.type === "box") return [{ kind: "rect", ...box, color, thickness: element.thickness, fill: element.fill || null }]
  if (element.type === "line") {
    const isVertical = box.h > box.w
    return [{ kind: "line", x1: box.x, y1: box.y, x2: isVertical ? box.x : box.x + box.w, y2: isVertical ? box.y + box.h : box.y, color, thickness: element.thickness, dashed: element.dashed }]
  }
  const fontKey = getFontKey(element)
  const { lines, size } = element.fit
    ? fitText(text, { size: element.size, fontKey, maxWidth: box.w, maxHeight: box.h }, measure)
    : { lines: wrapText(text, box.w, (part) => measure(part, fontKey, element.size)), size: element.size }
  return lines.map((line, index) => ({
    kind: "text",
    text: line,
    x: alignText(line, { ...box, align: element.align, fontKey, size }, measure),
    y: box.y + size * (BASELINE + index * LINE_HEIGHT),
    size,
    fontKey,
    color,
  }))
}

// ── Table ────────────────────────────────────────────────────────

function getColumns(table) {
  const total = table.columns.reduce((sum, column) => sum + column.width, 0) || 1
  let x = table.x
  return table.columns.map((column) => {
    const w = (column.width / total) * table.w
    const placed = { ...column, x: x + CELL_PADDING, w: w - CELL_PADDING * 2, left: x }
    x += w
    return placed
  })
}

/** A row with its texts wrapped and its height known, ready to be put on a page */
function prepareRow(row, table, columns, measure) {
  const isItem = row.type === "item"
  const parts = []
  const addText = (text, options) => {
    const fitted = fitText(text, { ...options, maxWidth: options.w }, measure)
    parts.push({ ...options, ...fitted })
    return fitted.lines.length * fitted.size * LINE_HEIGHT
  }

  let height = 0
  if (!isItem && row.text) {
    const size = row.type === "group" ? table.size + 1 : table.size
    const hasAmount = Object.keys(row.cells || {}).length > 0
    height = addText(row.text, { x: table.x + CELL_PADDING, w: (hasAmount ? table.w * 0.7 : table.w) - CELL_PADDING * 2, size, fontKey: getFontKey({ ...table, bold: true }), align: "left", offset: 0 })
  }
  for (const column of columns) {
    const { text, note } = getCell(column, row)
    if (!text && !note) continue
    const size = column.size || table.size
    const style = { x: column.x, w: column.w, size, align: column.align }
    let cellHeight = addText(text, { ...style, fontKey: getFontKey({ ...table, bold: column.bold || !isItem }), offset: 0 })
    if (note) cellHeight += addText(note, { ...style, fontKey: getFontKey({ ...table, bold: false }), color: NOTE_COLOR, offset: cellHeight })
    height = Math.max(height, cellHeight)
  }

  const largest = Math.max(table.size, ...parts.filter((part) => part.offset === 0).map((part) => part.size))
  return { type: row.type, parts, largest, height: Math.max(height, largest * LINE_HEIGHT) + table.rowPadding * 2 }
}

function drawRow(row, top, table, measure) {
  // All cells of a row start on the same line, whatever their font sizes are
  const firstBaseline = top + table.rowPadding + row.largest * BASELINE
  return row.parts.flatMap((part) =>
    part.lines.map((line, index) => ({
      kind: "text",
      text: line,
      x: alignText(line, part, measure),
      y: firstBaseline + part.offset + index * part.size * LINE_HEIGHT,
      size: part.size,
      fontKey: part.fontKey,
      color: part.color || table.color,
    })),
  )
}

function drawTable(table, columns, header, rows, top, isLast, measure) {
  const operations = []
  const right = table.x + table.w
  const horizontal = (y, options = {}) =>
    operations.push({ kind: "line", x1: table.x, y1: y, x2: right, y2: y, color: table.color, thickness: table.thickness, dashed: table.dashed, ...options })
  const hasLines = table.lines !== "none"

  if (hasLines) horizontal(top)
  let y = top
  if (header) {
    operations.push(...drawRow(header, y, table, measure))
    y += header.height
    if (hasLines) horizontal(y)
  }
  rows.forEach((row, index) => {
    if (row.type === "subtotal" && hasLines) {
      horizontal(y, { color: "#8c8c8c", thickness: 0.5 })
      horizontal(y + row.height, { color: "#8c8c8c", thickness: 0.5 })
    } else if (index > 0 && (table.lines === "rows" || table.lines === "grid")) {
      horizontal(y)
    }
    operations.push(...drawRow(row, y, table, measure))
    y += row.height
  })
  if (rows.length > 0 && (table.lines === "grid" || (hasLines && isLast))) horizontal(y)
  if (table.lines === "grid") {
    for (const x of [...columns.map((column) => column.left), right]) {
      operations.push({ kind: "line", x1: x, y1: top, x2: x, y2: y, color: table.color, thickness: table.thickness, dashed: table.dashed })
    }
  }
  return { operations, bottom: y }
}

// ── Pages ────────────────────────────────────────────────────────

/**
 * Decide which rows go on which page. getRoom(pageIndex, isLast) gives the height left for rows.
 * When the last rows fill a page and leave no room for the totals, the last row moves on to the
 * next page with them, so that the totals never stand alone.
 */
export function splitRows(rows, getRoom, maxRows = Infinity) {
  const fits = (start, end, pageIndex, isLast) => {
    if (end === start) return true
    if (end - start > maxRows) return false
    const height = rows.slice(start, end).reduce((sum, row) => sum + row.height, 0)
    return height <= getRoom(pageIndex, isLast) + 0.01
  }

  const pages = []
  let start = 0
  while (!fits(start, rows.length, pages.length, true)) {
    let end = start + 1 // a row taller than the page still has to go somewhere
    while (end < rows.length && fits(start, end + 1, pages.length, false)) end += 1
    if (end === rows.length) {
      if (end - start === 1 || !fits(end - 1, end, pages.length + 1, true)) {
        pages.push([start, end], [end, end])
        return pages
      }
      end -= 1
    }
    // A group name stays with the first row of its group
    while (end - start > 1 && rows[end - 1].type === "group") end -= 1
    pages.push([start, end])
    start = end
  }
  pages.push([start, rows.length])
  return pages
}

/** How far everything above the table moves up once the first-page-only things are gone */
function getMoveUp(aboveTable, table, margin) {
  const firstOnly = aboveTable.filter((element) => element.pages === "first")
  const repeated = aboveTable.filter((element) => element.pages === "every")
  if (!table.moveUp || firstOnly.length === 0) return (y) => y

  const starts = [...aboveTable.map((element) => element.y), table.y]
  const removed = firstOnly.map(({ y, h }) => [y, Math.min(...starts.filter((start) => start >= y + h), table.y)])
  const edges = [...new Set([...removed.flat(), ...repeated.flatMap(({ y, h }) => [y, y + h])])].sort((a, b) => a - b)
  const isInside = (middle, intervals) => intervals.some(([from, to]) => middle > from && middle < to)
  const gaps = edges.slice(1).map((to, index) => [edges[index], to]).filter(([from, to]) => {
    const middle = (from + to) / 2
    return isInside(middle, removed) && !isInside(middle, repeated.map(({ y, h }) => [y, y + h]))
  })
  const moveUp = (y) => y - gaps.reduce((sum, [from, to]) => sum + Math.max(0, Math.min(y, to) - from), 0)
  const top = Math.min(...[...repeated, table].map((element) => moveUp(element.y)))
  return (y) => moveUp(y) + Math.max(0, margin - top)
}

const toPoints = (item, keys) => ({ ...item, ...Object.fromEntries(keys.map((key) => [key, item[key] * POINTS_PER_MM])) })

/**
 * @param design a design (see designs.js)
 * @param data { fields, rows }, with rows as { type: "item" | "group" | "subtotal", text, cells }
 * @param measure (text, fontKey, size) => width in points
 * @returns pages as { width, height, operations, boxes, tableEnd }. boxes tell the design screen
 *   where each element ended up.
 */
export function layoutDocument(design, data, measure) {
  const { continuous } = design.page
  const page = toPoints(design.page, ["width", "height", "margin"])
  const placedTable = toPoints(design.table, ["x", "y", "w", "h", "rowPadding"])
  // Without a table, its place stays as a line without height that things can still follow
  const { hidden } = design.table
  const table = hidden ? { ...placedTable, h: 0, columns: [], lines: "none", showHeader: false } : placedTable
  const elements = design.elements.map((element) => toPoints(element, ["x", "y", "w", "h"]))
  const tableBottom = table.y + table.h

  const aboveTable = elements.filter((element) => !element.follow && (hidden || element.y < table.y))
  let belowTable = elements.filter((element) => !element.follow && !hidden && element.y >= table.y)
  let following = elements.filter((element) => element.follow)
  if (continuous) {
    // The paper is as long as the bill, so everything below the table follows it
    const start = Math.min(tableBottom, ...belowTable.map((element) => element.y))
    const followingHeight = Math.max(0, ...following.map((element) => element.y + element.h))
    following = [...following, ...belowTable.map((element) => ({ ...element, y: element.y - start + followingHeight }))]
    belowTable = []
  }

  const isShown = (element, isFirst, isLast) => element.pages === "every" || (element.pages === "first" ? isFirst : isLast)
  const moveUp = getMoveUp(aboveTable, table, page.margin)
  const getTop = (pageIndex, y) => (pageIndex === 0 ? y : moveUp(y))

  const columns = getColumns(table)
  const header = table.showHeader
    ? prepareRow({ type: "header", text: "", cells: Object.fromEntries(columns.map((column) => [column.key, column.label])) }, { ...table, size: table.headerSize }, columns.map((column) => ({ ...column, size: undefined })), measure)
    : null
  const rows = (hidden ? [] : data.rows).map((row) => prepareRow(row, table, columns, measure))

  const getRoom = (pageIndex, isLast) => {
    if (continuous) return Infinity
    const isFirst = pageIndex === 0
    // Things for the last page only may use the lower part of the table's area on that page
    const blocking = isLast ? belowTable.filter((element) => element.pages === "last" && element.x < table.x + table.w && element.x + element.w > table.x) : []
    const bottom = Math.min(tableBottom, ...blocking.map((element) => element.y))
    const followingHeight = Math.max(0, ...following.filter((element) => isShown(element, isFirst, isLast)).map((element) => element.y + element.h))
    return bottom - getTop(pageIndex, table.y) - (header?.height || 0) - followingHeight
  }

  const ranges = splitRows(rows, getRoom, continuous || !table.maxRows ? Infinity : table.maxRows)
  return ranges.map(([start, end], pageIndex) => {
    const isFirst = pageIndex === 0
    const isLast = pageIndex === ranges.length - 1
    const fields = { ...data.fields, page: pageIndex + 1, pages: ranges.length }
    const tableTop = getTop(pageIndex, table.y)
    // A page that is left with only the totals doesn't need the column headings
    const isEmptyPage = start === end && rows.length > 0
    const drawnTable = isEmptyPage
      ? { operations: [], bottom: tableTop }
      : drawTable(table, columns, header, rows.slice(start, end), tableTop, isLast, measure)

    const boxes = []
    const place = (element, y) => {
      if (!isShown(element, isFirst, isLast)) return []
      const text = element.type === "text" ? fillText(element.text, fields) : null
      if (element.type === "text" && text === null) return []
      const box = { x: element.x, y, w: element.w, h: element.h }
      boxes.push({ id: element.id, ...box })
      return drawElement(element, box, text, measure)
    }
    // Boxes first, so that a filled box never hides a text
    const placed = [
      ...aboveTable.map((element) => [element, getTop(pageIndex, element.y)]),
      ...belowTable.map((element) => [element, element.y]),
      ...following.map((element) => [element, drawnTable.bottom + element.y]),
    ]
    const drawAll = (wantBoxes) => placed.filter(([element]) => (element.type === "box") === wantBoxes).flatMap(([element, y]) => place(element, y))
    const operations = [...drawAll(true), ...drawnTable.operations, ...drawAll(false)]

    const tableHeight = continuous ? drawnTable.bottom - tableTop : tableBottom - tableTop
    if (!hidden) boxes.push({ id: "table", x: table.x, y: tableTop, w: table.w, h: tableHeight })
    const usedHeight = Math.max(0, ...boxes.map((box) => box.y + box.h)) + page.margin
    const height = !continuous ? page.height : hidden ? Math.max(MIN_PAPER_LENGTH, usedHeight) : usedHeight
    return { width: page.width, height, operations, boxes, tableEnd: drawnTable.bottom, rowCount: end - start }
  })
}
