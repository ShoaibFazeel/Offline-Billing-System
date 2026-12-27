/** Amounts and checks for bills. Used by the backend for every save, and by the bill screens. */

const roundMoney = (amount) => Math.round(amount * 100) / 100

/** The extra discount is taken from what is left after the regular one. Bonus items are free. */
function calculateItemTotal({ quantity, rate, discount, extraDiscount, isBonus }) {
  if (isBonus) return 0
  const gross = Number(quantity || 0) * Number(rate || 0)
  return roundMoney(gross * (1 - Number(discount || 0) / 100) * (1 - Number(extraDiscount || 0) / 100))
}

const calculateBillTotal = (items) =>
  roundMoney(items.reduce((sum, item) => (item.isBonus ? sum : sum + (Number(item.total) || 0)), 0))

const toNumber = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0)

/** A stored or imported item with nothing missing that the screens calculate with */
function completeItem(item) {
  const numbers = Object.fromEntries(["quantity", "rate", "discount", "extraDiscount"].map((field) => [field, toNumber(item[field])]))
  const complete = { ...item, productName: String(item.productName ?? ""), ...numbers }
  const hasTotal = item.total !== null && item.total !== undefined && Number.isFinite(Number(item.total))
  return { ...complete, total: hasTotal ? Number(item.total) : calculateItemTotal(complete) }
}

const completeItems = (items) =>
  (Array.isArray(items) ? items : []).filter((item) => item && typeof item === "object").map(completeItem)

/** A day that exists, in a year that makes sense: not 2026-02-31 or 20266-01-01 */
function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "2000-01-01" || value > "2099-12-31") return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

const isBetween = (value, min, max = Number.MAX_SAFE_INTEGER) => Number(value) >= min && Number(value) <= max

/** What is wrong with an item, in words for the user, or null */
function findItemProblem(item) {
  const name = item.productName || "One of the items"
  if (!(Number(item.quantity) > 0) || !isBetween(item.quantity, 0)) return `${name}: the quantity must be more than 0`
  if (item.isBonus) return null
  if (!isBetween(item.rate || 0, 0)) return `${name}: the rate cannot be negative`
  if (![item.discount, item.extraDiscount].every((discount) => isBetween(discount || 0, 0, 100))) {
    return `${name}: discounts must be between 0 and 100%`
  }
  return null
}

function findBillProblem(bill) {
  if (!bill?.clientId) return "Please select a client"
  if (!isCalendarDate(String(bill.billDate ?? ""))) return "Please enter a valid bill date"
  if (!Array.isArray(bill.items) || bill.items.length === 0) return "Please add at least one product to the bill"
  return bill.items.map(findItemProblem).find(Boolean) || null
}

module.exports = { roundMoney, calculateItemTotal, calculateBillTotal, toNumber, completeItems, isCalendarDate, findItemProblem, findBillProblem }
