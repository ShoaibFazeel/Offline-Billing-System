const { test, before } = require("node:test")
const assert = require("node:assert/strict")

let calendar
before(async () => {
  calendar = await import("../src/services/calendar.js")
})

test("days and months go over the end of a month and a year", () => {
  assert.equal(calendar.addDays("2026-12-31", 1), "2027-01-01")
  assert.equal(calendar.addDays("2028-03-01", -1), "2028-02-29")
  assert.equal(calendar.addMonths("2026-01-31", 1), "2026-02-28")
  assert.equal(calendar.addMonths("2026-01-15", -1), "2025-12-15")
  assert.equal(calendar.addMonths("2028-02-29", 12), "2029-02-28")
})

test("a month shows six whole weeks, from the first weekday", () => {
  const fromMonday = calendar.getMonthDays("2026-12-25", 1)
  assert.deepEqual([fromMonday.length, fromMonday[0], fromMonday[1], fromMonday[41]], [42, "2026-11-30", "2026-12-01", "2027-01-10"])
  assert.equal(calendar.getMonthDays("2026-12-25", 7)[0], "2026-11-29")
  assert.equal(calendar.getMonthDays("2026-06-10", 1)[0], "2026-06-01")
})

test("weeks start as usual in each language", () => {
  assert.equal(calendar.getFirstWeekday("en-GB"), 1)
  assert.equal(calendar.getFirstWeekday("en-US"), 7)
})

test("only real dates count as dates", () => {
  assert.ok(calendar.isIsoDate("2026-12-25"))
  for (const text of ["", "2026-13-01", "12026-01-01", undefined]) assert.equal(calendar.isIsoDate(text), false)
})
