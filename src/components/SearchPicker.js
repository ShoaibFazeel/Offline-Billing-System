import { useEffect, useRef, useState } from "react"
import { searchRecords } from "../services/billItems"

const HIGHLIGHTS = {
  blue: ["hover:bg-blue-50", "bg-blue-100"],
  indigo: ["hover:bg-indigo-50", "bg-indigo-100"],
  emerald: ["hover:bg-emerald-50", "bg-emerald-100"],
}

/**
 * Search box with a list of matches: type, then click or use the arrow keys and Enter.
 * highlightFirst lets Enter pick the first match straight away.
 */
export default function SearchPicker({
  records,
  fields,
  onSelect,
  onSearch,
  renderRecord,
  inputRef,
  placeholder,
  inputClassName,
  listClassName = "mt-1.5 rounded-xl max-h-60",
  itemClassName = "p-3",
  color = "blue",
  highlightFirst = false,
}) {
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const containerRef = useRef(null)
  const listRef = useRef(null)
  const matches = searchRecords(records, searchTerm, fields)
  const [hoverClass, selectedClass] = HIGHLIGHTS[color]

  useEffect(() => {
    const closeOnClickOutside = (event) => {
      if (!containerRef.current?.contains(event.target)) setSearchTerm("")
    }
    document.addEventListener("mousedown", closeOnClickOutside)
    return () => document.removeEventListener("mousedown", closeOnClickOutside)
  }, [])

  useEffect(() => {
    listRef.current?.children[selectedIndex]?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [selectedIndex])

  const select = (record) => {
    setSearchTerm("")
    setSelectedIndex(-1)
    onSelect(record)
  }

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault()
      setSearchTerm("")
    }
    // Ctrl+Enter and the like are shortcuts of the screen around this box
    if (matches.length === 0 || event.ctrlKey || event.metaKey) return

    if (event.key === "ArrowDown") {
      event.preventDefault()
      setSelectedIndex(Math.min(selectedIndex + 1, matches.length - 1))
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setSelectedIndex(Math.max(selectedIndex - 1, 0))
    } else if (event.key === "Enter" && matches[selectedIndex]) {
      event.preventDefault()
      select(matches[selectedIndex])
    }
  }

  return (
    <div className="relative w-full" ref={containerRef}>
      <input
        type="text"
        placeholder={placeholder}
        className={inputClassName}
        value={searchTerm}
        onChange={(event) => {
          setSearchTerm(event.target.value)
          setSelectedIndex(highlightFirst ? 0 : -1)
          onSearch?.()
        }}
        onKeyDown={handleKeyDown}
        ref={inputRef}
      />
      {matches.length > 0 && (
        <div
          className={`absolute z-40 w-full bg-white border border-gray-200 shadow-xl overflow-auto divide-y divide-gray-100 ${listClassName}`}
          ref={listRef}
        >
          {matches.map((record, index) => (
            <div
              key={record._id}
              className={`${itemClassName} ${hoverClass} cursor-pointer transition-colors ${index === selectedIndex ? selectedClass : ""}`}
              onClick={() => select(record)}
            >
              {renderRecord(record)}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const CLIENT_FIELDS = ["clientName", "clientNumber"]
const PERSON_FIELDS = ["name", "phoneNumber"]
const PRODUCT_FIELDS = ["productName", "companyName", "codeNumber"]

export function ClientPicker({ clients, ...props }) {
  return (
    <SearchPicker
      records={clients}
      fields={CLIENT_FIELDS}
      placeholder="Search client by name or phone number..."
      renderRecord={(client) => (
        <>
          <div className="font-semibold text-gray-900 text-sm">{client.clientName}</div>
          <div className="text-xs text-gray-500 mt-0.5 flex items-center gap-3">
            <span>📞 {client.clientNumber}</span>
            <span>📍 {client.clientAddress}</span>
          </div>
        </>
      )}
      {...props}
    />
  )
}

/** Field officers and salesmen */
export function PersonPicker({ people, ...props }) {
  return (
    <SearchPicker
      records={people}
      fields={PERSON_FIELDS}
      renderRecord={(person) => (
        <>
          <div className="font-semibold text-gray-900 text-sm">{person.name}</div>
          <div className="text-xs text-gray-500 mt-0.5">📞 {person.phoneNumber}</div>
        </>
      )}
      {...props}
    />
  )
}

export function ProductPicker({ products, ...props }) {
  return <SearchPicker records={products} fields={PRODUCT_FIELDS} {...props} />
}
