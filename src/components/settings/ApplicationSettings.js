import { useState } from "react"
import toast from "react-hot-toast"
import { useSession } from "../../hooks/useSession"
import configService, { getLocalTimeZone } from "../../services/ConfigService"
import { primaryButtonClass, SelectField } from "../FormFields"
import { SectionTitle } from "../PageParts"

const LOCALES = [
  { value: "en-GB", label: "British English (DD/MM/YYYY)" },
  { value: "en-US", label: "US English (MM/DD/YYYY)" },
  { value: "en-PK", label: "Pakistan English (DD/MM/YYYY)" },
  { value: "ur-PK", label: "Urdu (Pakistan)" },
]

const COMMON_TIME_ZONES = [
  { value: "UTC", label: "UTC (Universal Coordinated Time)" },
  { value: "Asia/Karachi", label: "Asia/Karachi (Pakistan Standard Time)" },
  { value: "Asia/Dubai", label: "Asia/Dubai (UAE)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "America/New_York", label: "America/New_York (EST/EDT)" },
]

function getTimeZones() {
  const localTimeZone = getLocalTimeZone()
  return [
    { value: localTimeZone, label: `Local (${localTimeZone})` },
    ...COMMON_TIME_ZONES.filter((timeZone) => timeZone.value !== localTimeZone),
  ]
}

export default function ApplicationSettings() {
  const { can } = useSession()
  const canEdit = can("application", "write")
  const [config, setConfig] = useState(configService.getConfig())
  const now = new Date()

  const save = async (event) => {
    event.preventDefault()
    try {
      await configService.updateConfig(config)
      toast.success("Application configuration saved successfully")
    } catch (error) {
      console.error("Error saving app config:", error)
      toast.error("Failed to save application configuration")
    }
  }

  return (
    <div className="max-w-lg">
      <SectionTitle title="Application Settings" subtitle="Configure locale, timezone, and regional formatting preferences" />
      <form onSubmit={save}>
        <fieldset disabled={!canEdit} className="space-y-5">
          <SelectField
            id="locale"
            label="Date & Time Locale"
            hint="Determines the format of dates displayed throughout the application."
            options={LOCALES}
            value={config.locale}
            onChange={(locale) => setConfig({ ...config, locale })}
          />
          <SelectField
            id="timezone"
            label="Application Timezone"
            hint="Fixes the application time regardless of your computer's local settings."
            options={getTimeZones()}
            value={config.timezone}
            onChange={(timezone) => setConfig({ ...config, timezone })}
          />

          <div className="p-4 bg-slate-50 rounded-xl border border-gray-200">
            <h4 className="text-xs font-extrabold text-gray-700 uppercase tracking-wider mb-2">Live Preview</h4>
            <p className="text-sm text-gray-700">
              Date: <strong>{now.toLocaleDateString(config.locale, { timeZone: config.timezone })}</strong>
            </p>
            <p className="text-sm text-gray-700 mt-1">
              Time: <strong>{now.toLocaleTimeString(config.locale, { timeZone: config.timezone })}</strong>
            </p>
          </div>

          {canEdit && <button type="submit" className={primaryButtonClass}>Save Application Settings</button>}
        </fieldset>
      </form>
    </div>
  )
}
