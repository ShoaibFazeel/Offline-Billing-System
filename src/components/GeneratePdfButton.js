"use client"
import { createInvoicePdf, downloadPdf, getInvoiceFileName, openPdf } from "../printing/pdf"

function GeneratePdfButton({ bill, className = "", showDiscountAsAmount = false, products = [] }) {
  const createBytes = () => createInvoicePdf(bill, { products, showDiscountAsAmount })

  const buttonClass =
    "inline-flex min-w-[88px] items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all shadow-sm hover:-translate-y-0.5 whitespace-nowrap"

  return (
    <div className={`flex items-center gap-2 rounded-full bg-slate-50 p-1 border border-slate-200 ${className}`}>
      <button
        onClick={() => downloadPdf(createBytes, getInvoiceFileName(bill))}
        className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700 border border-blue-600 hover:shadow-md`}
        title="Download PDF"
      >
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        Download
      </button>
      <button
        onClick={() => openPdf(createBytes)}
        className={`${buttonClass} bg-white text-slate-700 hover:bg-slate-50 border border-slate-300 hover:border-slate-400 hover:shadow-md`}
        title="Print PDF"
      >
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
        </svg>
        Print
      </button>
    </div>
  )
}

export default GeneratePdfButton
