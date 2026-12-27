import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib"
import toast from "react-hot-toast"
import { enableUnicodeText } from "../services/pdfUnicode"
import { completeSettings } from "./designs"
import { createInvoiceData } from "./documentData"
import { getFontKey, layoutDocument } from "./layout"

const FONT_NAMES = {
  helvetica: "Helvetica", "helvetica-bold": "HelveticaBold", "helvetica-italic": "HelveticaOblique", "helvetica-bold-italic": "HelveticaBoldOblique",
  times: "TimesRoman", "times-bold": "TimesRomanBold", "times-italic": "TimesRomanItalic", "times-bold-italic": "TimesRomanBoldItalic",
  courier: "Courier", "courier-bold": "CourierBold", "courier-italic": "CourierOblique", "courier-bold-italic": "CourierBoldOblique",
}

/** An empty PDF with fonts, and a function that measures text in them */
async function openPdfDocument(fontKeys) {
  const pdfDoc = await PDFDocument.create()
  enableUnicodeText(pdfDoc)
  const fonts = {}
  for (const key of new Set(fontKeys)) fonts[key] = await pdfDoc.embedFont(StandardFonts[FONT_NAMES[key]])
  const toColor = (hex) => rgb(...[1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255))
  return { pdfDoc, fonts, toColor, measure: (text, fontKey, size) => fonts[fontKey].widthOfTextAtSize(text, size) }
}

/** For the design screen, which can switch to any font at any moment */
export const loadTextMeasure = async () => (await openPdfDocument(Object.keys(FONT_NAMES))).measure

const getUsedFonts = ({ table, elements }) => [
  "helvetica-bold", // the CANCELLED stamp
  ...[true, false].map((bold) => getFontKey({ ...table, bold })),
  ...elements.filter((element) => element.type === "text").map(getFontKey),
]

/** So that a cancelled invoice can't be passed off as a valid one */
function drawCancelledStamp(page, font, color) {
  const scale = page.getWidth() / 410
  const y = Math.max(20, page.getHeight() - 405 * scale)
  page.drawText("CANCELLED", { x: 65 * scale, y, size: 58 * scale, font, color, opacity: 0.35, rotate: degrees(40) })
}

export async function renderPdf(design, data, { isCancelled = false } = {}) {
  const { pdfDoc, fonts, toColor, measure } = await openPdfDocument(getUsedFonts(design))
  const images = new Map()
  for (const { src } of design.elements.filter((element) => element.type === "image" && element.src)) {
    if (!images.has(src)) images.set(src, await (src.startsWith("data:image/png") ? pdfDoc.embedPng(src) : pdfDoc.embedJpg(src)))
  }

  for (const { width, height, operations } of layoutDocument(design, data, measure)) {
    const page = pdfDoc.addPage([width, height])
    for (const operation of operations) {
      const { x, w, h, thickness, color } = operation
      if (operation.kind === "text") {
        page.drawText(operation.text, { x, y: height - operation.y, size: operation.size, font: fonts[operation.fontKey], color: toColor(color) })
      } else if (operation.kind === "line") {
        page.drawLine({
          start: { x: operation.x1, y: height - operation.y1 },
          end: { x: operation.x2, y: height - operation.y2 },
          thickness,
          color: toColor(color),
          dashArray: operation.dashed ? [3, 2] : undefined,
        })
      } else if (operation.kind === "rect") {
        page.drawRectangle({
          x, y: height - operation.y - h, width: w, height: h,
          borderColor: thickness > 0 ? toColor(color) : undefined,
          borderWidth: thickness,
          color: operation.fill ? toColor(operation.fill) : undefined,
        })
      } else {
        page.drawImage(images.get(operation.src), { x, y: height - operation.y - h, width: w, height: h })
      }
    }
    if (isCancelled) drawCancelledStamp(page, fonts["helvetica-bold"], toColor("#d91a1a"))
  }
  return pdfDoc.save()
}

/** The PDF of a document, in the design that Tech Admin chose for it */
export async function createPdf(documentType, data, options) {
  const settings = completeSettings(await window.api.getPrintDesigns())[documentType]
  return renderPdf(settings[settings.printer], data, options)
}

export async function createInvoicePdf(bill, { products, showDiscountAsAmount }) {
  const [client, fieldOfficer, salesman, companyInfo] = await Promise.all([
    window.api.getClient(bill.clientId),
    window.api.getFieldOfficer(bill.fieldOfficerId),
    window.api.getSalesman(bill.salesmanId),
    window.api.getCompanyInfo(),
  ])
  const data = createInvoiceData({ bill, client, companyInfo, fieldOfficer, salesman, products, showDiscountAsAmount })
  return createPdf("invoice", data, { isCancelled: bill.isCancelled })
}

export const getInvoiceFileName = (bill) => `Invoice-${bill.billId || bill._id.substring(0, 8)}.pdf`

export function downloadFile(content, fileName, type) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([content], { type }))
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  // Not at once: the download still has to read it
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

/** Make a PDF and save it as a file. createBytes may return nothing when it already told the user why. */
export async function downloadPdf(createBytes, fileName) {
  try {
    const bytes = await createBytes()
    if (!bytes) return
    downloadFile(bytes, fileName, "application/pdf")
    toast.success("PDF generated successfully")
  } catch (error) {
    console.error("Error generating PDF:", error)
    toast.error("Failed to generate PDF")
  }
}

/** Make a PDF and open it in the computer's PDF viewer, from where it can be printed */
export async function openPdf(createBytes) {
  try {
    const bytes = await createBytes()
    if (!bytes) return
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result.split(",")[1])
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(new Blob([bytes]))
    })
    await window.api.openPdf(base64)
    toast.success("Opening PDF...")
  } catch (error) {
    console.error("Error opening PDF:", error)
    toast.error("Failed to open PDF")
  }
}
