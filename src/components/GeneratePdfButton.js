import { createInvoicePdf, downloadPdf, getInvoiceFileName, openPdf } from "../printing/pdf"
import Icon from "./Icon"

export default function GeneratePdfButton({ bill, products }) {
  const createBytes = () => createInvoicePdf(bill, { products, showDiscountAsAmount: false })

  const buttonClass =
    "inline-flex min-w-[88px] items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all shadow-sm hover:-translate-y-0.5 whitespace-nowrap"

  return (
    <div className="flex items-center gap-2 rounded-full bg-slate-50 p-1 border border-slate-200">
      <button
        onClick={() => downloadPdf(createBytes, getInvoiceFileName(bill))}
        className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700 border border-blue-600 hover:shadow-md`}
        title="Download PDF"
      >
        <Icon name="download" className="w-3.5 h-3.5" />
        Download
      </button>
      <button
        onClick={() => openPdf(createBytes)}
        className={`${buttonClass} bg-white text-slate-700 hover:bg-slate-50 border border-slate-300 hover:border-slate-400 hover:shadow-md`}
        title="Print PDF"
      >
        <Icon name="printer" className="w-3.5 h-3.5" />
        Print
      </button>
    </div>
  )
}
