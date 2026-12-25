import { useState } from "react"
import Icon from "../Icon"
import SearchBar from "../SearchBar"
import { REPORT_TYPES } from "./reportTypes"

const toOptions = (values) => values.map((value) => ({ _id: value, name: value }))

/** tag is shown while the filter is in use */
function Filter({ label, isRequired, tag, children }) {
  return (
    <div>
      <label className="field-label flex items-center gap-2">
        {label}
        {isRequired && " *"}
        {tag && <span className="badge-teal -my-0.5">{tag}</span>}
      </label>
      {children}
    </div>
  )
}

function InputWithIcon({ icon, children, ...inputProps }) {
  return (
    <div className="relative">
      <Icon name={icon} className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
      <input className="field pl-10" {...inputProps} />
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
function ChosenNote({ onClear, children }) {
  return (
    <div className="mt-1.5 flex items-center justify-between gap-2 rounded-xl bg-surface/60 py-1 pl-3.5 pr-1.5 text-sm text-ink-soft">
      <span className="truncate">{children}</span>
      <button type="button" onClick={onClear} title="Clear selection" className="icon-button p-1">
        <Icon name="close" className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}

function CompanyFilter({ label, placeholder, tag, isRequired, companies, value, onChange }) {
  return (
    <Filter label={label} isRequired={isRequired} tag={value && tag}>
      <SearchBar placeholder={placeholder} items={toOptions(companies)} icon="building" value={value} onChange={onChange} />
    </Filter>
  )
}

function ProductFilter({ products, productId, onChange }) {
  const product = products.find((candidate) => candidate._id === productId)
  return (
    <Filter label="Select Product" isRequired tag={product && "Selected"}>
      <RecordSearch
        records={products}
        selectedId={productId}
        onChange={onChange}
        displayProperty="productName"
        searchFields={["productName", "companyName", "containerSize"]}
        placeholder="Select or search product..."
        icon="box"
      />
      {product && (
        <ChosenNote onClear={() => onChange("")}>
          {[product.companyName, product.containerSize].filter(Boolean).join(", ")}
        </ChosenNote>
      )}
    </Filter>
  )
}

/** A name that is typed without choosing a product reports on that item from every company */
function ItemFilter({ products, itemName, companyName, onChange }) {
  const chosen = products.find(
    (product) =>
      product.productName.toLowerCase() === itemName.trim().toLowerCase() && product.companyName.toLowerCase() === companyName.toLowerCase(),
  )
  const selectProduct = (product) =>
    onChange({ selectedItemName: product?.productName || "", selectedCompanyForItem: product?.companyName || "" })

  return (
    <Filter label="Select Item" isRequired tag={itemName && "Selected"}>
      <SearchBar
        placeholder="Select or search item, company, or quantity..."
        items={products}
        displayProperty="productName"
        searchFields={["productName", "companyName", "containerSize"]}
        icon="box"
        value={itemName}
        onChange={(selectedItemName) => onChange({ selectedItemName })}
        onSelect={selectProduct}
      />
      {itemName && (
        <ChosenNote onClear={() => selectProduct(null)}>
          {companyName || "No company"}, Qty: {chosen?.hasInfiniteQuantity === false ? chosen.quantity : "Unlimited"}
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
          label="Item Company"
          placeholder="Select or search item company..."
          tag="Selected"
          isRequired
          companies={options.companies}
          value={filters.companyReportFilter}
          onChange={(companyReportFilter) => onChange({ companyReportFilter })}
        />
      )
    default:
      return (
        <CompanyFilter
          label="Company Filter"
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
    <div className="mb-4 grid grid-cols-2 gap-1 rounded-[24px] bg-surface/50 p-1 xl:grid-cols-4">
      {REPORT_TYPES.map(({ type, label, icon }) => (
        <button
          key={type}
          onClick={() => onSelect(type)}
          aria-pressed={type === selected}
          className={`pill ${type === selected ? "bg-main text-on-main" : "hover:bg-surface/80"}`}
        >
          <Icon name={icon} className="w-4 h-4" strokeWidth="1.75" />
          {label}
        </button>
      ))}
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
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="mr-1 text-sm font-semibold">Group By</h3>
      {GROUPS.map(([value, label]) => (
        <button key={value} onClick={() => onChange(value)} aria-pressed={value === groupBy} className={value === groupBy ? "chip-dark" : "chip"}>
          {label}
        </button>
      ))}
    </div>
  )
}

/** options are those of useReportOptions. onChange gets the filters that change. */
export default function ReportFilters({ filters, options, onChange }) {
  const { reportType, dateFilter, showAdvancedFilters } = filters

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <SubjectFilter filters={filters} options={options} onChange={onChange} />
        <Filter label="Address Filter" tag={filters.addressFilter && "Active"}>
          <SearchBar
            placeholder="Select or search address..."
            items={toOptions(options.addresses)}
            icon="location"
            value={filters.addressFilter}
            onChange={(addressFilter) => onChange({ addressFilter })}
          />
        </Filter>
        <Filter label="Search Invoice Number">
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
                className="icon-button absolute right-3 top-1/2 -translate-y-1/2 p-1"
                title="Clear search"
              >
                <Icon name="close" className="w-3.5 h-3.5" />
              </button>
            )}
          </InputWithIcon>
        </Filter>
        <Filter label="Client Filter" tag={filters.clientFilter && "Selected"}>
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
        {[["from", "From Date"], ["to", "To Date"]].map(([name, label]) => (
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
        className="text-link mb-4 flex items-center gap-1"
      >
        {showAdvancedFilters ? "Hide Advanced Filters" : "Show Advanced Filters"}
        <Icon name="chevron-down" className={`w-4 h-4 transition-transform ${showAdvancedFilters ? "rotate-180" : ""}`} />
      </button>

      {showAdvancedFilters && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 rounded-2xl bg-surface/50 p-4">
          <Filter label="Salesman Filter" tag={filters.salesmanFilter && "Active"}>
            <RecordSearch
              records={options.salesmen}
              selectedId={filters.salesmanFilter}
              onChange={(salesmanFilter) => onChange({ salesmanFilter })}
              searchFields={["name", "phoneNumber"]}
              placeholder="All Salesmen (select to filter)..."
              icon="person"
            />
          </Filter>
          <Filter label="Field Officer Filter" tag={filters.fieldOfficerFilter && "Active"}>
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
