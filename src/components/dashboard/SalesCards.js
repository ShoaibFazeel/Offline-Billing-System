import { useSession } from "../../hooks/useSession"
import { formatMoney } from "../../services/money"
import Icon from "../Icon"
import PermittedLink from "../PermittedLink"

const formatCount = (count) => `${count} ${count === 1 ? "bill" : "bills"}`

function BillButtons() {
  return (
    <div className="grid grid-cols-2 gap-2">
      <PermittedLink permission="bills" level="write" to="/bill/new" className="pill-dark">
        <Icon name="plus" className="w-4 h-4" />
        New Bill
      </PermittedLink>
      <PermittedLink permission="bills" level="write" to="/bills/bulk" className="pill-light">
        <Icon name="layers" className="w-4 h-4" />
        Bulk Bills
      </PermittedLink>
    </div>
  )
}

/** Today's sales and the buttons for new bills. days is null for users who may not see sales. */
export function TodayCard({ days }) {
  const { can } = useSession()
  const today = days?.at(-1)

  return (
    <section className="glass-card flex flex-col justify-between gap-6">
      {today ? (
        <div>
          <h2 className="font-semibold">Sales today</h2>
          <p className="mt-3 text-[1.75rem] xl:text-[2rem] leading-none font-semibold tracking-tight tabular-nums break-words">{formatMoney(today.total)}</p>
          <p className="mt-3 text-sm text-ink-soft">{today.bills === 0 ? "No bills yet today" : `From ${formatCount(today.bills)}`}</p>
        </div>
      ) : (
        <div>
          <h2 className="text-xl font-semibold">Make a bill</h2>
          <p className="mt-2 text-sm text-ink-soft">For one client, or for many at once.</p>
        </div>
      )}
      {can("bills", "write") && <BillButtons />}
    </section>
  )
}

const shortAmount = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })
const formatWeekday = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en", { weekday: "short", timeZone: "UTC" })

export function WeekChart({ days }) {
  const highest = Math.max(...days.map((day) => day.total), 1)

  return (
    <section className="glass-card flex flex-col gap-4 lg:col-span-2 xl:col-span-1">
      <h2 className="font-semibold">Last 7 days</h2>
      <ol className="flex-1 min-h-[150px] grid grid-cols-7 gap-2 text-center text-xs tabular-nums">
        {days.map(({ date, bills, total }, index) => {
          const isToday = index === days.length - 1
          return (
            <li key={date} title={`${formatMoney(total)}, ${formatCount(bills)}`} className="flex flex-col">
              <div className="flex-1 flex flex-col justify-end items-center gap-1">
                <span className="font-medium">{total > 0 ? shortAmount.format(total) : "0"}</span>
                {/* 75% leaves room for the amount above the highest bar */}
                <div
                  className={`w-full max-w-[34px] min-h-[4px] rounded-[8px] ${isToday ? "stripes" : "bg-main"}`}
                  style={{ height: `${(total / highest) * 75}%` }}
                />
              </div>
              <span className={`mt-2 ${isToday ? "font-semibold" : "text-ink-soft"}`}>{isToday ? "Today" : formatWeekday(date)}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
