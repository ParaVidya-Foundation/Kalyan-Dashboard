import path from "node:path"
import { createCanvas, GlobalFonts, PDFDocument, type SKRSContext2D } from "@napi-rs/canvas"
import { strToU8, zipSync } from "fflate"

/** Small books made on the spot, with text written for these tests. */

// A font that comes with pdf.js, so tests do not depend on fonts installed on the machine.
GlobalFonts.registerFromPath(path.resolve("node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf"), "Book")

export type TestPage = { header?: string; footer?: string; lines: string[] }

const draw = (c: SKRSContext2D, page: TestPage, left = 60) => {
  c.fillStyle = "black"
  c.font = "13px Book"
  if (page.header) c.fillText(page.header, left + 120, 40)
  page.lines.forEach((line, i) => line && c.fillText(line, left, 90 + i * 20))
  if (page.footer) c.fillText(page.footer, left + 230, 800)
}

/** A PDF with a text layer. */
export function textPdf(pages: TestPage[]): Buffer {
  const doc = new PDFDocument()
  for (const page of pages) {
    draw(doc.beginPage(595, 842) as unknown as SKRSContext2D, page)
    doc.endPage()
  }
  return doc.close()
}

/** A PDF of pictures, like a scan: no text layer. Two pages per sheet when `spread` is set. */
export function scannedPdf(pages: TestPage[], spread = false): Buffer {
  const doc = new PDFDocument()
  for (let i = 0; i < pages.length; i += spread ? 2 : 1) {
    const width = spread ? 1190 : 595
    const picture = createCanvas(width * 3, 842 * 3)
    const c = picture.getContext("2d")
    c.fillStyle = "white"
    c.fillRect(0, 0, picture.width, picture.height)
    c.scale(3, 3)
    draw(c, pages[i])
    if (spread && pages[i + 1]) draw(c, pages[i + 1], 655)
    ;(doc.beginPage(width, 842) as unknown as SKRSContext2D).drawImage(picture, 0, 0, width, 842)
    doc.endPage()
  }
  return doc.close()
}

export const epub = (chapters: { title: string; html: string }[]) =>
  zipSync({
    mimetype: strToU8("application/epub+zip"),
    "META-INF/container.xml": strToU8(`<container><rootfiles><rootfile full-path="OPS/book.opf" media-type="x"/></rootfiles></container>`),
    "OPS/book.opf": strToU8(`<package><manifest>${chapters.map((_, i) => `<item id="c${i}" href="text/c%20${i}.xhtml"/>`).join("")}</manifest><spine>${chapters.map((_, i) => `<itemref idref="c${i}"/>`).join("")}</spine></package>`),
    ...Object.fromEntries(chapters.map((c, i) => [`OPS/text/c ${i}.xhtml`, strToU8(`<html><head><title>x</title><style>p{}</style></head><body><h1>${c.title}</h1>${c.html}</body></html>`)])),
  })

export const docx = (paragraphs: { text: string; style?: string }[]) =>
  zipSync({ "word/document.xml": strToU8(`<w:document><w:body>${paragraphs.map((p) => `<w:p><w:pPr>${p.style ? `<w:pStyle w:val="${p.style}"/>` : ""}</w:pPr><w:r><w:t xml:space="preserve">${p.text}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`) })

const FILLER = ["The teacher walks slowly beside the river and speaks", "of patience, study and the careful keeping of notes.", "A student who hurries will often miss what matters,", "while one who waits will see the pattern by himself."]

/** A ten-page book: cover, then printed pages 1 to 9, with two chapters. */
export const LANTERN_BOOK: TestPage[] = [
  { lines: ["The Lantern Primer", "", "Written for automated tests"] },
  ...Array.from({ length: 9 }, (_, i): TestPage => {
    const lines = [...FILLER]
    if (i === 0) lines.unshift("CHAPTER I", "The Blue Lantern", "")
    if (i === 1) lines.push("", "The blue lantern must be lit on the third evening after", "the festival of Orrin, and it burns for exactly nine hours.")
    if (i === 5) lines.unshift("CHAPTER II", "The Copper Bell", "")
    if (i === 6) lines.push("", "The copper bell is rung seven times to welcome a guest", "from the northern valley, never after sunset.")
    return { header: "The Lantern Primer", footer: String(i + 1), lines }
  }),
]
