import { useState } from "react"
import { Link } from "react-router-dom"
import { useDashboardStats } from "../hooks/useDashboardStats"
import { useLazyData } from "../hooks/useLazyData"
import { useSalesSummary } from "../hooks/useSalesSummary"
import { useSession } from "../hooks/useSession"
import { canOpenPage } from "../services/access"
import { sortByInvoiceNumber } from "../services/billItems"
import RecentInvoicesCard from "./dashboard/RecentInvoicesCard"
import ReorderCard from "./dashboard/ReorderCard"
import { TodayCard, WeekChart } from "./dashboard/SalesCards"
import Icon from "./Icon"
import { PageHeader, PageLayout } from "./PageParts"

const LOW_STOCK_PAGE_SIZE = 6

export default function Dashboard() {
  const { can } = useSession()
  const { stats, companyInfo, error } = useDashboardStats()
  const sales = useSalesSummary(can("salesSummary"))
  const [threshold, setThreshold] = useState(50)
  const lowStock = useLazyData("lowStockProducts", { threshold }, LOW_STOCK_PAGE_SIZE)

  const hasTodayCard = Boolean(sales) || can("bills", "write")

  if (error) return <LoadFailure message={error} />
  if (!stats) return <LoadingDashboard />

  return (
    <PageLayout>
      <CompanyHeader companyInfo={companyInfo} />
      <div className="grid gap-4 xl:grid-cols-2">
        <div className={`grid gap-4 xl:col-span-2 ${hasTodayCard ? "lg:grid-cols-2" : ""} ${sales ? "xl:grid-cols-3" : ""}`}>
          {hasTodayCard && <TodayCard days={sales} />}
          <div className={`grid grid-cols-2 gap-3 ${hasTodayCard ? "" : "lg:grid-cols-4"}`}>
            <StatTile label="Low stock" value={lowStock.total} icon="warning" isHighlighted />
            <StatTile label="Products" value={stats.products} icon="box" linkTo="/inventory" />
            <StatTile label="Clients" value={stats.clients} icon="users" linkTo="/clients" />
            <StatTile label="All bills" value={stats.bills} icon="document" linkTo="/bills" />
          </div>
          {sales && <WeekChart days={sales} />}
        </div>
        <ReorderCard products={lowStock} pageSize={LOW_STOCK_PAGE_SIZE} threshold={threshold} onThresholdChange={setThreshold} />
        <RecentInvoicesCard bills={sortByInvoiceNumber(stats.recentBills)} />
      </div>
    </PageLayout>
  )
}

function LoadFailure({ message }) {
  return (
    <div role="alert" className="glass-card mx-auto max-w-xl p-8 text-center">
      <h1 className="text-xl font-semibold">The dashboard could not be loaded</h1>
      <p className="mt-2 text-ink-soft">{message}</p>
      <button onClick={() => window.location.reload()} className="pill-dark mt-5">Try again</button>
    </div>
  )
}

/** The outline of the page, so that nothing jumps when the numbers arrive */
function LoadingDashboard() {
  return (
    <div role="status" aria-label="Loading the dashboard" className="mx-auto grid max-w-[1400px] gap-4 lg:grid-cols-2">
      {["h-14 lg:col-span-2", "h-52 lg:col-span-2", "h-80", "h-80"].map((sizeClass, index) => (
        <div key={index} className={`${sizeClass} rounded-[20px] bg-surface/40 animate-pulse motion-reduce:animate-none`} />
      ))}
    </div>
  )
}

function CompanyHeader({ companyInfo }) {
  const contacts = [
    ["Owner", companyInfo.ownerName, companyInfo.ownerPhone],
    ["Manager", companyInfo.managerName, companyInfo.managerPhone],
  ].filter(([, name]) => name)

  return (
    <PageHeader title={companyInfo.companyName || "Dashboard"} subtitle={companyInfo.companyAddress}>
      <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
        {contacts.map(([role, name, phone]) => (
          <div key={role}>
            <dt className="text-ink-soft">{role}</dt>
            <dd className="font-semibold">{[name, phone].filter(Boolean).join(", ")}</dd>
          </div>
        ))}
      </dl>
    </PageHeader>
  )
}

/** Opens the page with the records, for users who may see it */
function StatTile({ label, value, icon, linkTo, isHighlighted }) {
  const { can } = useSession()
  const isLink = linkTo && canOpenPage(can, linkTo)
  const Tile = isLink ? Link : "div"
  const lookClass = isHighlighted ? "bg-gradient-to-br from-accent to-accent-deep text-on-main" : "border border-rim/60 bg-surface/50"

  return (
    <Tile
      {...(isLink ? { to: linkTo } : {})}
      className={`flex min-h-[96px] flex-col justify-between rounded-[20px] p-4 ${lookClass} ${isLink ? "hover:bg-surface/80 transition-colors" : ""}`}
    >
      <span className="flex items-center justify-between gap-2 text-sm font-medium">
        {label}
        <Icon name={icon} className="w-5 h-5 shrink-0" strokeWidth="1.75" />
      </span>
      <span className="text-3xl font-semibold tracking-tight tabular-nums">{value.toLocaleString("en-PK")}</span>
    </Tile>
  )
}
