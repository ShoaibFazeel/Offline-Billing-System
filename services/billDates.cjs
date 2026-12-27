const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const MIDNIGHT_UTC = /^(\d{4}-\d{2}-\d{2})T00:00:00(\.000)?Z$/

function toIsoDate(value) {
  if (!value) return ""
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "" : date.toISOString()
}

/** The form a bill date is stored in: a plain date stays one, so no time zone can move it to another day */
function toBillDate(value) {
  const text = typeof value === "string" ? value.trim() : value
  if (typeof text === "string") {
    if (DATE_ONLY.test(text)) return text
    // Midnight UTC is a plain date that was turned into a timestamp
    const midnight = MIDNIGHT_UTC.exec(text)
    if (midnight) return midnight[1]
  }
  return toIsoDate(text)
}

/** The day to show for a stored bill date */
function getBillCalendarDate(value) {
  if (!value) return ""
  if (DATE_ONLY.test(String(value))) return String(value)

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}

module.exports = { toIsoDate, toBillDate, getBillCalendarDate }
