import { useEffect, useRef, useState } from "react"
import Icon from "./Icon"

const MAX_ITEMS = 30

const COLORS = {
  blue: { input: "focus:ring-blue-500 focus:border-blue-500", item: "bg-blue-50 text-blue-800 border-blue-600" },
  emerald: { input: "focus:ring-emerald-500 focus:border-emerald-500", item: "bg-emerald-50 text-emerald-800 border-emerald-600" },
  purple: { input: "focus:ring-purple-500 focus:border-purple-500", item: "bg-purple-50 text-purple-800 border-purple-600" },
  indigo: { input: "focus:ring-indigo-500 focus:border-indigo-500", item: "bg-indigo-50 text-indigo-800 border-indigo-600" },
}

const normalize = (text) => String(text || "").trim().toLowerCase()

/**
 * A text field with a list to choose from, which can also be opened without typing. onChange gets
 * the text; onSelect gets the chosen item, or null when the text is removed.
 */
export default function SearchBar({
  items,
  displayProperty = "name",
  searchFields = [displayProperty],
  value,
  onChange,
  onSelect,
  placeholder,
  icon,
  color = "blue",
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const containerRef = useRef(null)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  const matches = items
    .filter((item) => normalize(searchFields.map((field) => item[field] || "").join(" ")).includes(normalize(value)))
    .slice(0, MAX_ITEMS)

  useEffect(() => {
    listRef.current?.children[selectedIndex]?.scrollIntoView({ block: "nearest" })
  }, [selectedIndex])

  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      if (!containerRef.current?.contains(event.target)) setIsOpen(false)
    }
    document.addEventListener("mousedown", closeOnOutsideClick)
    return () => document.removeEventListener("mousedown", closeOnOutsideClick)
  }, [])

  const showList = (isShown) => {
    setIsOpen(isShown)
    setSelectedIndex(-1)
  }

  const changeText = (text) => {
    onChange(text)
    if (!text.trim()) onSelect?.(null)
    showList(true)
  }

  const select = (item) => {
    onChange(String(item[displayProperty] || ""))
    onSelect?.(item)
    showList(false)
  }

  const clear = () => {
    changeText("")
    showList(false)
    inputRef.current.focus()
  }

  const toggleList = () => {
    if (!isOpen) inputRef.current.focus()
    showList(!isOpen)
  }

  const handleKeyDown = (event) => {
    if (!isOpen) {
      if (event.key !== "ArrowDown" && event.key !== "Enter") return
      event.preventDefault()
      showList(true)
    } else if (event.key === "Escape") {
      showList(false)
    } else if (matches.length === 0) {
      return
    } else if (event.key === "ArrowDown") {
      event.preventDefault()
      setSelectedIndex((selectedIndex + 1) % matches.length)
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setSelectedIndex(selectedIndex > 0 ? selectedIndex - 1 : matches.length - 1)
    } else if (event.key === "Enter" && selectedIndex >= 0) {
      event.preventDefault()
      select(matches[selectedIndex])
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <Icon name={icon} className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(event) => changeText(event.target.value)}
          onKeyDown={handleKeyDown}
          onClick={() => setIsOpen(true)}
          placeholder={placeholder}
          autoComplete="off"
          className={`w-full pl-10 pr-14 h-11 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 ${COLORS[color].input} text-sm font-medium transition-all text-gray-800 placeholder-gray-400 shadow-sm hover:border-gray-400 cursor-pointer`}
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 z-10">
          {value && (
            <button
              type="button"
              onClick={clear}
              className="p-1 text-gray-400 hover:text-gray-600 hover:bg-slate-200/80 rounded-full transition-colors"
              title="Clear selection"
            >
              <Icon name="close" className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleList}
            className={`p-1 text-gray-400 hover:text-gray-600 transition-transform duration-200 ${isOpen ? "rotate-180 text-blue-600" : ""}`}
            title="Toggle dropdown list"
          >
            <Icon name="chevron-down" className="w-4 h-4" />
          </button>
        </div>
      </div>

      {isOpen && (
        <div
          ref={listRef}
          className="absolute z-40 w-full mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-2xl max-h-72 overflow-auto divide-y divide-slate-100 animate-in fade-in slide-in-from-top-2 duration-150"
        >
          {matches.map((item, index) => (
            <Option
              key={item._id}
              item={item}
              text={item[displayProperty]}
              isChosen={normalize(item[displayProperty]) === normalize(value)}
              highlightClass={index === selectedIndex ? COLORS[color].item : null}
              onClick={() => select(item)}
            />
          ))}
          {matches.length === 0 && <div className="px-4 py-4 text-xs text-gray-500 italic text-center">No options match "{value}"</div>}
        </div>
      )}
    </div>
  )
}

function Option({ item, text, isChosen, highlightClass, onClick }) {
  const phone = item.clientNumber || item.phoneNumber
  const lookClass = isChosen ? "bg-slate-100/90 font-semibold text-gray-900" : "text-gray-800 hover:bg-slate-50"

  return (
    <div
      onClick={onClick}
      className={`px-3.5 py-2.5 cursor-pointer transition-colors text-sm flex items-center justify-between ${
        highlightClass ? `${highlightClass} border-l-4 pl-2.5` : lookClass
      }`}
    >
      <div className="flex-1 min-w-0 pr-2">
        <div className="font-semibold text-gray-900 truncate">{text}</div>
        {item.quantity !== undefined && (
          <div className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-2">
            {item.companyName && <span className="text-blue-600 font-medium">🏢 {item.companyName}</span>}
            {item.containerSize && <span>📦 {item.containerSize}</span>}
            <span>🔢 Qty: {item.hasInfiniteQuantity === false ? item.quantity : "Unlimited"}</span>
          </div>
        )}
        {phone && <div className="text-xs text-gray-400 mt-0.5">📞 {phone}</div>}
        {item.clientAddress && <div className="text-xs text-gray-400 mt-0.5">📍 {item.clientAddress}</div>}
      </div>
      {isChosen && <Icon name="check" className="w-4 h-4 text-blue-600 shrink-0" strokeWidth="2.5" />}
    </div>
  )
}
