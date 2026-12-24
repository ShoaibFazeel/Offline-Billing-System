// The standard PDF fonts only cover Western characters, and pdf-lib throws on anything else
// (Urdu, Arabic, ...). Text they can't encode is drawn by the browser instead, which handles
// letter joining and right-to-left order, and is placed in the PDF as a sharp image.
const PIXELS_PER_POINT = 6
const PADDING = 2 // points, so that overhanging letters are not clipped
const RTL_CHARACTERS = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/

const cleanText = (text) => String(text ?? "").replace(/[\r\n\t]+/g, " ")

const canEncode = (font, text) => {
  try {
    font.encodeText(text)
    return true
  } catch {
    return false
  }
}

const prepareContext = (canvas, text, font, size) => {
  const ctx = canvas.getContext("2d")
  const style = /Italic|Oblique/.test(font.name) ? "italic" : "normal"
  const weight = /Bold/.test(font.name) ? "bold" : "normal"
  ctx.font = `${style} ${weight} ${size * PIXELS_PER_POINT}px "Times New Roman", "Segoe UI", serif`
  ctx.direction = RTL_CHARACTERS.test(text) ? "rtl" : "ltr"
  ctx.textAlign = "left"
  ctx.textBaseline = "alphabetic"
  return ctx
}

const renderText = (text, font, size, color) => {
  const canvas = document.createElement("canvas")
  const metrics = prepareContext(canvas, text, font, size).measureText(text)
  const padding = PADDING * PIXELS_PER_POINT
  const ascent = Math.ceil(metrics.actualBoundingBoxAscent) + padding
  const descent = Math.ceil(metrics.actualBoundingBoxDescent) + padding
  canvas.width = Math.ceil(metrics.width) + padding * 2
  canvas.height = ascent + descent

  // Resizing a canvas resets its context
  const ctx = prepareContext(canvas, text, font, size)
  const channel = (value) => Math.round((value || 0) * 255)
  ctx.fillStyle = `rgb(${channel(color?.red)}, ${channel(color?.green)}, ${channel(color?.blue)})`
  ctx.fillText(text, padding, ascent)

  return {
    png: canvas.toDataURL("image/png"),
    width: canvas.width / PIXELS_PER_POINT,
    height: canvas.height / PIXELS_PER_POINT,
    descent: descent / PIXELS_PER_POINT,
  }
}

/** Call right after PDFDocument.create(), before adding pages or fonts. */
export function enableUnicodeText(pdfDoc) {
  const pendingText = []
  const measuringCanvas = document.createElement("canvas")

  const embedFont = pdfDoc.embedFont.bind(pdfDoc)
  pdfDoc.embedFont = async (...args) => {
    const font = await embedFont(...args)
    const widthOfTextAtSize = font.widthOfTextAtSize.bind(font)
    font.widthOfTextAtSize = (rawText, size) => {
      const text = cleanText(rawText)
      if (canEncode(font, text)) return widthOfTextAtSize(text, size)
      return prepareContext(measuringCanvas, text, font, size).measureText(text).width / PIXELS_PER_POINT
    }
    return font
  }

  const addPage = pdfDoc.addPage.bind(pdfDoc)
  pdfDoc.addPage = (...args) => {
    const page = addPage(...args)
    const drawText = page.drawText.bind(page)
    page.drawText = (rawText, options) => {
      const text = cleanText(rawText)
      if (canEncode(options.font, text)) drawText(text, options)
      else pendingText.push({ page, text, options })
    }
    return page
  }

  const save = pdfDoc.save.bind(pdfDoc)
  pdfDoc.save = async (...args) => {
    const images = new Map()
    for (const { page, text, options } of pendingText.splice(0)) {
      const { x, y, size, font, color } = options
      const key = JSON.stringify([text, font.name, size, color])
      if (!images.has(key)) {
        const rendered = renderText(text, font, size, color)
        images.set(key, { ...rendered, image: await pdfDoc.embedPng(rendered.png) })
      }
      const { image, width, height, descent } = images.get(key)
      page.drawImage(image, { x: x - PADDING, y: y - descent, width, height })
    }
    return save(...args)
  }
}
