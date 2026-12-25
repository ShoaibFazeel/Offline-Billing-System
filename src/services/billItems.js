// Rules shared by every bill screen. Kept free of imports so the tests can load it directly.

const roundMoney = (amount) => Math.round(amount * 100) / 100

const PRODUCT_DETAILS = ["productId", "productName", "companyName", "containerSize", "batchNumber", "codeNumber"]

const pickProductDetails = (source) =>
  Object.fromEntries(PRODUCT_DETAILS.map((field) => [field, source?.[field] || ""]))

export function generateUniqueId() {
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

/** The extra discount is taken from what is left after the regular one. Bonus items are free. */
export function calculateItemTotal({ quantity, rate, discount, extraDiscount, isBonus }) {
  if (isBonus) return 0
  const gross = Number(quantity || 0) * Number(rate || 0)
  return roundMoney(gross * (1 - Number(discount || 0) / 100) * (1 - Number(extraDiscount || 0) / 100))
}

export function calculateBillTotal(items) {
  return roundMoney(items.reduce((sum, item) => (item.isBonus ? sum : sum + (Number(item.total) || 0)), 0))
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
    ...(item.productId ? [toStoredItem(item, Boolean(item.isBonus))] : []),
    ...(item.bonusItems || []).filter((bonus) => bonus.productId).map((bonus) => toStoredItem(bonus, true)),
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
    const cost = Number(item.purchasePrice) || getKnownPurchasePrice(products.get(item.productId))
    if (!cost) {
      itemsWithoutCost += 1
      continue
    }
    profit += (item.isBonus ? 0 : Number(item.total) || 0) - cost * (Number(item.quantity) || 0)
  }
  return { profit: roundMoney(profit), itemsWithoutCost }
}

/**
 * A product's purchase price, or 0 when nobody has entered one. Same rule as knownPurchasePrice in
 * services/BillStore.cjs: older versions stored a copy of the selling price.
 */
export function getKnownPurchasePrice(product) {
  const purchasePrice = Number(product?.purchasePrice) || 0
  return purchasePrice === Number(product?.productPrice) ? 0 : purchasePrice
}
