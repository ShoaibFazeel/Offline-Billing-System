import { useState } from "react"
import { useSession } from "../hooks/useSession"
import ActivityLog from "./ActivityLog"
import BillDesigns from "./designer/BillDesigns"
import Icon from "./Icon"
import { PageHeader, PageLayout } from "./PageParts"
import RoleManager from "./RoleManager"
import ApplicationSettings from "./settings/ApplicationSettings"
import BackupSettings from "./settings/BackupSettings"
import CompanySettings from "./settings/CompanySettings"
import DatabaseSettings from "./settings/DatabaseSettings"
import UpdateSettings from "./settings/UpdateSettings"

export default function Settings() {
  const { session, can } = useSession()
  const [selectedTab, setSelectedTab] = useState(null)

  const tabs = [
    { id: "roles", label: "Manage Roles", icon: "team-outline", allowed: session.isAdmin, content: RoleManager },
    { id: "designs", label: "Bill Design", icon: "document", allowed: session.isTechAdmin, content: BillDesigns },
    { id: "activity", label: "Activity", icon: "clock", allowed: session.isAdmin, content: ActivityLog },
    { id: "company", label: "Company", icon: "building", allowed: can("company"), content: CompanySettings },
    { id: "database", label: "Database", icon: "database", allowed: can("clearData", "write"), content: DatabaseSettings },
    { id: "backup", label: "Backup & Restore", icon: "upload", allowed: can("backup"), content: BackupSettings },
    { id: "application", label: "Application", icon: "screen", allowed: can("application"), content: ApplicationSettings },
    { id: "updates", label: "Updates", icon: "update", allowed: can("application", "write"), content: UpdateSettings },
  ].filter((tab) => tab.allowed)
  const activeTab = tabs.find((tab) => tab.id === selectedTab) || tabs[0]
  const TabContent = activeTab.content

  return (
    <PageLayout>
      <PageHeader icon="gear" title="Application Settings" subtitle="Configure roles, company info, and system preferences" />

      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 overflow-hidden">
        <div className="flex border-b border-gray-200 bg-slate-50 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedTab(tab.id)}
              className={`flex items-center gap-1.5 px-4 py-3.5 font-bold text-xs uppercase tracking-wider whitespace-nowrap transition-all ${
                tab === activeTab
                  ? "bg-white text-blue-700 border-b-2 border-blue-600 shadow-sm"
                  : "text-gray-500 hover:text-gray-800 hover:bg-gray-100"
              }`}
            >
              <Icon name={tab.icon} className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>
        <div className="p-6 sm:p-8">
          <TabContent />
        </div>
      </div>
    </PageLayout>
  )
}
