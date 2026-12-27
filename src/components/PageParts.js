// The parts that most pages are built from
import { createPortal } from "react-dom"
import Icon from "./Icon"

/** Draws a window outside of the page, whose edges fade while scrolling. The lock screen still hides it. */
export const PageWindow = ({ children }) => createPortal(children, document.getElementById("page-windows"))

export function PageLayout({ children }) {
  return <div className="appear mx-auto max-w-[1400px]">{children}</div>
}

/** The title of a page. children go to its right side. */
export function PageHeader({ title, subtitle, children }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 px-1">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold tracking-tight text-balance break-words">{title}</h1>
        {subtitle && <p className="mt-1 text-ink-soft">{subtitle}</p>}
      </div>
      {children}
    </header>
  )
}

/** The title of a card. children go to its right side. */
export function CardHeader({ title, children }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </div>
  )
}

/** The top of a window. children go between the title and the close button. */
export function DialogHeader({ title, subtitle, onClose, children }) {
  return (
    <div className="flex items-center gap-4 px-6 pb-4 pt-5">
      <div className="min-w-0 flex-1">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-ink-soft">{subtitle}</p>}
      </div>
      {children}
      <button type="button" onClick={onClose} title="Close" aria-label="Close" className="icon-button -mr-2">
        <Icon name="close" />
      </button>
    </div>
  )
}

/** What a card says when it has nothing to show. children: a button to start with. */
export function EmptyState({ title, text, children }) {
  return (
    <div className="tile px-6 py-10 text-center">
      {title && <h3 className="font-semibold">{title}</h3>}
      {text && <p className="mx-auto mt-1 max-w-md text-sm text-ink-soft">{text}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  )
}

export function Spinner({ text, className = "p-12" }) {
  return (
    <div className={`${className} text-center`}>
      <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-ink/15 border-t-accent"></div>
      <p className="mt-2 text-sm text-ink-soft">{text}</p>
    </div>
  )
}

/** Why a list could not be loaded. Shows nothing without a message. */
export function LoadError({ message, onRetry }) {
  if (!message) return null
  return (
    <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger-text">
      <span>{message}</span>
      <button onClick={onRetry} className="chip-red">Retry</button>
    </div>
  )
}

const ALIGN_CLASSES = { left: "text-left", center: "text-center", right: "text-right" }

/** The headings of a table: titles, or { title, align }. The buttons under Action or Actions are on the right. */
export function TableHead({ columns }) {
  return (
    <thead>
      <tr>
        {columns.map((column) => {
          const title = column.title || column
          const align = column.align || (/^Actions?$/.test(title) ? "right" : "left")
          return <th key={title} className={ALIGN_CLASSES[align]}>{title}</th>
        })}
      </tr>
    </thead>
  )
}

/** The title above a table with the number of rows in it */
export function TableTitle({ title, count }) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <span className="badge tabular-nums">{count}</span>
    </div>
  )
}

export function LoadMoreButton({ label, isLoading, onClick }) {
  return (
    <div className="mt-5 text-center">
      <button onClick={onClick} disabled={isLoading} className="pill-light">
        {isLoading ? "Loading..." : label}
      </button>
    </div>
  )
}

/** The title of a settings tab */
export function SectionTitle({ title, subtitle, className = "mb-6" }) {
  return (
    <div className={className}>
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <p className="mt-0.5 text-sm text-ink-soft">{subtitle}</p>
    </div>
  )
}
