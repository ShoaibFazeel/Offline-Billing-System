import { useState } from "react"
import { calculateBillTotal, searchRecords } from "../services/billItems"
import { BillItemCard, ClearListButton, LastQuantityButton, ProductDetails, ProductPrices } from "./BillItemHelpers"
import { DialogHeader, PageWindow } from "./PageParts"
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
    <PageWindow>
      <div className="overlay z-[60]">
        <div className="dialog flex max-h-[92vh] max-w-6xl flex-col" onClick={(event) => event.stopPropagation()}>
          <DialogHeader
            title={editingIndex !== null ? `Edit Item #${editingIndex + 1}` : "Add New Product"}
            subtitle={clientName ? `For ${clientName}` : "No client selected"}
            onClose={editor.close}
          >
            <div className="text-right">
              <div className="text-sm text-ink-soft">Current Total</div>
              <div className="text-xl font-semibold tracking-tight tabular-nums">{formatMoney(calculateBillTotal(editor.items))}</div>
            </div>
          </DialogHeader>

          <div className="grid flex-1 grid-cols-1 items-start gap-5 scroll-fade overflow-y-auto px-6 pb-5 lg:grid-cols-12">
            <AddedItems editor={editor} />
            <div className="space-y-4 lg:col-span-8">
              <ItemForm editor={editor} />
              <BonusItems editor={editor} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 px-6 py-3.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-soft">
              {SHORTCUTS.map(([keys, action]) => (
                <span key={keys}>
                  <kbd className="key ml-0">{keys}</kbd> {action}
                </span>
              ))}
            </div>
            <button type="button" onClick={editor.close} className="pill-light">Done</button>
          </div>
        </div>
      </div>
    </PageWindow>
  )
}

/** The items that are already in the bill, with a search box */
function AddedItems({ editor }) {
  const { items, editingIndex } = editor
  const [listSearchTerm, setListSearchTerm] = useState("")
  const listedItems = listSearchTerm.trim() ? searchRecords(items, listSearchTerm, LIST_SEARCH_FIELDS, Infinity) : items

  return (
    <div className="tile flex h-[520px] flex-col lg:col-span-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-semibold">Items in Bill</h3>
        <div className="flex items-center gap-2">
          <span className="badge">
            {items.length} {items.length === 1 ? "item" : "items"}
          </span>
          <ClearListButton itemCount={items.length} onClear={editor.clearItems} />
        </div>
      </div>

      <div className="relative mb-3">
        <input
          type="text"
          placeholder="Search added items..."
          className="field px-9 py-2"
          value={listSearchTerm}
          onChange={(e) => setListSearchTerm(e.target.value)}
        />
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
        {listSearchTerm && (
          <button
            onClick={() => setListSearchTerm("")}
            title="Clear search"
            className="icon-button absolute right-2 top-1/2 -translate-y-1/2 p-1"
          >
            <Icon name="close" className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="-mx-1 flex-1 space-y-2 overflow-y-auto px-1">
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
          <div className="px-4 py-10 text-center text-sm text-ink-soft">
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
    <div className="tile space-y-4 p-5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        <div className="md:col-span-12 lg:col-span-4">
          <label className="field-label">Product Name *</label>
          <div className="relative">
            <div className="flex">
              <ProductPicker
                products={products}
                onSelect={editor.selectProduct}
                inputRef={editor.productSearchRef}
                placeholder="Type product name to search..."
                listClassName="max-h-72"
                renderRecord={(product) => (
                  <>
                    <div className="font-semibold">{product.productName}</div>
                    <ProductDetails item={product} />
                    <div className="mt-0.5 text-xs font-semibold tabular-nums">
                      PKR {product.productPrice.toFixed(2)}
                      {product.hasInfiniteQuantity === false && ` (${product.quantity} in stock)`}
                    </div>
                  </>
                )}
              />
              {currentItem.productId && <ClearButton title="Clear selection" onClick={editor.clearProduct} />}
            </div>

            {currentItem.productId && (
              <div className="mt-2 rounded-xl bg-surface/70 px-3.5 py-2.5">
                <div className="text-sm font-semibold">{currentItem.productName}</div>
                <ProductDetails item={currentItem} />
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
            <div className="mt-1 text-xs text-ink-soft">Max: {currentItem.availableQuantity}</div>
          )}
          <LastQuantityButton lastPurchase={lastPurchase} onSelect={(quantity) => editor.changeItem("quantity", quantity)} />
        </NumberField>
        <NumberField label="Rate (PKR)" min="0" step="0.01" {...getFieldProps("rate")} />
        <NumberField label="Disc %" min="0" max="100" {...getFieldProps("discount")} />
        <NumberField label="Extra Disc %" min="0" max="100" {...getFieldProps("extraDiscount")} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-ink/10 pt-4">
        <div>
          <span className="text-sm text-ink-soft">Calculated Item Total</span>
          <div className="text-xl font-semibold tracking-tight tabular-nums">PKR {currentItem.total.toFixed(2)}</div>
        </div>
        <button type="button" onClick={editor.saveItem} className="pill-dark">
          <Icon name="plus" className="w-4 h-4" />
          {editingIndex !== null ? "Update Product in Bill" : "Add Product to Bill"}
          <kbd className="key">Ctrl+Enter</kbd>
        </button>
      </div>
    </div>
  )
}

function NumberField({ label, onChange, children, ...inputProps }) {
  return (
    <div className="md:col-span-6 lg:col-span-2">
      <label className="field-label">{label}</label>
      <input type="number" onChange={(event) => onChange(event.target.value)} className="field" {...inputProps} />
      {children}
    </div>
  )
}

function ClearButton({ title, onClick }) {
  return (
    <button type="button" onClick={onClick} title={title} className="icon-button ml-1 self-center">
      <Icon name="close" className="w-4 h-4" />
    </button>
  )
}

function BonusItems({ editor }) {
  const { products, currentItem } = editor

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold">Bonus Items (Optional)</h3>
        <button type="button" onClick={editor.addBonusItem} className="pill-light px-4 py-2">
          <Icon name="plus" className="w-4 h-4" />
          Add Bonus Item
        </button>
      </div>

      {currentItem.bonusItems.length > 0 && (
        <div className="space-y-3">
          {currentItem.bonusItems.map((bonusItem, bonusIndex) => {
            return (
              <div key={bonusItem.id || bonusIndex} className="tile grid grid-cols-1 items-start gap-3 md:grid-cols-12">
                <div className="md:col-span-5">
                  <label className="field-label">Bonus Product & Company</label>
                  <div className="relative">
                    <div className="flex">
                      <ProductPicker
                        products={products}
                        onSelect={(product) => editor.selectBonusProduct(bonusIndex, product)}
                        inputRef={(input) => {
                          editor.bonusSearchRefs.current[bonusItem.id] = input
                        }}
                        placeholder="Search bonus product or company..."
                        listClassName="max-h-52"
                        highlightFirst
                        renderRecord={(product) => (
                          <>
                            <div className="font-semibold">{product.productName}</div>
                            <ProductDetails item={product} />
                          </>
                        )}
                      />
                      {bonusItem.productId && (
                        <ClearButton title="Clear bonus selection" onClick={() => editor.selectBonusProduct(bonusIndex, null)} />
                      )}
                    </div>

                    {bonusItem.productId && (
                      <div className="mt-2 rounded-xl bg-surface/70 px-3.5 py-2.5">
                        <div className="text-sm font-semibold">{bonusItem.productName}</div>
                        <ProductDetails item={bonusItem} />
                      </div>
                    )}
                  </div>
                </div>

                <div className="md:col-span-3">
                  <label className="field-label">Bonus Qty</label>
                  <input
                    id={`bonus-quantity-${bonusIndex}`}
                    type="number"
                    value={bonusItem.quantity}
                    onChange={(e) => editor.changeBonusItem(bonusIndex, "quantity", e.target.value)}
                    className="field"
                    min="1"
                  />
                </div>

                <div className="md:col-span-3">
                  <div className="field-label">Price Tag</div>
                  <div className="py-2.5 text-sm font-semibold text-accent-text">Free (Bonus)</div>
                </div>

                <div className="flex justify-end md:col-span-1 md:pt-7">
                  <button
                    type="button"
                    onClick={() => editor.removeBonusItem(bonusIndex)}
                    className="icon-button text-danger-text"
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
