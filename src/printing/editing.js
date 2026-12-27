/** The changes that the design screen makes to a design. All sizes are in millimetres. */
export const TABLE_ID = "table"
const MIN_SIZE = 1
const MIN_TABLE_WIDTH = 20
const MIN_TABLE_HEIGHT = 10

const round = (value) => Math.round(value * 100) / 100
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

export const updateTable = (design, changes) => ({ ...design, table: { ...design.table, ...changes } })
export const updateElements = (design, ids, getChanges) => ({
  ...design,
  elements: design.elements.map((element) => (ids.includes(element.id) ? { ...element, ...getChanges(element) } : element)),
})

/**
 * @param shown where things are on the page now: { boxes: { id: { x, y, w, h } }, tableEnd }.
 *   On continuous paper, things dragged below the table are attached to its end, and the other way round.
 */
export function moveItems(design, ids, dx, dy, shown) {
  const { table, page } = design
  const moved = updateElements(design, ids, (element) => {
    const x = round(element.x + dx)
    const box = shown?.boxes[element.id]
    if (page.continuous && box && !ids.includes(TABLE_ID)) {
      const top = box.y + dy
      const follow = top + element.h / 2 > (table.y + shown.tableEnd) / 2
      return { x, follow, y: round(follow ? Math.max(0, top - shown.tableEnd) : clamp(top, 0, Math.max(0, table.y - 0.1))) }
    }
    const y = round(element.y + dy)
    return { x, y: element.follow ? Math.max(0, y) : y }
  })
  return ids.includes(TABLE_ID) ? updateTable(moved, { x: round(table.x + dx), y: round(Math.max(0, table.y + dy)) }) : moved
}

function resizeBox(box, handle, dx, dy, { minWidth, minHeight, keepRatio }) {
  let w = box.w + (handle.includes("e") ? dx : handle.includes("w") ? -dx : 0)
  let h = box.h + (handle.includes("s") ? dy : handle.includes("n") ? -dy : 0)
  let scale = 1
  if (keepRatio && box.w > 0 && box.h > 0) {
    const scales = [w / box.w, h / box.h]
    scale = scales.reduce((best, value) => (Math.abs(value - 1) > Math.abs(best - 1) ? value : best), 1)
    scale = Math.max(scale, minWidth / box.w, minHeight / box.h)
    w = box.w * scale
    h = box.h * scale
  }
  w = Math.max(minWidth, w)
  h = Math.max(minHeight, h)
  return {
    x: round(handle.includes("w") ? box.x + box.w - w : box.x),
    y: round(handle.includes("n") ? box.y + box.h - h : box.y),
    w: round(w),
    h: round(h),
    scale,
  }
}

/** handle: the side or corner that moves, as "n", "e", "s", "w", "ne", ... */
export function resizeItem(design, id, handle, dx, dy) {
  if (id === TABLE_ID) {
    const { x, y, w, h } = resizeBox(design.table, handle, dx, dy, { minWidth: MIN_TABLE_WIDTH, minHeight: MIN_TABLE_HEIGHT })
    return updateTable(design, { x, y: Math.max(0, y), w, h })
  }
  return updateElements(design, [id], (element) => {
    const isLine = element.type === "line"
    const isVertical = element.h > element.w
    const { scale, ...box } = resizeBox(element, handle, dx, dy, {
      minWidth: isLine ? (isVertical ? 0 : MIN_SIZE) : MIN_SIZE,
      minHeight: isLine ? (isVertical ? MIN_SIZE : 0) : MIN_SIZE,
      keepRatio: element.keepRatio && !isLine,
    })
    const size = element.type === "text" && scale !== 1 ? { size: clamp(Math.round(element.size * scale * 10) / 10, 4, 100) } : {}
    return { ...box, ...size, y: element.follow ? Math.max(0, box.y) : box.y }
  })
}

/** Set a width or height that was typed in */
export function setItemSize(design, id, { w, h }) {
  const item = id === TABLE_ID ? design.table : design.elements.find((element) => element.id === id)
  return resizeItem(design, id, w === undefined ? "s" : "e", w === undefined ? 0 : w - item.w, h === undefined ? 0 : h - item.h)
}

/** Move the line between a column and the next one */
export function resizeColumn(design, index, dx) {
  const { columns, w } = design.table
  const total = columns.reduce((sum, column) => sum + column.width, 0)
  const min = total * 0.02
  const share = clamp((dx / w) * total, min - columns[index].width, columns[index + 1].width - min)
  return updateTable(design, {
    columns: columns.map((column, position) => {
      if (position === index) return { ...column, width: round(column.width + share) }
      if (position === index + 1) return { ...column, width: round(column.width - share) }
      return column
    }),
  })
}

/** Attach something to the end of the table, or put it at a fixed place, without moving it on the page */
export const setFollow = (design, id, follow, shown) =>
  updateElements(design, [id], (element) => {
    const top = shown?.boxes[id]?.y
    if (top === undefined || follow === element.follow) return { follow }
    return { follow, y: round(follow ? Math.max(0, top - shown.tableEnd) : top) }
  })

/** A page with nothing on it. The table's columns are kept for when the table is added again. */
export function clearDesign(design) {
  const { page, table } = design
  const h = Math.max(MIN_TABLE_HEIGHT, page.height - page.margin - table.y)
  return { ...design, elements: [], table: { ...table, hidden: true, x: page.margin, w: Math.max(MIN_TABLE_WIDTH, page.width - page.margin * 2), h: round(h) } }
}

/** @param top where the table starts, or undefined for where it was before */
export function showTable(design, top) {
  if (top === undefined) return updateTable(design, { hidden: false })
  const { page, table } = design
  const h = page.continuous ? table.h : Math.min(table.h, page.height - page.margin - top)
  return updateTable(design, { hidden: false, y: round(Math.max(0, top)), h: round(Math.max(MIN_TABLE_HEIGHT, h)) })
}

/** Stretch or shrink everything sideways, so that it fills the page between its margins */
export function fitToPage(design) {
  const { page, table, elements } = design
  const items = [...(table.hidden ? [] : [table]), ...elements]
  if (items.length === 0) return design
  const left = Math.min(...items.map((item) => item.x))
  const right = Math.max(...items.map((item) => item.x + item.w))
  const scale = (page.width - page.margin * 2) / Math.max(1, right - left)
  const fit = (item) => ({ ...item, x: round(page.margin + (item.x - left) * scale), w: round(item.w * scale) })
  return { ...design, table: fit(table), elements: elements.map(fit) }
}

/** The smallest step that puts one of the positions on one of the targets, if it is close enough */
export function findSnap(positions, targets, distance) {
  let best = null
  for (const position of positions) {
    for (const target of targets) {
      const offset = target - position
      if (Math.abs(offset) <= distance && (!best || Math.abs(offset) < Math.abs(best.offset))) best = { offset, target }
    }
  }
  return best
}
