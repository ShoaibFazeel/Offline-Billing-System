import { useEffect, useRef, useState } from "react"
import Icon from "./Icon"

const MAX_ITEMS = 30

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
        <Icon name={icon} className="w-4 h-4 text-ink-soft absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(event) => changeText(event.target.value)}
          onKeyDown={handleKeyDown}
          onClick={() => setIsOpen(true)}
          placeholder={placeholder}
          autoComplete="off"
          className="field cursor-pointer pl-10 pr-16"
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 z-10">
          {value && (
            <button
              type="button"
              onClick={clear}
              className="icon-button p-1"
              title="Clear selection"
            >
              <Icon name="close" className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleList}
            className={`icon-button p-1 ${isOpen ? "rotate-180" : ""}`}
            title="Toggle dropdown list"
          >
            <Icon name="chevron-down" className="w-4 h-4" />
          </button>
        </div>
      </div>

      {isOpen && (
        <div
          ref={listRef}
          className="menu mt-1.5 max-h-72"
        >
          {matches.map((item, index) => (
            <Option
              key={item._id}
              item={item}
              text={item[displayProperty]}
              isChosen={normalize(item[displayProperty]) === normalize(value)}
              isHighlighted={index === selectedIndex}
              onClick={() => select(item)}
            />
          ))}
          {matches.length === 0 && <div className="px-3 py-4 text-center text-sm text-ink-soft">No options match "{value}"</div>}
        </div>
      )}
    </div>
  )
}

function Option({ item, text, isChosen, isHighlighted, onClick }) {
  const details = [
    item.companyName,
    item.containerSize,
    item.quantity !== undefined && `Qty: ${item.hasInfiniteQuantity === false ? item.quantity : "Unlimited"}`,
    item.clientNumber || item.phoneNumber,
    item.clientAddress,
  ].filter(Boolean)

  return (
    <div onClick={onClick} data-active={isHighlighted} className="menu-item flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="truncate font-semibold">{text}</div>
        {details.length > 0 && <div className="text-xs text-ink-soft">{details.join(", ")}</div>}
      </div>
      {isChosen && <Icon name="check" className="h-4 w-4 shrink-0 text-accent-text" />}
    </div>
  )
}
