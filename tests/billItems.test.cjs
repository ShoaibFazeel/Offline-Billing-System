const { test, before } = require("node:test")
const assert = require("node:assert/strict")

let rules
before(async () => {
  rules = await import("../src/services/billItems.js")
})

test("item totals apply both discounts in turn and keep the paisa", () => {
  assert.equal(rules.calculateItemTotal({ quantity: 3, rate: 12.5, discount: 10, extraDiscount: 5 }), 32.06)
  assert.equal(rules.calculateItemTotal({ quantity: 2, rate: 100 }), 200)
  assert.equal(rules.calculateItemTotal({ quantity: 2, rate: 100, isBonus: true }), 0)
})

test("bill totals skip bonus items, whatever total older bills stored for them", () => {
  assert.equal(rules.calculateBillTotal([{ total: 0.1 }, { total: 0.2 }, { total: 99, isBonus: true }, {}]), 0.3)
})

test("flattening and grouping are opposites", () => {
  const parent = { ...rules.createBillItem(), productId: "p1", quantity: 2, rate: 10, total: 20 }
  parent.bonusItems = [{ ...rules.createBonusItem(), productId: "p2", rate: 5, total: 5 }, rules.createBonusItem()]
  const flat = rules.flattenBillItems([parent, { ...parent, _id: "second", bonusItems: [] }])

  assert.deepEqual(flat.map((item) => [item.productId, item.isBonus, item.total]), [["p1", false, 20], ["p2", true, 0], ["p1", false, 20]])
  assert.deepEqual(rules.flattenBillItems(rules.groupBillItems(flat)), flat)
})

test("a bonus item without a parent stays a bonus item", () => {
  const flat = rules.flattenBillItems(rules.groupBillItems([{ _id: "b", productId: "p", quantity: 1, isBonus: true }]))
  assert.equal(flat[0].isBonus, true)
})

test("shortages add up repeated items and allow for stock the bill already holds", () => {
  const products = [
    { _id: "p1", quantity: 5, hasInfiniteQuantity: false },
    { _id: "p2", quantity: 0, hasInfiniteQuantity: true },
  ]
  const items = [{ productId: "p1", quantity: 4 }, { productId: "p1", quantity: 2, isBonus: true }, { productId: "p2", quantity: 99 }]
  assert.deepEqual(rules.findStockShortages(items, products).map(({ required }) => required), [6])
  assert.deepEqual(rules.findStockShortages(items, products, [{ productId: "p1", quantity: 1 }]), [])
  assert.deepEqual(rules.findStockShortages([], [{ _id: "p1", quantity: -2, hasInfiniteQuantity: false }]), [])
})

test("choosing a product fills its details and clearing removes them", () => {
  const fields = rules.getProductFields({ _id: "p1", productName: "A", productPrice: 9, quantity: 4, hasInfiniteQuantity: false })
  assert.equal(fields.productId, "p1")
  assert.equal(fields.availableQuantity, 4)
  const cleared = rules.getProductFields(null)
  assert.equal(cleared.productId, "")
  assert.equal(cleared.rate, 0)
  assert.equal(cleared.hasInfiniteQuantity, true)
})

test("search ignores case, missing fields and blank text", () => {
  const people = [{ name: "Ali", phoneNumber: null }, { name: "Sara", phoneNumber: "0300" }]
  assert.equal(rules.searchRecords(people, "ALI", ["name", "phoneNumber"]).length, 1)
  assert.equal(rules.searchRecords(people, "03", ["name", "phoneNumber"])[0].name, "Sara")
  assert.deepEqual(rules.searchRecords(people, "  ", ["name"]), [])
  assert.equal(rules.searchRecords(people, "a", ["name"], 1).length, 1)
})

test("profit subtracts the cost of bonus items and reports missing costs", () => {
  const products = new Map([
    ["old", { productPrice: 50, purchasePrice: 30 }],
    ["copied", { productPrice: 50, purchasePrice: 50 }],
  ])
  const bill = {
    items: [
      { productId: "gone", quantity: 2, total: 200, purchasePrice: 60 },
      { productId: "old", quantity: 1, total: 99, isBonus: true },
      { productId: "copied", quantity: 1, total: 50 },
    ],
  }
  assert.deepEqual(rules.calculateBillProfit(bill, products), { profit: 50, itemsWithoutCost: 1 })
})
