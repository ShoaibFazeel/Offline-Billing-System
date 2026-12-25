import { useState } from "react"
import { formatMoney } from "../services/money"
import Icon from "./Icon"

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
        {isVisible ? formatMoney(amount) : "******"}
      </span>
      <Icon name={isVisible ? "eye" : "eye-off"} className="w-4 h-4 opacity-70" />
    </button>
  )
}
