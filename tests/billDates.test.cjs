const { test } = require("node:test")
const assert = require("node:assert/strict")
const { execFileSync } = require("node:child_process")
const path = require("node:path")
const { toBillDate } = require("../services/billDates.cjs")

test("bill dates are stored without a time", () => {
  assert.equal(toBillDate("2026-12-24"), "2026-12-24")
  assert.equal(toBillDate("2026-12-24T00:00:00.000Z"), "2026-12-24")
  assert.equal(toBillDate(""), "")
  assert.equal(toBillDate("not a date"), "")
})

test("a restored bill keeps its day in every time zone", () => {
  const modulePath = path.join(__dirname, "..", "services", "billDates.cjs")
  const script = `const d = require(process.argv[1]); process.stdout.write(new Date().getTimezoneOffset() + " " + d.getBillCalendarDate(d.toBillDate("2026-12-24")))`
  const offsets = new Set()
  for (const TZ of ["Asia/Karachi", "America/New_York", "Pacific/Kiritimati", "UTC"]) {
    const [offset, date] = execFileSync(process.execPath, ["-e", script, modulePath], { env: { ...process.env, TZ } }).toString().split(" ")
    offsets.add(offset)
    assert.equal(date, "2026-12-24", TZ)
  }
  assert.equal(offsets.size, 4, "each time zone was really applied")
})
