const { createQueries } = require("./Database.cjs")

const NO_COMPANY_INFO = { companyName: "", companyAddress: "", ownerName: "", ownerPhone: "", managerName: "", managerPhone: "" }

/** Settings from an old backup can hold a language or time zone that this computer doesn't know */
function isUsable(locale, timeZone) {
  try {
    new Intl.DateTimeFormat(locale, { timeZone })
    return true
  } catch {
    return false
  }
}

/** The settings table: one row for each kind of setting, stored as JSON */
function createSettingsStore(db) {
  const { run, queryOne } = createQueries(db)

  /** null when it was never saved, or is damaged */
  function read(type) {
    try {
      return JSON.parse(queryOne("SELECT data FROM settings WHERE type = ?", [type])?.data ?? null)
    } catch {
      return null
    }
  }

  const save = (type, value) => {
    run("INSERT OR REPLACE INTO settings(type,data) VALUES(?,?)", [type, JSON.stringify(value)])
  }

  const remove = (type) => {
    run("DELETE FROM settings WHERE type = ?", [type])
  }

  function getAppConfig() {
    const { locale, timezone } = read("app-config") || {}
    return {
      locale: locale && isUsable(locale, "UTC") ? locale : "en-GB",
      timezone: timezone && isUsable("en-GB", timezone) ? timezone : Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    }
  }

  function savePrintDesigns(designs) {
    if (!designs || typeof designs !== "object" || Array.isArray(designs)) throw new Error("These designs are not valid")
    save("print-designs", designs)
  }

  return {
    read,
    save,
    remove,
    getCompanyInfo: () => read("company-info") || NO_COMPANY_INFO,
    saveCompanyInfo: (companyInfo) => save("company-info", companyInfo),
    getAppConfig,
    saveAppConfig: (appConfig) => save("app-config", appConfig),
    /** The designs that Tech Admin changed, or null. The screens fill in the default templates. */
    getPrintDesigns: () => read("print-designs"),
    savePrintDesigns,
  }
}

module.exports = { createSettingsStore }
