import { Fragment } from "react"
import { ProductDetails } from "./BillItemHelpers"

const getExtraDiscountAmount = (item) => item.quantity * item.rate * (1 - (item.discount || 0) / 100) * ((item.extraDiscount || 0) / 100)

/** A bill's items with their bonus items. Leave out onEdit and onRemove for a read-only table. */
export default function BillItemsTable({ items, showDiscountAsAmount = false, onEdit, onRemove }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 shadow-sm">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-slate-50">
          <tr>
            <th className="px-4 py-3.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">S#</th>
            <th className="px-4 py-3.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Product</th>
            <th className="px-4 py-3.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Qty</th>
            <th className="px-4 py-3.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Rate</th>
            <th className="px-4 py-3.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
              {showDiscountAsAmount ? "Disc Amt" : "Disc %"}
            </th>
            <th className="px-4 py-3.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">
              {showDiscountAsAmount ? "Extra Disc Amt" : "Extra Disc %"}
            </th>
            <th className="px-4 py-3.5 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Total</th>
            {onEdit && <th className="px-4 py-3.5 text-right text-xs font-bold text-gray-500 uppercase tracking-wider">Actions</th>}
          </tr>
        </thead>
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
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2"
                              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                            />
                          </svg>
                          Edit
                        </button>
                        <button
                          onClick={() => onRemove(index)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-700 hover:bg-red-100 rounded-lg text-xs font-semibold transition-colors"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2"
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                            />
                          </svg>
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
