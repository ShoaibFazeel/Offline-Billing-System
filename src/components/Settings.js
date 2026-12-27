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
      <PageHeader title="Application Settings" subtitle="Configure roles, company info, and system preferences" />

      <div className="mb-4 flex w-fit max-w-full flex-wrap gap-1 rounded-[24px] bg-surface/50 p-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSelectedTab(tab.id)}
            aria-current={tab === activeTab ? "true" : undefined}
            className={`pill px-4 py-2 ${tab === activeTab ? "bg-main text-on-main" : "hover:bg-surface/80"}`}
          >
            <Icon name={tab.icon} className="w-4 h-4" strokeWidth="1.75" />
            {tab.label}
          </button>
        ))}
      </div>

      <section className="glass-card p-6">
        <TabContent />
      </section>
    </PageLayout>
  )
}
