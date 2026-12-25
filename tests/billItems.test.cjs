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
    ["atCost", { productPrice: 50, purchasePrice: 50 }],
    ["unknown", { productPrice: 50, purchasePrice: 0 }],
  ])
  const bill = {
    items: [
      { productId: "gone", quantity: 2, total: 200, purchasePrice: 60 },
      { productId: "old", quantity: 1, total: 99, isBonus: true },
      { productId: "atCost", quantity: 1, total: 50 },
      { productId: "unknown", quantity: 1, total: 50 },
    ],
  }
  assert.deepEqual(rules.calculateBillProfit(bill, products), { profit: 50, itemsWithoutCost: 1 })
})

test("items of old bills without a product ID are kept", () => {
  const items = [{ _id: "1", productName: "Old", quantity: 1, rate: 50, total: 50 }, { _id: "2", productId: "p", quantity: 1, rate: 1, total: 1 }]
  assert.deepEqual(rules.flattenBillItems(rules.groupBillItems(items)).map((item) => item._id), ["1", "2"])
  assert.deepEqual(rules.flattenBillItems([rules.createBillItem()]), [])
})

test("impossible bills are explained", () => {
  const item = { productId: "p", productName: "Syrup", quantity: 1, rate: 10, discount: 0, extraDiscount: 0 }
  const problem = (changes, itemChanges) => rules.findBillProblem({ clientId: "c", billDate: "2026-02-28", items: [{ ...item, ...itemChanges }], ...changes })
  assert.equal(problem(), null)
  assert.equal(problem({}, { quantity: 0.5, discount: 100 }), null)
  for (const billDate of ["", undefined, "2026-02-31", "2026-13-01", "20266-01-01", "0026-01-01", "soon"]) assert.match(problem({ billDate }), /date/)
  for (const quantity of [-5, 0, NaN, Infinity, "", null]) assert.match(problem({}, { quantity }), /quantity/)
  for (const discount of [150, -1, NaN, "x"]) assert.match(problem({}, { extraDiscount: discount }) || "", Number.isNaN(discount) ? /^$/ : /discount/)
  assert.match(problem({}, { rate: -1 }), /rate/)
  assert.match(problem({ clientId: "" }), /client/)
  assert.match(problem({ items: [] }), /product/)
  assert.match(problem({}, { isBonus: true, quantity: -1 }), /quantity/)
})
