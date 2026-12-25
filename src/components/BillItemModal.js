import { useState } from "react"
import { calculateBillTotal, searchRecords } from "../services/billItems"
import { BillItemCard, ClearListButton, LastQuantityButton, ProductDetails, ProductPrices } from "./BillItemHelpers"
import { ProductPicker } from "./SearchPicker"
import Icon from "./Icon"
import { formatMoney } from "../services/money"

const LIST_SEARCH_FIELDS = ["productName", "companyName"]

const SHORTCUTS = [
  ["Ctrl + Enter", "Add item"],
  ["Ctrl + Shift + Enter", "Done"],
  ["Ctrl + Shift + A", "Add product"],
  ["Ctrl + B", "Bonus item"],
  ["Esc", "Close modal"],
]

/** The "Add Product" window shared by the bill screens. editor comes from useBillItemEditor. */
export default function BillItemModal({ editor, clientName }) {
  const { editingIndex } = editor

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/65 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-fadeIn">
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-100 transform transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        <WindowHeader editor={editor} clientName={clientName} />

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-50/50">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <AddedItems editor={editor} />

            <div className="lg:col-span-8 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-gray-800 flex items-center gap-2">
                  <Icon name="plus-circle" className="w-5 h-5 text-blue-600" />
                  {editingIndex !== null ? `Edit Item #${editingIndex + 1}` : "Add New Product"}
                </h3>
                {editingIndex !== null && (
                  <button type="button" onClick={editor.startNewItem} className="text-xs font-semibold text-blue-600 hover:underline">
                    + Switch to Add New Item
                  </button>
                )}
              </div>

              <ItemForm editor={editor} />
              <BonusItems editor={editor} />
            </div>
          </div>

          <div className="mt-6 p-3.5 bg-slate-100/70 border border-slate-200 rounded-xl text-xs text-gray-600 flex flex-wrap justify-between items-center gap-2">
            <div className="flex items-center gap-3">
              {SHORTCUTS.map(([keys, action]) => (
                <span key={keys}>
                  <kbd className="px-2 py-0.5 bg-white border border-gray-300 rounded text-[11px] font-semibold">{keys}</kbd> {action}
                </span>
              ))}
            </div>
            <button type="button" onClick={editor.close} className="text-gray-500 hover:text-gray-800 font-semibold transition-colors">
              Done <kbd className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px]">Ctrl+Shift+Enter</kbd>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function WindowHeader({ editor, clientName }) {
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 sm:p-5 border-b border-gray-200 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white gap-3 rounded-t-2xl">
      <div className="flex items-center gap-2.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-blue-200">Current Total:</span>
        <span className="text-base sm:text-lg font-extrabold text-blue-300 bg-white/10 px-3 py-1 rounded-lg border border-white/15 shadow-inner">
          {formatMoney(calculateBillTotal(editor.items))}
        </span>
      </div>

      <div className="flex items-center gap-2 bg-white/10 border border-white/15 px-3.5 py-1.5 rounded-xl shadow-inner">
        <Icon name="person" className="w-4 h-4 text-blue-300 flex-shrink-0" />
        <span className="text-xs font-bold uppercase tracking-wider text-blue-200">Client:</span>
        <span className="text-sm font-extrabold text-white truncate max-w-[200px] sm:max-w-[300px]">
          {clientName || "No Client Selected"}
        </span>
      </div>

      <button
        onClick={editor.close}
        className="text-gray-300 hover:text-white hover:bg-white/10 p-1.5 rounded-lg transition-colors ml-auto sm:ml-0"
        title="Close modal (Esc)"
      >
        <Icon name="close" className="w-6 h-6" strokeWidth="2.5" />
      </button>
    </div>
  )
}

/** The items that are already in the bill, with a search box */
function AddedItems({ editor }) {
  const { items, editingIndex } = editor
  const [listSearchTerm, setListSearchTerm] = useState("")
  const listedItems = listSearchTerm.trim() ? searchRecords(items, listSearchTerm, LIST_SEARCH_FIELDS, Infinity) : items

  return (
    <div className="lg:col-span-4 bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex flex-col h-[520px]">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-xs font-extrabold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
          <Icon name="checklist" className="w-4 h-4 text-blue-600" />
          Items in Bill
        </h4>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
            {items.length} {items.length === 1 ? "item" : "items"}
          </span>
          <ClearListButton itemCount={items.length} onClear={editor.clearItems} />
        </div>
      </div>

      <div className="relative mb-3">
        <input
          type="text"
          placeholder="Search added items..."
          className="w-full pl-8 pr-7 py-2 bg-slate-50 border border-gray-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all font-medium"
          value={listSearchTerm}
          onChange={(e) => setListSearchTerm(e.target.value)}
        />
        <Icon name="search" className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
        {listSearchTerm && (
          <button
            onClick={() => setListSearchTerm("")}
            className="absolute right-2 top-2 text-gray-400 hover:text-gray-600 text-xs font-bold"
          >
            ✕
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto border border-gray-100 rounded-xl divide-y divide-gray-100 bg-slate-50/50 p-1 space-y-1.5">
        {listedItems.length > 0 ? (
          listedItems.map((item) => {
            const index = items.indexOf(item)
            return (
              <BillItemCard
                key={item.id || index}
                item={item}
                number={index + 1}
                isBeingEdited={editingIndex === index}
                onEdit={() => editor.editItem(index)}
                onRemove={() => editor.removeItem(index)}
              />
            )
          })
        ) : (
          <div className="p-8 text-center text-xs text-gray-400">
            {items.length === 0
              ? "No products added to bill yet. Use the form on the right to add products!"
              : `No added items match "${listSearchTerm}"`}
          </div>
        )}
      </div>
    </div>
  )
}

function ItemForm({ editor }) {
  const { products, currentItem, editingIndex, lastPurchase } = editor
  const getFieldProps = (field) => ({ value: currentItem[field], onChange: (value) => editor.changeItem(field, value) })

  return (
    <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        <div className="md:col-span-12 lg:col-span-4">
          <label className="block text-gray-700 text-xs font-bold uppercase tracking-wider mb-1.5">Product Name *</label>
          <div className="relative">
            <div className="flex">
              <ProductPicker
                products={products}
                onSelect={editor.selectProduct}
                inputRef={editor.productSearchRef}
                placeholder="Type product name to search..."
                inputClassName="w-full p-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm font-medium transition-all"
                listClassName="mt-1 rounded-xl max-h-72"
                renderRecord={(product) => (
                  <>
                    <div className="font-semibold text-gray-900 text-sm">{product.productName}</div>
                    <ProductDetails item={product} className="text-xs text-gray-500 mt-0.5" />
                    <div className="text-xs font-semibold text-blue-600 mt-1">
                      PKR {product.productPrice.toFixed(2)}
                      {product.hasInfiniteQuantity === false && ` (${product.quantity} in stock)`}
                    </div>
                  </>
                )}
              />
              {currentItem.productId && (
                <ClearButton title="Clear selection" onClick={editor.clearProduct} className="ml-2 p-2.5 bg-gray-100 hover:bg-gray-200 rounded-xl" />
              )}
            </div>

            {currentItem.productId && (
              <div className="mt-2 p-2.5 bg-blue-50/70 border border-blue-100 rounded-xl">
                <div className="font-bold text-gray-900 text-xs">{currentItem.productName}</div>
                <ProductDetails item={currentItem} className="text-[11px] text-gray-600 font-medium mt-0.5" />
                <ProductPrices
                  actualPrice={products.find((product) => product._id === currentItem.productId)?.productPrice}
                  lastPurchase={lastPurchase}
                  availableQuantity={currentItem.hasInfiniteQuantity === false ? currentItem.availableQuantity : undefined}
                />
              </div>
            )}
          </div>
        </div>

        <NumberField id="item-quantity" label="Quantity" min="1" {...getFieldProps("quantity")}>
          {currentItem.productId && currentItem.hasInfiniteQuantity === false && (
            <div className="text-[11px] text-gray-500 mt-1">Max: {currentItem.availableQuantity}</div>
          )}
          <LastQuantityButton lastPurchase={lastPurchase} onSelect={(quantity) => editor.changeItem("quantity", quantity)} />
        </NumberField>
        <NumberField label="Rate (PKR)" min="0" step="0.01" {...getFieldProps("rate")} />
        <NumberField label="Disc %" min="0" max="100" {...getFieldProps("discount")} />
        <NumberField label="Extra Disc %" min="0" max="100" {...getFieldProps("extraDiscount")} />
      </div>

      <div className="pt-3 border-t border-gray-100 flex flex-col sm:flex-row justify-between items-center gap-4">
        <div>
          <span className="text-xs uppercase font-bold text-gray-400">Calculated Item Total</span>
          <div className="text-xl font-extrabold text-blue-700">PKR {currentItem.total.toFixed(2)}</div>
        </div>
        <button
          type="button"
          onClick={editor.saveItem}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold px-6 py-2.5 rounded-xl shadow-md hover:shadow-lg transition-all"
        >
          <Icon name="plus-small" className="w-5 h-5" strokeWidth="2.5" />
          {editingIndex !== null ? "Update Product in Bill" : "Add Product to Bill"}
          <kbd className="rounded bg-white/15 px-1.5 py-0.5 text-[10px]">Ctrl+Enter</kbd>
        </button>
      </div>
    </div>
  )
}

function NumberField({ label, onChange, children, ...inputProps }) {
  return (
    <div className="md:col-span-6 lg:col-span-2">
      <label className="block text-gray-700 text-xs font-bold uppercase tracking-wider mb-1.5">{label}</label>
      <input
        type="number"
        onChange={(event) => onChange(event.target.value)}
        className="w-full p-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm font-semibold transition-all"
        {...inputProps}
      />
      {children}
    </div>
  )
}

function ClearButton({ title, onClick, className, iconClass = "h-5 w-5" }) {
  return (
    <button type="button" onClick={onClick} title={title} className={`text-gray-600 transition-colors ${className}`}>
      <Icon name="close-circle" className={iconClass} />
    </button>
  )
}

function BonusItems({ editor }) {
  const { products, currentItem } = editor

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-xs font-extrabold text-gray-700 uppercase tracking-wider flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
          Bonus Items (Optional)
        </h4>
        <button
          type="button"
          onClick={editor.addBonusItem}
          className="inline-flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold px-3 py-1.5 rounded-lg text-xs transition-colors border border-emerald-200"
        >
          <Icon name="plus" className="w-4 h-4" />
          Add Bonus Item
        </button>
      </div>

      {currentItem.bonusItems.length > 0 && (
        <div className="space-y-3">
          {currentItem.bonusItems.map((bonusItem, bonusIndex) => {
            return (
              <div
                key={bonusItem.id || bonusIndex}
                className="bg-emerald-50/40 p-4 rounded-xl border border-emerald-200/80 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
              >
                <div className="md:col-span-5">
                  <label className="block text-gray-700 text-xs font-bold mb-1">Bonus Product & Company</label>
                  <div className="relative">
                    <div className="flex">
                      <ProductPicker
                        products={products}
                        onSelect={(product) => editor.selectBonusProduct(bonusIndex, product)}
                        inputRef={(input) => {
                          editor.bonusSearchRefs.current[bonusItem.id] = input
                        }}
                        placeholder="Search bonus product or company..."
                        inputClassName="w-full p-2 bg-white border border-gray-300 rounded-lg text-xs font-medium"
                        listClassName="mt-1 rounded-lg max-h-52"
                        itemClassName="p-2 text-xs"
                        color="emerald"
                        highlightFirst
                        renderRecord={(product) => (
                          <>
                            <div className="font-semibold text-gray-900">{product.productName}</div>
                            <ProductDetails item={product} className="text-[11px] text-gray-500 mt-0.5" />
                          </>
                        )}
                      />
                      {bonusItem.productId && (
                        <ClearButton
                          title="Clear bonus selection"
                          onClick={() => editor.selectBonusProduct(bonusIndex, null)}
                          className="ml-1 p-2 bg-gray-200 hover:bg-gray-300 rounded-lg"
                          iconClass="h-4 w-4"
                        />
                      )}
                    </div>

                    {bonusItem.productId && (
                      <div className="mt-1.5 p-2 bg-emerald-100/70 rounded-lg border border-emerald-200">
                        <div className="font-bold text-xs text-emerald-950">{bonusItem.productName}</div>
                        <ProductDetails item={bonusItem} className="text-[11px] text-emerald-700 font-semibold mt-0.5" />
                      </div>
                    )}
                  </div>
                </div>

                <div className="md:col-span-3">
                  <label className="block text-gray-700 text-xs font-bold mb-1">Bonus Qty</label>
                  <input
                    id={`bonus-quantity-${bonusIndex}`}
                    type="number"
                    value={bonusItem.quantity}
                    onChange={(e) => editor.changeBonusItem(bonusIndex, "quantity", e.target.value)}
                    className="w-full p-2 bg-white border border-gray-300 rounded-lg text-xs font-semibold"
                    min="1"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-gray-700 text-xs font-bold mb-1">Price Tag</label>
                  <div className="p-2 bg-emerald-100/80 border border-emerald-200 rounded-lg text-xs font-bold text-emerald-800 text-center">
                    FREE (Bonus)
                  </div>
                </div>

                <div className="md:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => editor.removeBonusItem(bonusIndex)}
                    className="p-2 bg-red-100 hover:bg-red-200 text-red-600 rounded-lg transition-colors"
                    title="Remove bonus item"
                  >
                    <Icon name="trash" className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
