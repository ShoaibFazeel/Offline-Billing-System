import { useState } from "react"
import { calculateBillTotal, searchRecords } from "../services/billItems"
import { BillItemCard, ClearListButton, LastQuantityButton, ProductDetails, ProductPrices } from "./BillItemHelpers"
import { ProductPicker } from "./SearchPicker"

const LIST_SEARCH_FIELDS = ["productName", "companyName"]

/** The "Add Product" window shared by the bill screens. editor comes from useBillItemEditor. */
export default function BillItemModal({ editor, clientName }) {
  const { items, products, currentItem, editingIndex, lastPurchase } = editor
  const [listSearchTerm, setListSearchTerm] = useState("")
  const listedItems = listSearchTerm.trim() ? searchRecords(items, listSearchTerm, LIST_SEARCH_FIELDS, Infinity) : items

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/65 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-fadeIn">
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-100 transform transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* MODAL TOP LINE / HEADER */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 sm:p-5 border-b border-gray-200 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white gap-3 rounded-t-2xl">
          {/* Left Side: Current Total of already added items */}
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-200">Current Total:</span>
            <span className="text-base sm:text-lg font-extrabold text-blue-300 bg-white/10 px-3 py-1 rounded-lg border border-white/15 shadow-inner">
              PKR {calculateBillTotal(items).toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          {/* Right/Middle: Immutable Client Name Banner */}
          <div className="flex items-center gap-2 bg-white/10 border border-white/15 px-3.5 py-1.5 rounded-xl shadow-inner">
            <svg className="w-4 h-4 text-blue-300 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
              />
            </svg>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-200">Client:</span>
            <span className="text-sm font-extrabold text-white truncate max-w-[200px] sm:max-w-[300px]">
              {clientName || "No Client Selected"}
            </span>
          </div>

          {/* Modal Close Button */}
          <button
            onClick={editor.close}
            className="text-gray-300 hover:text-white hover:bg-white/10 p-1.5 rounded-lg transition-colors ml-auto sm:ml-0"
            title="Close modal (Esc)"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* MODAL BODY split container (Side Added Items list + Main Product Entry Form) */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-50/50">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* SIDE PANEL: ALREADY ADDED ITEMS IN BILL */}
            <div className="lg:col-span-4 bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex flex-col h-[520px]">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-extrabold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                  <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"
                    />
                  </svg>
                  Items in Bill
                </h4>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                    {items.length} {items.length === 1 ? "item" : "items"}
                  </span>
                  <ClearListButton itemCount={items.length} onClear={editor.clearItems} />
                </div>
              </div>

              {/* Search Input at Top of Added Items List */}
              <div className="relative mb-3">
                <input
                  type="text"
                  placeholder="Search added items..."
                  className="w-full pl-8 pr-7 py-2 bg-slate-50 border border-gray-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all font-medium"
                  value={listSearchTerm}
                  onChange={(e) => setListSearchTerm(e.target.value)}
                />
                <svg className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                {listSearchTerm && (
                  <button
                    onClick={() => setListSearchTerm("")}
                    className="absolute right-2 top-2 text-gray-400 hover:text-gray-600 text-xs font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Scrollable list of ALREADY ADDED bill items */}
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

            {/* MAIN FORM PANEL */}
            <div className="lg:col-span-8 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-gray-800 flex items-center gap-2">
                  <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  {editingIndex !== null ? `Edit Item #${editingIndex + 1}` : "Add New Product"}
                </h3>
                {editingIndex !== null && (
                  <button type="button" onClick={editor.startNewItem} className="text-xs font-semibold text-blue-600 hover:underline">
                    + Switch to Add New Item
                  </button>
                )}
              </div>

              {/* MAIN PRODUCT ENTRY FORM */}
              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  {/* Product Search Input Box */}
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
                          <button
                            onClick={editor.clearProduct}
                            className="ml-2 p-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl transition-colors"
                            title="Clear selection"
                          >
                            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                              <path
                                fillRule="evenodd"
                                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                                clipRule="evenodd"
                              />
                            </svg>
                          </button>
                        )}
                      </div>

                      {/* Selected product detail pill with Company & Container Size */}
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

                  {/* Quantity */}
                  <div className="md:col-span-6 lg:col-span-2">
                    <label className="block text-gray-700 text-xs font-bold uppercase tracking-wider mb-1.5">Quantity</label>
                    <input
                      id="item-quantity"
                      type="number"
                      value={currentItem.quantity}
                      onChange={(e) => editor.changeItem("quantity", e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm font-semibold transition-all"
                      min="1"
                    />
                    {currentItem.productId && currentItem.hasInfiniteQuantity === false && (
                      <div className="text-[11px] text-gray-500 mt-1">Max: {currentItem.availableQuantity}</div>
                    )}
                    <LastQuantityButton lastPurchase={lastPurchase} onSelect={(quantity) => editor.changeItem("quantity", quantity)} />
                  </div>

                  {/* Rate */}
                  <div className="md:col-span-6 lg:col-span-2">
                    <label className="block text-gray-700 text-xs font-bold uppercase tracking-wider mb-1.5">Rate (PKR)</label>
                    <input
                      type="number"
                      value={currentItem.rate}
                      onChange={(e) => editor.changeItem("rate", e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm font-semibold transition-all"
                      step="0.01"
                      min="0"
                    />
                  </div>

                  {/* Discount % */}
                  <div className="md:col-span-6 lg:col-span-2">
                    <label className="block text-gray-700 text-xs font-bold uppercase tracking-wider mb-1.5">Disc %</label>
                    <input
                      type="number"
                      value={currentItem.discount}
                      onChange={(e) => editor.changeItem("discount", e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm font-semibold transition-all"
                      min="0"
                      max="100"
                    />
                  </div>

                  {/* Extra Discount % */}
                  <div className="md:col-span-6 lg:col-span-2">
                    <label className="block text-gray-700 text-xs font-bold uppercase tracking-wider mb-1.5">Extra Disc %</label>
                    <input
                      type="number"
                      value={currentItem.extraDiscount}
                      onChange={(e) => editor.changeItem("extraDiscount", e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm font-semibold transition-all"
                      min="0"
                      max="100"
                    />
                  </div>
                </div>

                {/* Subtotal Preview & Main Add Button */}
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
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    </svg>
                    {editingIndex !== null ? "Update Product in Bill" : "Add Product to Bill"}
                    <kbd className="rounded bg-white/15 px-1.5 py-0.5 text-[10px]">Ctrl+Enter</kbd>
                  </button>
                </div>
              </div>

              {/* BONUS ITEMS SECTION WITH COMPANY NAME DISPLAY */}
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
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                    </svg>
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
                          {/* Bonus Product Search Input */}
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
                                  <button
                                    onClick={() => editor.selectBonusProduct(bonusIndex, null)}
                                    className="ml-1 p-2 bg-gray-200 text-gray-600 rounded-lg hover:bg-gray-300"
                                    title="Clear bonus selection"
                                  >
                                    <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                                      <path
                                        fillRule="evenodd"
                                        d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                                        clipRule="evenodd"
                                      />
                                    </svg>
                                  </button>
                                )}
                              </div>

                              {/* Selected bonus item preview pill showing Company & Container Size */}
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
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth="2"
                                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                />
                              </svg>
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* KEYBOARD SHORTCUTS INFO FOOTER */}
          <div className="mt-6 p-3.5 bg-slate-100/70 border border-slate-200 rounded-xl text-xs text-gray-600 flex flex-wrap justify-between items-center gap-2">
            <div className="flex items-center gap-3">
              <span>
                <kbd className="px-2 py-0.5 bg-white border border-gray-300 rounded text-[11px] font-semibold">Ctrl + Enter</kbd> Add item
              </span>
              <span>
                <kbd className="px-2 py-0.5 bg-white border border-gray-300 rounded text-[11px] font-semibold">Ctrl + Shift + Enter</kbd>{" "}
                Done
              </span>
              <span>
                <kbd className="px-2 py-0.5 bg-white border border-gray-300 rounded text-[11px] font-semibold">Ctrl + Shift + A</kbd> Add
                product
              </span>
              <span>
                <kbd className="px-2 py-0.5 bg-white border border-gray-300 rounded text-[11px] font-semibold">Ctrl + B</kbd> Bonus item
              </span>
              <span>
                <kbd className="px-2 py-0.5 bg-white border border-gray-300 rounded text-[11px] font-semibold">Esc</kbd> Close modal
              </span>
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
