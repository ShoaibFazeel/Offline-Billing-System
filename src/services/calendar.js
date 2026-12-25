// Dates are "YYYY-MM-DD". Everything is calculated in UTC, so that no time zone can move a day.
const DAY = 24 * 60 * 60 * 1000

const toDate = (isoDate) => new Date(`${isoDate}T00:00:00.000Z`)
const toIsoDate = (date) => date.toISOString().slice(0, 10)

export const isIsoDate = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(toDate(text).getTime())

export const addDays = (isoDate, count) => toIsoDate(new Date(toDate(isoDate).getTime() + count * DAY))

/** Stays in the month it goes to: a month after 31 January is the last day of February */
export function addMonths(isoDate, count) {
  const date = toDate(isoDate)
  const day = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + count)
  const lastDay = new Date(date)
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0)
  date.setUTCDate(Math.min(day, lastDay.getUTCDate()))
  return toIsoDate(date)
}

/** The six weeks that show the month of a date. firstWeekday is 1 for Monday to 7 for Sunday. */
export function getMonthDays(isoDate, firstWeekday = 1) {
  const firstOfMonth = `${isoDate.slice(0, 8)}01`
  const daysBefore = (toDate(firstOfMonth).getUTCDay() - firstWeekday + 7) % 7
  return Array.from({ length: 42 }, (_, index) => addDays(firstOfMonth, index - daysBefore))
}

/** The day that a week starts with in a language, 1 for Monday to 7 for Sunday */
export function getFirstWeekday(locale) {
  const language = new Intl.Locale(locale)
  return (language.getWeekInfo?.() || language.weekInfo)?.firstDay || 1
}
