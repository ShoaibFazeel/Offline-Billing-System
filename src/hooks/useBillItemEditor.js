import { useEffect, useRef, useState } from "react"
import toast from "react-hot-toast"
import { useLastPurchase } from "../components/BillItemHelpers"
import { calculateItemTotal, createBillItem, createBonusItem, findItemProblem, getProductFields } from "../services/billItems"
import { askToConfirm } from "../services/confirm"

const NUMBER_FIELDS = ["quantity", "rate", "discount", "extraDiscount"]

const focusQuantity = (inputId) =>
  setTimeout(() => {
    const input = document.getElementById(inputId)
    input?.focus()
    input?.select()
  }, 100)

/** Changes a field typed by the user, keeping the quantity within the available stock */
function changeField(item, field, value) {
  let newValue = NUMBER_FIELDS.includes(field) ? Number.parseFloat(value) || 0 : value
  if (field === "quantity" && item.hasInfiniteQuantity === false && newValue > item.availableQuantity) {
    toast.error(`Only ${item.availableQuantity} units of ${item.productName} are available`)
    newValue = item.availableQuantity
  }
  const updated = { ...item, [field]: newValue }
  return { ...updated, total: calculateItemTotal(updated) }
}

/** What a client pays for a product: the same as last time, or else its normal price */
async function getPrices(clientId, product, excludeBillId) {
  let last = null
  if (clientId) {
    try {
      last = await window.api.getClientProduct(clientId, product._id, excludeBillId)
    } catch (error) {
      console.error("Error fetching client-product history:", error)
    }
  }
  return { rate: last ? last.rate : product.productPrice || 0, discount: last?.discount || 0, extraDiscount: last?.extraDiscount || 0 }
}

/**
 * Everything behind the "Add Product" window of the bill screens: the item being typed in and the
 * changes to the bill's item list. Pass the result to BillItemModal.
 */
export function useBillItemEditor({ items, onItemsChange, products, clientId, excludeBillId, returnFocusRef }) {
  const [isOpen, setIsOpen] = useState(false)
  const [editingIndex, setEditingIndex] = useState(null)
  const [currentItem, setCurrentItem] = useState(createBillItem)
  const lastPurchase = useLastPurchase(clientId, currentItem.productId, excludeBillId)
  const productSearchRef = useRef(null)
  const bonusSearchRefs = useRef({})

  const focusProductSearch = () => setTimeout(() => productSearchRef.current?.focus(), 150)

  useEffect(() => {
    if (isOpen) focusProductSearch()
  }, [isOpen])

  const startNewItem = () => {
    setEditingIndex(null)
    setCurrentItem(createBillItem())
  }

  const open = () => {
    startNewItem()
    setIsOpen(true)
  }

  const close = () => {
    setIsOpen(false)
    setEditingIndex(null)
    setTimeout(() => returnFocusRef?.current?.focus(), 0)
  }

  const selectProduct = async (product) => {
    const prices = await getPrices(clientId, product, excludeBillId)
    setCurrentItem((item) => {
      const updated = {
        ...item,
        ...getProductFields(product),
        ...prices,
      }
      return { ...updated, total: calculateItemTotal(updated) }
    })
    focusQuantity("item-quantity")
  }

  const clearProduct = () =>
    setCurrentItem((item) => ({ ...item, ...getProductFields(null), discount: 0, extraDiscount: 0, total: 0 }))

  const changeItem = (field, value) => setCurrentItem(changeField(currentItem, field, value))

  const setBonusItem = (index, bonusItem) =>
    setCurrentItem((item) => ({
      ...item,
      bonusItems: item.bonusItems.map((existing, i) => (i === index ? bonusItem : existing)),
    }))

  const addBonusItem = () => {
    if (!currentItem.productId) {
      toast.error("Please select a product first before adding a bonus item")
      return
    }
    const bonusItem = createBonusItem()
    setCurrentItem((item) => ({ ...item, bonusItems: [...item.bonusItems, bonusItem] }))
    setTimeout(() => bonusSearchRefs.current[bonusItem.id]?.focus(), 100)
  }

  const removeBonusItem = (index) =>
    setCurrentItem((item) => ({ ...item, bonusItems: item.bonusItems.filter((_, i) => i !== index) }))

  const selectBonusProduct = (index, product) => {
    setBonusItem(index, { ...currentItem.bonusItems[index], ...getProductFields(product) })
    if (product) focusQuantity(`bonus-quantity-${index}`)
  }

  const changeBonusItem = (index, field, value) =>
    setBonusItem(index, changeField(currentItem.bonusItems[index], field, value))

  const saveItem = () => {
    if (!currentItem.productId) {
      toast.error("Please select a product first")
      return
    }

    const problem = [currentItem, ...currentItem.bonusItems.filter((bonus) => bonus.productId)].map(findItemProblem).find(Boolean)
    if (problem) {
      toast.error(problem)
      return
    }

    const item = { ...currentItem, total: calculateItemTotal(currentItem) }
    if (editingIndex === null) {
      onItemsChange([...items, item])
      toast.success(`${item.productName} added to bill`)
    } else {
      onItemsChange(items.map((existing, index) => (index === editingIndex ? item : existing)))
      toast.success("Item updated in bill")
    }

    // Ready for the next product
    startNewItem()
    focusProductSearch()
  }

  const editItem = (index) => {
    setCurrentItem({ ...items[index], bonusItems: items[index].bonusItems || [] })
    setEditingIndex(index)
    setIsOpen(true)
  }

  const removeItem = (index) => {
    onItemsChange(items.filter((_, i) => i !== index))
    if (editingIndex === index) startNewItem()
    else if (editingIndex > index) setEditingIndex(editingIndex - 1)
    toast.success("Item removed from bill")
  }

  const clearItems = () => {
    onItemsChange([])
    if (editingIndex !== null) startNewItem()
    toast.success("All items removed from bill")
  }

  /** Call when another client is chosen: the items were priced for the previous one */
  const offerClientPrices = async (client) => {
    const repriced = await Promise.all(items.map(async (item) => {
      const product = products.find((candidate) => candidate._id === item.productId)
      if (!product || item.isBonus) return item
      const updated = { ...item, ...(await getPrices(client._id, product, excludeBillId)) }
      return { ...updated, total: calculateItemTotal(updated) }
    }))
    const changedCount = repriced.filter((item, index) =>
      ["rate", "discount", "extraDiscount"].some((field) => Number(item[field] || 0) !== Number(items[index][field] || 0))
    ).length
    if (changedCount === 0) return
    const question = {
      title: `Use the prices of ${client.clientName}?`,
      message: `${changedCount} of the added products have another price or discount for this client.`,
      confirmLabel: "Use these prices",
      cancelLabel: "Keep prices",
      variant: "primary",
    }
    if (await askToConfirm(question)) onItemsChange(repriced)
  }

  /** Handles the window's keyboard shortcuts. Returns true when the key press was one of them. */
  const handleShortcut = (event) => {
    if (!isOpen) return false
    const modifierPressed = event.ctrlKey || event.metaKey

    if (event.key === "Escape" || (modifierPressed && event.shiftKey && event.key === "Enter")) close()
    else if (modifierPressed && event.key === "Enter") saveItem()
    else if (modifierPressed && !event.shiftKey && event.key.toLowerCase() === "b") addBonusItem()
    else return false

    event.preventDefault()
    return true
  }

  return {
    isOpen,
    items,
    products,
    currentItem,
    editingIndex,
    lastPurchase,
    productSearchRef,
    bonusSearchRefs,
    open,
    close,
    startNewItem,
    selectProduct,
    clearProduct,
    changeItem,
    addBonusItem,
    removeBonusItem,
    selectBonusProduct,
    changeBonusItem,
    saveItem,
    editItem,
    removeItem,
    clearItems,
    offerClientPrices,
    handleShortcut,
  }
}
