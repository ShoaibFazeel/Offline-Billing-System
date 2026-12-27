import { useEffect, useRef, useState } from "react"
import { searchRecords } from "../services/billItems"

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
  listClassName = "max-h-60",
  highlightFirst = false,
}) {
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const containerRef = useRef(null)
  const listRef = useRef(null)
  const matches = searchRecords(records, searchTerm, fields)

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
        className="field"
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
        <div className={`menu mt-1.5 ${listClassName}`} ref={listRef}>
          {matches.map((record, index) => (
            <div
              key={record._id}
              className="menu-item"
              data-active={index === selectedIndex}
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
          <div className="font-semibold">{client.clientName}</div>
          <div className="text-xs text-ink-soft">{[client.clientNumber, client.clientAddress].filter(Boolean).join(", ")}</div>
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
          <div className="font-semibold">{person.name}</div>
          <div className="text-xs text-ink-soft">{person.phoneNumber}</div>
        </>
      )}
      {...props}
    />
  )
}

export function ProductPicker({ products, ...props }) {
  return <SearchPicker records={products} fields={PRODUCT_FIELDS} {...props} />
}
