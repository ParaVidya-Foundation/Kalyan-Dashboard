/** Draw pages of a PDF as PNG files, to look at a report while working on it: npx tsx scripts/pdf-shots.mts file.pdf outDir [pages like 1,2,5-8] */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createCanvas } from "@napi-rs/canvas"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"

const [file, out, which] = process.argv.slice(2)
const doc = await getDocument({ data: new Uint8Array(readFileSync(file)), verbosity: 0 }).promise
const pages = which ? which.split(",").flatMap((p) => { const [a, b = a] = p.split("-").map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i) }) : Array.from({ length: doc.numPages }, (_, i) => i + 1)
mkdirSync(out, { recursive: true })
// Eight pages to a sheet.
const w = 460, h = 651, cols = 4
for (let s = 0; s < pages.length; s += 8) {
  const part = pages.slice(s, s + 8)
  const sheet = createCanvas(w * Math.min(cols, part.length), h * Math.ceil(part.length / cols))
  const g = sheet.getContext("2d")
  for (const [i, n] of part.entries()) {
    const page = await doc.getPage(n)
    const viewport = page.getViewport({ scale: w / page.getViewport({ scale: 1 }).width })
    const c = createCanvas(w, h)
    await page.render({ canvas: c as never, canvasContext: c.getContext("2d") as never, viewport }).promise
    g.drawImage(c, (i % cols) * w, Math.floor(i / cols) * h)
    g.strokeStyle = "#999"
    g.strokeRect((i % cols) * w, Math.floor(i / cols) * h, w, h)
  }
  writeFileSync(`${out}/sheet-${String(s / 8 + 1).padStart(2, "0")}.png`, sheet.toBuffer("image/png"))
}
console.log(doc.numPages, "pages")
