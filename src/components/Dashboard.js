import { useState } from "react"
import { Link } from "react-router-dom"
import { useDashboardStats } from "../hooks/useDashboardStats"
import { useLazyData } from "../hooks/useLazyData"
import { useSession } from "../hooks/useSession"
import { canOpenPage } from "../services/access"
import { getInvoiceNumber, sortByInvoiceNumber } from "../services/billItems"
import configService from "../services/ConfigService"
import { formatMoney } from "../services/money"
import storageService from "../services/StorageService"
import Icon from "./Icon"
import { Badge, PageLayout, Spinner, TableHead } from "./PageParts"
import PermittedLink from "./PermittedLink"

const LOW_STOCK_PAGE_SIZE = 10

const linkClass =
  "inline-flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-bold transition-colors"
const cellClass = "px-5 py-3.5 whitespace-nowrap text-sm"
const emptyClass = "p-8 text-center bg-slate-50 rounded-xl border border-dashed border-gray-200 text-xs text-gray-500"

export default function Dashboard() {
  const { stats, companyInfo, error } = useDashboardStats()

  if (error) {
    return (
      <div className="max-w-7xl mx-auto p-4 text-center">
        <div className="bg-red-50 border border-red-200 text-red-700 p-6 rounded-2xl shadow-sm">
          <h2 className="text-xl font-bold mb-2">Error Loading Dashboard</h2>
          <p className="text-sm">{error}</p>
        </div>
      </div>
    )
  }
  if (!stats) return <Spinner text="Loading Dashboard Metrics..." />

  return (
    <PageLayout>
      <CompanyHeader companyInfo={companyInfo} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <StatCard
          title="Total Products"
          value={stats.products}
          icon="box"
          linkTo="/inventory"
          gradient="from-blue-600 to-indigo-600"
          subtitle="Inventory Catalog"
        />
        <StatCard
          title="Registered Clients"
          value={stats.clients}
          icon="users"
          linkTo="/clients"
          gradient="from-indigo-600 to-purple-600"
          subtitle="Active Parties"
        />
        <StatCard
          title="Total Generated Bills"
          value={stats.bills}
          icon="document"
          linkTo="/bills"
          gradient="from-emerald-600 to-teal-600"
          subtitle="Sales Invoices"
        />
      </div>

      <LowStockCard />
      <RecentBillsCard bills={sortByInvoiceNumber(stats.recentBills)} />
    </PageLayout>
  )
}

function CompanyContact({ title, name, phone, className }) {
  return (
    <div className={className}>
      <span className="text-blue-300 font-semibold block uppercase tracking-wider text-[10px]">{title}</span>
      <strong className="text-white font-bold">{name}</strong>
      <span className="block text-[11px] text-blue-200">📞 {phone}</span>
    </div>
  )
}

function CompanyHeader({ companyInfo }) {
  return (
    <div className="mb-6 bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 rounded-2xl shadow-xl p-6 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
      <div className="flex items-center gap-4">
        <div className="p-3 bg-white/10 backdrop-blur-md rounded-2xl border border-white/15 shadow-inner">
          <Icon name="building" className="w-8 h-8 text-blue-200" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {companyInfo.companyName || "Billing & Management System"}
          </h1>
          <p className="text-blue-200 text-sm mt-0.5 font-medium">
            📍 {companyInfo.companyAddress || "Business Dashboard Overview"}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/15 text-xs text-blue-100">
        <CompanyContact title="Owner" name={companyInfo.ownerName} phone={companyInfo.ownerPhone} className="pr-3 border-r border-white/20" />
        <CompanyContact title="General Manager" name={companyInfo.managerName} phone={companyInfo.managerPhone} className="pl-1" />
      </div>
    </div>
  )
}

function StatCard({ title, value, icon, linkTo, gradient, subtitle }) {
  const { can } = useSession()
  const isLink = canOpenPage(can, linkTo)
  const Card = isLink ? Link : "div"

  return (
    <Card
      {...(isLink ? { to: linkTo } : {})}
      className={`bg-gradient-to-br ${gradient} rounded-2xl p-6 text-white shadow-lg ${isLink ? "hover:shadow-xl transition-all transform hover:-translate-y-1" : ""} block relative overflow-hidden group`}
    >
      <div className="absolute right-0 top-0 bottom-0 w-32 bg-white/5 transform skew-x-12 group-hover:translate-x-2 transition-transform"></div>
      <div className="flex items-center justify-between relative z-10">
        <div>
          <span className="text-xs uppercase tracking-wider font-semibold text-white/80 block">{subtitle}</span>
          <h3 className="text-lg font-bold mt-0.5">{title}</h3>
          <p className="text-3xl sm:text-4xl font-black tracking-tight mt-2">{value}</p>
        </div>
        <div className="p-3.5 bg-white/15 backdrop-blur-md rounded-2xl border border-white/20">
          <Icon name={icon} className="w-7 h-7 text-white" />
        </div>
      </div>
    </Card>
  )
}

function CardTitle({ icon, iconClass, boxClass, title, subtitle }) {
  return (
    <>
      <div className={`p-2 rounded-xl border ${boxClass}`}>
        <Icon name={icon} className={`w-5 h-5 ${iconClass}`} />
      </div>
      <div>
        <h2 className="text-lg font-extrabold text-gray-900">{title}</h2>
        <p className="text-xs text-gray-500 font-medium">{subtitle}</p>
      </div>
    </>
  )
}

function LowStockCard() {
  const [threshold, setThreshold] = useState(50)
  const products = useLazyData("lowStockProducts", { threshold }, LOW_STOCK_PAGE_SIZE)

  const changeThreshold = (event) => {
    const value = Number.parseInt(event.target.value)
    if (value >= 0) setThreshold(value)
  }

  return (
    <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 mb-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <CardTitle
            icon="warning"
            iconClass="text-amber-600"
            boxClass="bg-amber-50 border-amber-200"
            title="Low Stock Alert"
            subtitle="Products requiring reorder attention"
          />
          <span className="px-2.5 py-0.5 bg-amber-100 text-amber-900 font-black text-xs rounded-full border border-amber-200">
            {products.total} items
          </span>
        </div>
        <div className="flex items-center gap-2 bg-slate-50 px-3.5 py-1.5 rounded-xl border border-gray-200">
          <label htmlFor="threshold" className="text-xs font-bold text-gray-600 uppercase tracking-wider">
            Alert Threshold:
          </label>
          <input
            id="threshold"
            type="number"
            min="0"
            value={threshold}
            onChange={changeThreshold}
            className="w-16 p-1 bg-white border border-gray-300 rounded-lg text-xs font-bold text-center focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>
      <LowStockList products={products} threshold={threshold} />
    </div>
  )
}

function LowStockList({ products, threshold }) {
  if (products.loading) {
    return <div className="text-center py-8 text-xs font-semibold text-gray-500">Loading low stock products...</div>
  }
  if (products.data.length === 0) {
    return <div className={emptyClass}>✅ All products are adequately stocked above the threshold of {threshold} units.</div>
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-gray-200">
        <table className="min-w-full divide-y divide-gray-200">
          <TableHead columns={["Product", "Current Stock", "Status", "Action"]} cellClass="px-5 py-3" />
          <tbody className="bg-white divide-y divide-gray-200">
            {products.data.map((product) => (
              <tr key={product._id} className="hover:bg-slate-50/80 transition-colors">
                <td className={`${cellClass} font-semibold text-gray-900`}>
                  {product.productName}
                  {(product.companyName || product.containerSize) && (
                    <div className="text-xs text-gray-500 font-normal mt-0.5">
                      {[product.companyName && `🏢 ${product.companyName}`, product.containerSize && `📦 ${product.containerSize}`]
                        .filter(Boolean)
                        .join(" • ")}
                    </div>
                  )}
                </td>
                <td className={`${cellClass} font-extrabold text-gray-800`}>{product.quantity} units</td>
                <td className={cellClass}>
                  {product.quantity === 0 ? <Badge color="red">Out of Stock</Badge> : <Badge color="amber">Low Stock</Badge>}
                </td>
                <td className={`${cellClass} text-right`}>
                  <PermittedLink
                    permission="inventory"
                    level="write"
                    to={`/inventory?edit=${encodeURIComponent(product._id)}&name=${encodeURIComponent(product.productName)}`}
                    className={linkClass}
                  >
                    Update Stock
                  </PermittedLink>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination list={products} pageSize={LOW_STOCK_PAGE_SIZE} />
    </>
  )
}

const pageButtonClass =
  "px-3 py-1.5 bg-gray-100 hover:bg-gray-200 disabled:opacity-40 rounded-lg font-bold text-gray-700 transition-colors"

function Pagination({ list, pageSize }) {
  const { currentPage, total, hasMore, goToPage } = list

  return (
    <div className="flex items-center justify-between border-t border-gray-100 pt-4 mt-4 text-xs font-medium text-gray-600">
      <div>
        Showing <strong>{(currentPage - 1) * pageSize + 1}</strong> to <strong>{Math.min(currentPage * pageSize, total)}</strong> of{" "}
        <strong>{total}</strong> items
      </div>
      <div className="flex items-center gap-2">
        <button onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 1} className={pageButtonClass}>
          Previous
        </button>
        <span className="px-2 font-bold text-gray-900">Page {currentPage}</span>
        <button onClick={() => goToPage(currentPage + 1)} disabled={!hasMore} className={pageButtonClass}>
          Next
        </button>
      </div>
    </div>
  )
}

function RecentBillsCard({ bills }) {
  return (
    <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6">
      <div className="flex justify-between items-center mb-6 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <CardTitle
            icon="money"
            iconClass="text-blue-600"
            boxClass="bg-blue-50 border-blue-200"
            title="Recent Invoices"
            subtitle="Latest billing transactions generated"
          />
        </div>
        <PermittedLink permission="bills" to="/bills" className="inline-flex items-center gap-1 px-4 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-bold transition-colors">
          View All History →
        </PermittedLink>
      </div>

      {bills.length === 0 ? (
        <div className={emptyClass}>No bills generated yet. Create your first invoice from the "New Bill" menu!</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200">
          <table className="min-w-full divide-y divide-gray-200">
            <TableHead columns={["Invoice No.", "Party Name", "Date", "Total Amount", "Action"]} cellClass="px-5 py-3" />
            <tbody className="bg-white divide-y divide-gray-200">
              {bills.map((bill) => (
                <tr key={bill._id} className="hover:bg-slate-50/80 transition-colors">
                  <td className={`${cellClass} font-bold text-blue-700`}>
                    <span className="px-2.5 py-1 bg-blue-50 border border-blue-200 rounded-lg text-xs">#{getInvoiceNumber(bill)}</span>
                  </td>
                  <td className={`${cellClass} font-bold text-gray-900`}>{bill.clientName}</td>
                  <td className={`${cellClass} text-gray-600 font-medium`}>{configService.formatDate(bill.billDate)}</td>
                  <td className={`${cellClass} font-extrabold text-gray-900`}>{formatMoney(bill.totalAmount)}</td>
                  <td className={`${cellClass} text-right`}>
                    <PermittedLink
                      permission="bills"
                      to={`/bill/${bill._id}`}
                      className={linkClass}
                      onClick={() => storageService.setLocalItem("billSourcePage", "dashboard")}
                    >
                      View Invoice
                    </PermittedLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
