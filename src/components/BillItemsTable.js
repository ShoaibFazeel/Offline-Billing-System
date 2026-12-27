import { Fragment } from "react"
import { ProductDetails } from "./BillItemHelpers"
import Icon from "./Icon"
import { TableHead } from "./PageParts"

const getExtraDiscountAmount = (item) => item.quantity * item.rate * (1 - (item.discount || 0) / 100) * ((item.extraDiscount || 0) / 100)

const BonusBadge = () => <span className="badge-teal">Bonus</span>

/** A bill's items with their bonus items. Leave out onEdit and onRemove for a read-only table. */
export default function BillItemsTable({ items, showDiscountAsAmount = false, onEdit, onRemove }) {
  const unit = showDiscountAsAmount ? "Amt" : "%"
  const columns = ["S#", "Product", "Qty", "Rate", `Disc ${unit}`, `Extra Disc ${unit}`, "Total"]
  if (onEdit) columns.push("Actions")

  return (
    <div className="table-scroll">
      <table className="data-table tabular-nums">
        <TableHead columns={columns} />
        <tbody>
          {items.map((item, index) => (
            <Fragment key={item._id || item.id || index}>
              {item.isBonus === true ? (
                <BonusRow item={item} />
              ) : (
                <tr>
                  <td className="text-ink-soft">{index + 1}</td>
                  <td className="whitespace-nowrap">
                    <div className="font-semibold">{item.productName}</div>
                    <ProductDetails item={item} />
                  </td>
                  <td>{item.quantity}</td>
                  <td className="whitespace-nowrap">PKR {item.rate.toFixed(2)}</td>
                  <td className="whitespace-nowrap">
                    {showDiscountAsAmount ? `PKR ${((item.rate * item.quantity * item.discount) / 100).toFixed(2)}` : `${item.discount}%`}
                  </td>
                  <td className="whitespace-nowrap">
                    {showDiscountAsAmount ? `PKR ${getExtraDiscountAmount(item).toFixed(2)}` : `${item.extraDiscount || 0}%`}
                  </td>
                  <td className="whitespace-nowrap font-semibold">PKR {item.total.toFixed(2)}</td>
                  {onEdit && (
                    <td>
                      <div className="flex justify-end gap-2">
                        <button onClick={() => onEdit(index)} className="chip">
                          <Icon name="edit" className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button onClick={() => onRemove(index)} className="chip-red">
                          <Icon name="trash" className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              )}

              {item.bonusItems?.map((bonusItem, bonusIndex) => (
                <BonusRow key={`${item._id || item.id || index}-bonus-${bonusIndex}`} item={bonusItem} hasActions={Boolean(onEdit)} />
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** hasActions: the table has a column with buttons, which stays empty for a bonus item */
function BonusRow({ item, hasActions }) {
  return (
    <tr>
      <td></td>
      <td className="whitespace-nowrap">
        <div className="flex items-center gap-2">
          <span className="font-semibold">{item.productName}</span>
          <BonusBadge />
        </div>
        <ProductDetails item={item} />
      </td>
      <td>{item.quantity}</td>
      <td className="whitespace-nowrap">PKR {(item.rate || 0).toFixed(2)}</td>
      <td>-</td>
      <td>-</td>
      <td className="font-semibold text-accent-text">Free</td>
      {hasActions && <td></td>}
    </tr>
  )
}
