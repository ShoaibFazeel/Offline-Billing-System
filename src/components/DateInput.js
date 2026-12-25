import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { addDays, addMonths, getFirstWeekday, getMonthDays, isIsoDate } from "../services/calendar"
import configService from "../services/ConfigService"
import Icon from "./Icon"
import { PageWindow } from "./PageParts"

const CALENDAR_WIDTH = 304
const GAP = 6
const PAGE_EDGE = 40 // the calendar stays inside the page panel
const MONTHS = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"))
const STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

/** A date to type or to choose from a calendar. onChange gets "YYYY-MM-DD", or nothing when it was cleared. */
export default function DateInput({ value, onChange, canClear = false, ...inputProps }) {
  const [isOpen, setIsOpen] = useState(false)
  const fieldRef = useRef(null)
  const buttonRef = useRef(null)

  const close = () => setIsOpen(false)
  const choose = (date) => {
    onChange(date)
    close()
    buttonRef.current.focus()
  }

  // These keys open the calendar of the browser, which looks different from the app
  const handleKeyDown = (event) => {
    if (event.key !== " " && event.key !== "F4" && !(event.altKey && event.key === "ArrowDown")) return
    event.preventDefault()
    setIsOpen(true)
  }

  return (
    <div ref={fieldRef} className="relative">
      <input
        {...inputProps}
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        className="field pr-11"
      />
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Open calendar"
        aria-expanded={isOpen}
        className="icon-button absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5"
      >
        <Icon name="calendar" className="h-4 w-4" />
      </button>
      {isOpen && (
        <PageWindow>
          <Calendar
            value={value}
            fieldRef={fieldRef}
            canClear={canClear}
            onChoose={choose}
            onClose={close}
            onEscape={() => {
              close()
              buttonRef.current.focus()
            }}
          />
        </PageWindow>
      )}
    </div>
  )
}

function Calendar({ value, fieldRef, canClear, onChoose, onClose, onEscape }) {
  const today = configService.getTodayIsoDate()
  const selected = isIsoDate(value) ? value : ""
  // The day that the arrow keys are on. Its month is the one that shows.
  const [current, setCurrent] = useState(selected || today)
  const [isChoosingMonth, setIsChoosingMonth] = useState(false)
  const [position, setPosition] = useState(null)
  const calendarRef = useRef(null)
  const [year, month] = current.split("-")

  // Below the field, or above it when there is no space
  useLayoutEffect(() => {
    const field = fieldRef.current.getBoundingClientRect()
    const { offsetHeight } = calendarRef.current
    const below = field.bottom + GAP
    const top = below + offsetHeight + GAP <= window.innerHeight ? below : field.top - GAP - offsetHeight
    setPosition({
      top: Math.max(GAP, Math.min(top, window.innerHeight - offsetHeight - GAP)),
      left: Math.max(GAP, field.left + CALENDAR_WIDTH <= window.innerWidth - PAGE_EDGE ? field.left : field.right - CALENDAR_WIDTH),
    })
  }, [fieldRef])

  useEffect(() => {
    const closeOnClickOutside = (event) => {
      if (!calendarRef.current.contains(event.target) && !fieldRef.current.contains(event.target)) onClose()
    }
    document.addEventListener("mousedown", closeOnClickOutside)
    // It would stay behind while its field moves away
    document.addEventListener("scroll", onClose, true)
    window.addEventListener("resize", onClose)
    return () => {
      document.removeEventListener("mousedown", closeOnClickOutside)
      document.removeEventListener("scroll", onClose, true)
      window.removeEventListener("resize", onClose)
    }
  })

  const focusCurrent = () => calendarRef.current.querySelector('[tabindex="0"]')?.focus({ preventScroll: true })
  const isPlaced = position !== null
  useEffect(() => {
    if (isPlaced) focusCurrent()
  }, [isPlaced, isChoosingMonth])

  const moveTo = (date) => {
    if (!isIsoDate(date)) return
    setCurrent(date)
    setTimeout(() => calendarRef.current && focusCurrent(), 0)
  }

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      return onEscape()
    }
    const isInGrid = event.target.closest("[data-grid]")
    if (!isInGrid || event.ctrlKey || event.metaKey) return
    let next
    if (event.key in STEPS) {
      const step = STEPS[event.key]
      // Three months stand in a row
      next = isChoosingMonth ? addMonths(current, Math.abs(step) === 7 ? Math.sign(step) * 3 : step) : addDays(current, step)
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      next = addMonths(current, (event.key === "PageUp" ? -1 : 1) * (isChoosingMonth ? 12 : 1))
    } else return
    event.preventDefault()
    moveTo(next)
  }

  const turnPage = (direction) => {
    const next = addMonths(current, direction * (isChoosingMonth ? 12 : 1))
    if (isIsoDate(next)) setCurrent(next)
  }
  const unit = isChoosingMonth ? "year" : "month"

  return (
    <div
      ref={calendarRef}
      role="dialog"
      aria-label="Choose a date"
      onKeyDown={handleKeyDown}
      className="menu !fixed !z-[70] !rounded-[20px] !p-4"
      style={{ width: CALENDAR_WIDTH, ...(position || { top: 0, left: 0, visibility: "hidden" }) }}
    >
      <div className="mb-3 flex items-center justify-between">
        <button type="button" onClick={() => turnPage(-1)} aria-label={`Previous ${unit}`} className="icon-button">
          <Icon name="chevron-left" className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setIsChoosingMonth(!isChoosingMonth)}
          aria-expanded={isChoosingMonth}
          title={isChoosingMonth ? "Back to the days" : "Choose a month"}
          className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition-colors hover:bg-ink/10"
        >
          {isChoosingMonth ? year : configService.formatDate(current, { month: "long", year: "numeric" })}
          <Icon name="chevron-down" className={`h-3.5 w-3.5 transition-transform ${isChoosingMonth ? "rotate-180" : ""}`} />
        </button>
        <button type="button" onClick={() => turnPage(1)} aria-label={`Next ${unit}`} className="icon-button">
          <Icon name="chevron-right" className="h-4 w-4" />
        </button>
      </div>

      {isChoosingMonth ? (
        <div data-grid className="grid grid-cols-3 gap-1">
          {MONTHS.map((number) => (
            <button
              key={number}
              type="button"
              tabIndex={number === month ? 0 : -1}
              onClick={() => {
                setCurrent(addMonths(current, Number(number) - Number(month)))
                setIsChoosingMonth(false)
              }}
              className={getDayClass({ isSelected: selected.startsWith(`${year}-${number}`), isToday: today.startsWith(`${year}-${number}`) }) + " h-14 rounded-2xl"}
            >
              {configService.formatDate(`${year}-${number}-01`, { month: "short" })}
            </button>
          ))}
        </div>
      ) : (
        <Days current={current} selected={selected} today={today} onChoose={onChoose} />
      )}

      <div className="mt-3 flex justify-between border-t border-ink/10 pt-3">
        {canClear ? <button type="button" onClick={() => onChoose("")} disabled={!value} className="chip">Clear</button> : <span />}
        <button type="button" onClick={() => onChoose(today)} className="chip">Today</button>
      </div>
    </div>
  )
}

function Days({ current, selected, today, onChoose }) {
  const days = getMonthDays(current, getFirstWeekday(configService.getConfig().locale))

  return (
    <>
      <div className="mb-1 grid grid-cols-7 text-center text-xs font-medium text-ink-soft" aria-hidden="true">
        {days.slice(0, 7).map((day) => <span key={day}>{configService.formatDate(day, { weekday: "short" })}</span>)}
      </div>
      <div data-grid className="grid grid-cols-7 justify-items-center gap-y-0.5">
        {days.map((day) => (
          <button
            key={day}
            type="button"
            tabIndex={day === current ? 0 : -1}
            onClick={() => onChoose(day)}
            aria-label={configService.formatDate(day, { day: "numeric", month: "long", year: "numeric" })}
            aria-pressed={day === selected}
            aria-current={day === today ? "date" : undefined}
            className={getDayClass({ isSelected: day === selected, isToday: day === today, isOutside: day.slice(0, 7) !== current.slice(0, 7) }) + " h-9 w-9 rounded-full"}
          >
            {Number(day.slice(8))}
          </button>
        ))}
      </div>
    </>
  )
}

function getDayClass({ isSelected, isToday, isOutside }) {
  const base = "text-sm tabular-nums transition-colors"
  if (isSelected) return `${base} bg-main font-semibold text-on-main`
  if (isToday) return `${base} font-semibold text-accent-text ring-1 ring-inset ring-accent hover:bg-accent/15`
  return `${base} hover:bg-ink/10 ${isOutside ? "text-ink-soft/60" : ""}`
}
