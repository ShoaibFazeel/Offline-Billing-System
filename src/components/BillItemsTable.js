import { Fragment } from "react"
import { ProductDetails } from "./BillItemHelpers"
import Icon from "./Icon"
import { TableHead } from "./PageParts"

const getExtraDiscountAmount = (item) => item.quantity * item.rate * (1 - (item.discount || 0) / 100) * ((item.extraDiscount || 0) / 100)

/** A bill's items with their bonus items. Leave out onEdit and onRemove for a read-only table. */
export default function BillItemsTable({ items, showDiscountAsAmount = false, onEdit, onRemove }) {
  const unit = showDiscountAsAmount ? "Amt" : "%"
  const columns = ["S#", "Product", "Qty", "Rate", `Disc ${unit}`, `Extra Disc ${unit}`, "Total"]
  if (onEdit) columns.push("Actions")

  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 shadow-sm">
      <table className="min-w-full divide-y divide-gray-200">
        <TableHead columns={columns} cellClass="px-4 py-3.5" />
        <tbody className="bg-white divide-y divide-gray-200">
          {items.map((item, index) => {
            const isBonusItem = item.isBonus === true

            return (
              <Fragment key={item._id || item.id || index}>
                <tr
                  className={
                    isBonusItem ? "bg-emerald-50/70 hover:bg-emerald-100/60 transition-colors" : "hover:bg-slate-50/80 transition-colors"
                  }
                >
                  <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-500">
                    {isBonusItem ? <span className="text-emerald-700 font-bold pl-1">↳</span> : index + 1}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm font-semibold text-gray-900">
                    <div className="flex items-center gap-2">
                      {isBonusItem && (
                        <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-sm">
                          BONUS
                        </span>
                      )}
                      <span className={isBonusItem ? "text-emerald-950 font-bold" : ""}>{item.productName}</span>
                    </div>
                    <ProductDetails
                      item={item}
                      className={`text-xs font-normal mt-0.5 ${isBonusItem ? "text-emerald-700" : "text-gray-500"}`}
                    />
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-700">{item.quantity}</td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">PKR {item.rate.toFixed(2)}</td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                    {isBonusItem
                      ? "-"
                      : showDiscountAsAmount
                        ? `PKR ${((item.rate * item.quantity * item.discount) / 100).toFixed(2)}`
                        : `${item.discount}%`}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                    {isBonusItem
                      ? "-"
                      : showDiscountAsAmount
                        ? `PKR ${getExtraDiscountAmount(item).toFixed(2)}`
                        : `${item.extraDiscount || 0}%`}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm font-bold">
                    {isBonusItem ? (
                      <span className="px-2.5 py-1 text-xs font-extrabold rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300">
                        FREE (Bonus)
                      </span>
                    ) : (
                      <span className="text-blue-700">PKR {item.total.toFixed(2)}</span>
                    )}
                  </td>
                  {onEdit && (
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => onEdit(index)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-semibold transition-colors"
                        >
                          <Icon name="edit" className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          onClick={() => onRemove(index)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-700 hover:bg-red-100 rounded-lg text-xs font-semibold transition-colors"
                        >
                          <Icon name="trash" className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      </div>
                    </td>
                  )}
                </tr>

                {/* Bonus Items Sub Rows */}
                {item.bonusItems?.length > 0 &&
                  item.bonusItems.map((bonusItem, bonusIndex) => (
                    <tr key={`${item._id || item.id || index}-bonus-${bonusIndex}`} className="bg-emerald-50/50">
                      <td className="px-4 py-3 whitespace-nowrap text-xs font-semibold text-emerald-600 pl-6">↳</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold text-gray-800">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                            BONUS
                          </span>
                          <span>{bonusItem.productName}</span>
                        </div>
                        <ProductDetails item={bonusItem} className="text-xs text-emerald-800 font-medium mt-0.5 ml-14" />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-700">{bonusItem.quantity}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                        PKR {bonusItem.rate ? bonusItem.rate.toFixed(2) : "0.00"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{bonusItem.discount || 0}%</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">-</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-bold text-emerald-700">
                        <span className="px-2 py-0.5 text-xs font-bold rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                          FREE
                        </span>
                      </td>
                      {onEdit && <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-gray-400 font-medium">-</td>}
                    </tr>
                  ))}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
