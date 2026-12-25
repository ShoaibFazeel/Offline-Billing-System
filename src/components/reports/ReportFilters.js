import { useState } from "react"
import Icon from "../Icon"
import SearchBar from "../SearchBar"
import { getReportType, REPORT_COLORS, REPORT_TYPES } from "./reportTypes"

const inputClass =
  "w-full pl-10 pr-4 h-11 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm font-medium transition-all text-gray-800 placeholder-gray-400 shadow-sm"
const labelClass = "text-gray-700 text-xs font-bold uppercase tracking-wider"

const toOptions = (values) => values.map((value) => ({ _id: value, name: value }))

/** tag is shown while the filter is in use */
function Filter({ label, isRequired, tag, color = "blue", children }) {
  return (
    <div>
      <label className={`${labelClass} mb-1.5 flex items-center gap-1.5`}>
        <span>
          {label}
          {isRequired && <span className={REPORT_COLORS[color].text}> *</span>}
        </span>
        {tag && <span className={`text-[10px] px-1.5 rounded font-semibold ${REPORT_COLORS[color].tag}`}>{tag}</span>}
      </label>
      {children}
    </div>
  )
}

function InputWithIcon({ icon, children, ...inputProps }) {
  return (
    <div className="relative">
      <Icon name={icon} className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input className={inputClass} {...inputProps} />
      {children}
    </div>
  )
}

/** Chooses one record. The text that is typed only searches: a record counts once it is chosen. */
function RecordSearch({ records, selectedId, onChange, displayProperty = "name", ...searchBarProps }) {
  const selected = records.find((record) => record._id === selectedId)
  const [typedText, setTypedText] = useState(null) // null while nothing is being searched

  return (
    <SearchBar
      items={records}
      displayProperty={displayProperty}
      value={typedText ?? selected?.[displayProperty] ?? ""}
      onChange={(text) => {
        setTypedText(text)
        onChange("")
      }}
      onSelect={(record) => {
        setTypedText(null)
        onChange(record?._id || "")
      }}
      {...searchBarProps}
    />
  )
}

/** What was chosen, below its search box */
function ChosenNote({ color, onClear, children }) {
  return (
    <div className={`mt-1.5 px-3 py-1.5 border rounded-xl flex items-center justify-between text-xs ${REPORT_COLORS[color].note}`}>
      <span className="font-semibold truncate">{children}</span>
      <button type="button" onClick={onClear} title="Clear selection" className="font-bold ml-2 text-xs opacity-80 hover:opacity-100">
        ✕
      </button>
    </div>
  )
}

function CompanyFilter({ label, placeholder, tag, color, isRequired, companies, value, onChange }) {
  return (
    <Filter label={label} isRequired={isRequired} tag={value && tag} color={color}>
      <SearchBar placeholder={placeholder} items={toOptions(companies)} icon="building" value={value} onChange={onChange} />
    </Filter>
  )
}

function ProductFilter({ products, productId, onChange }) {
  const product = products.find((candidate) => candidate._id === productId)
  return (
    <Filter label="📦 Select Product" isRequired tag={product && "Selected"} color="emerald">
      <RecordSearch
        records={products}
        selectedId={productId}
        onChange={onChange}
        displayProperty="productName"
        searchFields={["productName", "companyName", "containerSize"]}
        placeholder="Select or search product..."
        icon="box"
        color="emerald"
      />
      {product && (
        <ChosenNote color="emerald" onClear={() => onChange("")}>
          🏢 {product.companyName} • 📦 {product.containerSize}
        </ChosenNote>
      )}
    </Filter>
  )
}

/** A name that is typed without choosing a product reports on that item from every company */
function ItemFilter({ products, itemName, companyName, onChange }) {
  const isChosen = (product) =>
    product.productName.toLowerCase() === itemName.trim().toLowerCase() && product.companyName.toLowerCase() === companyName.toLowerCase()
  const selectProduct = (product) =>
    onChange({ selectedItemName: product?.productName || "", selectedCompanyForItem: product?.companyName || "" })

  return (
    <Filter label="📦 Select Item" isRequired tag={itemName && "Selected"} color="purple">
      <SearchBar
        placeholder="Select or search item, company, or quantity..."
        items={products}
        displayProperty="productName"
        searchFields={["productName", "companyName", "containerSize"]}
        icon="box"
        color="purple"
        value={itemName}
        onChange={(selectedItemName) => onChange({ selectedItemName })}
        onSelect={selectProduct}
      />
      {itemName && (
        <ChosenNote color="purple" onClear={() => selectProduct(null)}>
          🏢 {companyName || "No company"} • Qty: {products.find(isChosen)?.quantity ?? "Unlimited"}
        </ChosenNote>
      )}
    </Filter>
  )
}

/** The first filter: what the report is about */
function SubjectFilter({ filters, options, onChange }) {
  switch (filters.reportType) {
    case "item":
      return (
        <ProductFilter
          products={options.products}
          productId={filters.selectedProductId}
          onChange={(selectedProductId) => onChange({ selectedProductId })}
        />
      )
    case "itemCompany":
      return (
        <ItemFilter
          products={options.products}
          itemName={filters.selectedItemName}
          companyName={filters.selectedCompanyForItem}
          onChange={onChange}
        />
      )
    case "company":
      return (
        <CompanyFilter
          label="🏢 Item Company"
          placeholder="Select or search item company..."
          tag="Selected"
          color="indigo"
          isRequired
          companies={options.companies}
          value={filters.companyReportFilter}
          onChange={(companyReportFilter) => onChange({ companyReportFilter })}
        />
      )
    default:
      return (
        <CompanyFilter
          label="🏢 Company Filter"
          placeholder="Select or search company..."
          tag="Active"
          companies={options.companies}
          value={filters.companyFilter}
          onChange={(companyFilter) => onChange({ companyFilter })}
        />
      )
  }
}

export function ReportTypeTabs({ selected, onSelect }) {
  return (
    <div className="mb-5">
      <h2 className={`${labelClass} mb-2`}>Report Type</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 p-1.5 bg-slate-100 border border-slate-200 rounded-2xl shadow-inner">
        {REPORT_TYPES.map(({ type, label, icon, color }) => (
          <button
            key={type}
            onClick={() => onSelect(type)}
            aria-pressed={type === selected}
            className={`flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-all ${
              type === selected ? REPORT_COLORS[color].tab : "text-slate-600 hover:text-slate-900 hover:bg-white/80"
            }`}
          >
            <Icon name={icon} className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

const GROUPS = [
  ["address", "Address"],
  ["client", "Client"],
  ["date", "Date (Month/Year)"],
]

function GroupButtons({ groupBy, onChange }) {
  return (
    <div className="mb-4">
      <h2 className={`${labelClass} mb-2`}>Group By</h2>
      <div className="flex flex-wrap gap-2">
        {GROUPS.map(([value, label]) => (
          <button
            key={value}
            onClick={() => onChange(value)}
            className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors border ${
              value === groupBy
                ? "bg-blue-100 border-blue-200 text-blue-800 shadow-sm"
                : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** options are those of useReportOptions. onChange gets the filters that change. */
export default function ReportFilters({ filters, options, onChange }) {
  const { reportType, dateFilter, showAdvancedFilters } = filters
  const { color } = getReportType(reportType)

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <SubjectFilter filters={filters} options={options} onChange={onChange} />
        <Filter label="📍 Address Filter" tag={filters.addressFilter && "Active"} color={color}>
          <SearchBar
            placeholder="Select or search address..."
            items={toOptions(options.addresses)}
            icon="location"
            color={color}
            value={filters.addressFilter}
            onChange={(addressFilter) => onChange({ addressFilter })}
          />
        </Filter>
        <Filter label="🔍 Search Invoice Number">
          <InputWithIcon
            icon="search"
            type="text"
            inputMode="numeric"
            placeholder="Type invoice number..."
            value={filters.searchTerm}
            onChange={(event) => onChange({ searchTerm: event.target.value.replace(/\D/g, "") })}
          >
            {filters.searchTerm && (
              <button
                type="button"
                onClick={() => onChange({ searchTerm: "" })}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 hover:bg-slate-200/80 rounded-full transition-colors"
                title="Clear search"
              >
                <Icon name="close" className="w-3.5 h-3.5" />
              </button>
            )}
          </InputWithIcon>
        </Filter>
        <Filter label="👤 Client Filter" tag={filters.clientFilter && "Selected"}>
          <RecordSearch
            records={options.clients}
            selectedId={filters.clientFilter}
            onChange={(clientFilter) => onChange({ clientFilter })}
            displayProperty="clientName"
            searchFields={["clientName", "clientNumber"]}
            placeholder="All clients (select or search)..."
            icon="person"
          />
        </Filter>
        {[["from", "📅 From Date"], ["to", "📅 To Date"]].map(([name, label]) => (
          <Filter key={name} label={label}>
            <InputWithIcon
              icon="calendar"
              type="date"
              name={name}
              value={dateFilter[name]}
              onChange={(event) => onChange({ dateFilter: { ...dateFilter, [name]: event.target.value } })}
            />
          </Filter>
        ))}
      </div>

      <button
        onClick={() => onChange({ showAdvancedFilters: !showAdvancedFilters })}
        className="text-blue-600 hover:text-blue-800 font-bold text-xs uppercase tracking-wider flex items-center transition-colors mb-4"
      >
        {showAdvancedFilters ? "Hide Advanced Filters" : "Show Advanced Filters"}
        <Icon name="chevron-down" className={`w-4 h-4 ml-1 transition-transform ${showAdvancedFilters ? "rotate-180" : ""}`} />
      </button>

      {showAdvancedFilters && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 p-4 bg-slate-50 rounded-2xl border border-slate-200">
          <Filter label="👤 Salesman Filter" tag={filters.salesmanFilter && "Active"}>
            <RecordSearch
              records={options.salesmen}
              selectedId={filters.salesmanFilter}
              onChange={(salesmanFilter) => onChange({ salesmanFilter })}
              searchFields={["name", "phoneNumber"]}
              placeholder="All Salesmen (select to filter)..."
              icon="person"
            />
          </Filter>
          <Filter label="🛡️ Field Officer Filter" tag={filters.fieldOfficerFilter && "Active"}>
            <RecordSearch
              records={options.fieldOfficers}
              selectedId={filters.fieldOfficerFilter}
              onChange={(fieldOfficerFilter) => onChange({ fieldOfficerFilter })}
              searchFields={["name", "phoneNumber"]}
              placeholder="All Field Officers (select to filter)..."
              icon="person"
            />
          </Filter>
        </div>
      )}

      {reportType === "daily" && <GroupButtons groupBy={filters.groupBy} onChange={(groupBy) => onChange({ groupBy })} />}
    </>
  )
}
