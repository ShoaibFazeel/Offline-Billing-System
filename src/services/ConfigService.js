const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

const toDate = (value) => (value instanceof Date ? value : new Date(value || NaN))

export const getLocalTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"

/** How dates and times are shown everywhere in the app */
class ConfigService {
  config = { locale: "en-GB", timezone: getLocalTimeZone() }

  /** Called once, before the first screen is shown */
  async init() {
    try {
      this.config = await window.api.getAppConfig()
    } catch (error) {
      console.error("Error loading the application settings, using the default ones:", error)
    }
  }

  getConfig() {
    return this.config
  }

  async updateConfig(config) {
    await window.api.updateAppConfig(config)
    this.config = config
  }

  /** YYYY-MM-DD, or nothing for a value that is not a date */
  formatIsoDate(value) {
    const text = typeof value === "string" ? value.trim() : ""
    if (ISO_DATE.test(text)) return text
    const date = toDate(value)
    if (Number.isNaN(date.getTime())) return ""
    return new Intl.DateTimeFormat("en-CA", { timeZone: this.config.timezone }).format(date)
  }

  getTodayIsoDate() {
    return this.formatIsoDate(new Date())
  }

  /** options are those of Intl.DateTimeFormat */
  formatDate(value, options) {
    const text = typeof value === "string" ? value.trim() : ""
    // A date without a time is the same day in every time zone
    const isWholeDay = ISO_DATE.test(text)
    const date = isWholeDay ? new Date(`${text}T12:00:00.000Z`) : toDate(value)
    if (Number.isNaN(date.getTime())) return "No date"
    return date.toLocaleDateString(this.config.locale, { ...options, timeZone: isWholeDay ? "UTC" : this.config.timezone })
  }

  formatTime(value, options) {
    const { locale, timezone: timeZone } = this.config
    const time = toDate(value).toLocaleTimeString(locale, { ...options, timeZone })
    const { hour12 } = new Intl.DateTimeFormat(locale, { hour: "numeric", ...options, timeZone }).resolvedOptions()
    // Some languages write noon and midnight as 0:15 on a 12-hour clock
    return hour12 ? time.replace(/(^|\s)00?:/g, "$112:") : time
  }
}

const configService = new ConfigService()
export default configService
