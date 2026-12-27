// Rules shared by every bill screen. The ones that the backend also needs are in billRules.cjs.
import { calculateBillTotal, calculateItemTotal, findBillProblem, findItemProblem, roundMoney } from "../../services/billRules.cjs"

export { calculateBillTotal, calculateItemTotal, findBillProblem, findItemProblem, roundMoney }

const PRODUCT_DETAILS = ["productId", "productName", "companyName", "containerSize", "batchNumber", "codeNumber"]

const pickProductDetails = (source) =>
  Object.fromEntries(PRODUCT_DETAILS.map((field) => [field, source?.[field] || ""]))

function generateUniqueId() {
  return `item_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`
}

export function createBonusItem() {
  return {
    id: generateUniqueId(),
    _id: generateUniqueId(),
    ...pickProductDetails(null),
    quantity: 1,
    rate: 0,
    discount: 0,
    total: 0,
    isBonus: true,
  }
}

export function createBillItem() {
  return { ...createBonusItem(), extraDiscount: 0, isBonus: false, bonusItems: [] }
}

/** The fields an item takes from the product chosen for it; null clears the choice */
export function getProductFields(product) {
  const isUnlimited = product?.hasInfiniteQuantity !== false
  return {
    ...pickProductDetails(product && { ...product, productId: product._id }),
    rate: product?.productPrice || 0,
    hasInfiniteQuantity: isUnlimited,
    availableQuantity: isUnlimited ? Number.POSITIVE_INFINITY : product.quantity,
  }
}

/** Bills are stored as a flat list, with each bonus item after the item it came with */
export function flattenBillItems(items) {
  const toStoredItem = (item, isBonus) => ({
    _id: item._id || item.id || generateUniqueId(),
    ...pickProductDetails(item),
    quantity: item.quantity,
    rate: item.rate || 0,
    discount: item.discount || 0,
    extraDiscount: isBonus ? 0 : item.extraDiscount || 0,
    total: isBonus ? 0 : item.total,
    isBonus,
  })

  return items.flatMap((item) => [
    // Old bills have items without a product ID. An item with no name either is an empty form.
    ...(item.productId || item.productName ? [toStoredItem(item, Boolean(item.isBonus))] : []),
    ...(item.bonusItems || []).filter((bonus) => bonus.productId || bonus.productName).map((bonus) => toStoredItem(bonus, true)),
  ])
}

/** The reverse of flattenBillItems, for editing a stored bill */
export function groupBillItems(items) {
  const withId = (item) => ({ ...item, id: item._id || item.id || generateUniqueId() })
  const groups = []
  let parent = null

  for (const item of items || []) {
    if (item.isBonus && parent) {
      parent.bonusItems.push(withId(item))
      continue
    }
    const group = { ...withId(item), bonusItems: (item.bonusItems || []).map(withId) }
    groups.push(group)
    if (!item.isBonus) parent = group
  }
  return groups
}

/**
 * Products that do not have enough stock for these flat items. originalItems are the ones a bill
 * being edited has already taken out of stock.
 */
export function findStockShortages(items, products, originalItems = []) {
  const needed = new Map()
  const add = (item, sign) => {
    if (item.productId) needed.set(item.productId, (needed.get(item.productId) || 0) + sign * item.quantity)
  }
  items.forEach((item) => add(item, 1))
  originalItems.forEach((item) => add(item, -1))

  return products
    .filter((product) => product.hasInfiniteQuantity === false && needed.get(product._id) > Math.max(product.quantity, 0))
    .map((product) => ({ product, required: needed.get(product._id) }))
}

/** Records where any of the fields contains the search text, up to the limit */
export function searchRecords(records, searchTerm, fields, limit = 50) {
  const term = (searchTerm || "").trim().toLowerCase()
  if (!term) return []
  const matches = []
  for (const record of records) {
    if (fields.some((field) => String(record[field] ?? "").toLowerCase().includes(term))) {
      matches.push(record)
      if (matches.length >= limit) break
    }
  }
  return matches
}

/**
 * Profit on a bill after the cost of its bonus items. Items whose cost was never entered are left
 * out and counted, so the figure is not mistaken for a complete one.
 */
export function calculateBillProfit(bill, products) {
  let profit = 0
  let itemsWithoutCost = 0

  for (const item of bill.items || []) {
    const cost = Number(item.purchasePrice) || Number(products.get(item.productId)?.purchasePrice) || 0
    if (!cost) {
      itemsWithoutCost += 1
      continue
    }
    profit += (item.isBonus ? 0 : Number(item.total) || 0) - cost * (Number(item.quantity) || 0)
  }
  return { profit: roundMoney(profit), itemsWithoutCost }
}

/**
 * Messages for everything that keeps a bill with flat items from being saved. originalItems are the
 * saved ones of a bill that is being edited.
 */
export function findSaveProblems(bill, products, originalItems) {
  const problem = findBillProblem(bill)
  if (problem) return [problem]

  const requiredLabel = originalItems ? "Additional required" : "Required"
  return findStockShortages(bill.items, products, originalItems).map(
    ({ product, required }) =>
      `Insufficient inventory for ${product.productName}. Available: ${product.quantity}, ${requiredLabel}: ${required}`,
  )
}

/** Very old bills have no invoice number. The start of their key is shown instead. */
export const getInvoiceNumber = (bill) => bill.billId || bill._id.substring(0, 8)

/** The newest invoice first */
export const sortByInvoiceNumber = (bills) =>
  [...bills].sort((a, b) => {
    const [numberA, numberB] = [a, b].map((bill) => String(bill.billId || bill._id || ""))
    if (!numberA || !numberB) return numberA ? -1 : numberB ? 1 : 0
    if (!isNaN(numberA) && !isNaN(numberB)) return numberB - numberA
    return numberB.localeCompare(numberA, undefined, { numeric: true, sensitivity: "base" })
  })
