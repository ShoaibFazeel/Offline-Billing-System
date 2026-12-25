import { useEffect, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { useLazyData } from "../hooks/useLazyData"
import { useRecordEditor } from "../hooks/useRecordEditor"
import { useSession } from "../hooks/useSession"
import storageService from "../services/StorageService"
import { CheckboxField, TextField } from "./FormFields"
import { Badge, LoadMoreButton, PageLayout } from "./PageParts"
import { RecordForm, RecordPageHeader, RecordTable, SearchCard } from "./RecordPage"

const EMPTY_PRODUCT = {
  productName: "",
  productPrice: "",
  purchasePrice: "",
  hasInfiniteQuantity: true,
  quantity: 0,
  companyName: "",
  containerSize: "",
  batchNumber: "",
  codeNumber: "",
}

const COLUMNS = [
  { title: "Product Name", look: "main", render: (product) => product.productName },
  { title: "Company", render: (product) => (product.companyName ? `🏢 ${product.companyName}` : "-") },
  { title: "Container Size", render: (product) => (product.containerSize ? `📦 ${product.containerSize}` : "-") },
  { title: "Code No.", render: (product) => product.codeNumber || "-" },
  { title: "Batch No.", render: (product) => product.batchNumber || "-" },
  { title: "Sale Price", look: "price", render: (product) => `PKR ${product.productPrice.toFixed(2)}` },
  { title: "Stock Status", look: "badge", render: (product) => <StockBadge product={product} /> },
]

function StockBadge({ product }) {
  if (product.hasInfiniteQuantity) return <Badge color="green">Unlimited Stock</Badge>
  if (product.quantity === 0) return <Badge color="red">Out of Stock</Badge>
  return <Badge color="blue">{product.quantity} in stock</Badge>
}

/** Opens the product from the dashboard's "Update Stock" link once, after searching for it if needed */
function useProductFromLink({ products, loading, searchTerm, setSearchTerm, openProduct }) {
  const [searchParams] = useSearchParams()
  const productId = searchParams.get("edit")
  const productName = searchParams.get("name")
  const openedId = useRef(null)

  useEffect(() => {
    if (!productId || loading || openedId.current === productId) return
    const product = products.find(({ _id }) => _id === productId)
    if (product) {
      openedId.current = productId
      openProduct(product)
    } else if (productName && searchTerm !== productName) {
      setSearchTerm(productName)
    }
  }, [productId, productName, products, loading, searchTerm])
}

export default function InventoryManagement() {
  const { can } = useSession()
  const [searchTerm, setSearchTerm] = useState(() => storageService.getLocalItem("inventorySearchTerm") || "")
  const products = useLazyData("products", { search: searchTerm })
  const editor = useRecordEditor({
    kind: "products",
    label: "Product",
    emptyRecord: EMPTY_PRODUCT,
    canEdit: can("inventory", "write"),
    api: {
      add: (product) => window.api.addProduct(product),
      update: (product) => window.api.updateProduct(product),
      remove: (id) => window.api.deleteProduct(id),
    },
    onChanged: products.refresh,
  })

  useEffect(() => {
    storageService.setLocalItem("inventorySearchTerm", searchTerm)
  }, [searchTerm])

  useProductFromLink({
    products: products.data,
    loading: products.loading,
    searchTerm,
    setSearchTerm,
    openProduct: editor.openExisting,
  })

  return (
    <PageLayout>
      <RecordPageHeader
        icon="box"
        title="Inventory Management"
        subtitle="Manage products, pricing, stock levels, and packaging"
        addLabel="Add New Product"
        editor={editor}
      />
      <SearchCard value={searchTerm} onChange={setSearchTerm} placeholder="Search products by name, company, or code number..." />
      <RecordTable
        title="Product Catalog"
        count={`${products.data.length} shown of ${products.total}`}
        columns={COLUMNS}
        records={products.data}
        emptyText={searchTerm ? "No products found matching your search term." : "No products available. Add your first product!"}
        editor={editor}
        loading={products.loading}
        loadingText="Loading catalog..."
        error={products.error}
        onRetry={products.refresh}
      />
      {products.hasMore && <LoadMoreButton label="Load More Products" isLoading={products.loading} onClick={products.loadMore} />}
      {editor.record && <ProductForm editor={editor} />}
    </PageLayout>
  )
}

function ProductForm({ editor }) {
  const { can } = useSession()
  const { record, isNew, field } = editor

  return (
    <RecordForm
      icon="box"
      title={isNew ? "Add New Product" : "Edit Product"}
      submitLabel={isNew ? "Add Product" : "Update Product"}
      editor={editor}
    >
      <TextField label="Product Name *" type="text" required autoFocus {...field("productName")} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TextField label="Price (PKR) *" type="number" step="0.01" min="0" required {...field("productPrice")} />
        {can("profit") && (
          <TextField
            label="Purchase Price"
            isOptional
            type="number"
            placeholder="What you pay, for profit reports"
            disabled={!can("profit", "write")}
            step="0.01"
            min="0"
            {...field("purchasePrice")}
            value={record.purchasePrice || ""} // 0 means that it was never entered
          />
        )}
        <TextField label="Container Size" type="text" placeholder="e.g., 500ml, 1kg" {...field("containerSize")} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <TextField label="Code Number" isOptional type="text" {...field("codeNumber")} />
        <TextField label="Batch Number" isOptional type="text" {...field("batchNumber")} />
      </div>
      <TextField label="Company Name" type="text" {...field("companyName")} />
      <CheckboxField
        label="Unlimited Quantity Available"
        checked={record.hasInfiniteQuantity}
        onChange={field("hasInfiniteQuantity").onChange}
      />
      {!record.hasInfiniteQuantity && (
        <TextField label="Available Stock Quantity *" type="number" min="0" step="any" required {...field("quantity")} />
      )}
    </RecordForm>
  )
}
