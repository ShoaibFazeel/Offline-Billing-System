import { createInvoicePdf, downloadPdf, getInvoiceFileName, openPdf } from "../printing/pdf"
import Icon from "./Icon"

export default function GeneratePdfButton({ bill, products }) {
  const createBytes = () => createInvoicePdf(bill, { products, showDiscountAsAmount: false })

  return (
    <div className="flex items-center gap-2">
      <button onClick={() => downloadPdf(createBytes, getInvoiceFileName(bill))} className="chip" title="Download PDF">
        <Icon name="download" className="w-3.5 h-3.5" />
        Download
      </button>
      <button onClick={() => openPdf(createBytes)} className="chip" title="Print PDF">
        <Icon name="printer" className="w-3.5 h-3.5" />
        Print
      </button>
    </div>
  )
}
