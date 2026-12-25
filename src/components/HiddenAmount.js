import { useState } from "react"

/** An amount that stays masked until its button is clicked */
export default function HiddenAmount({ amount, label, className }) {
  const [isVisible, setIsVisible] = useState(false)

  return (
    <button
      type="button"
      onClick={() => setIsVisible(!isVisible)}
      className={`flex items-center gap-2 ${className}`}
      title={isVisible ? "Click to hide" : "Click to show"}
      aria-label={`${isVisible ? "Hide" : "Show"} ${label}`}
    >
      <span>
        {isVisible
          ? `PKR ${amount.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
          : "******"}
      </span>
      <svg className="w-4 h-4 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
        {!isVisible && <path strokeLinecap="round" strokeWidth="2" d="M4 4l16 16" />}
      </svg>
    </button>
  )
}
