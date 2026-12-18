import "server-only"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { itemsToText } from "../books/ingest/document"

/**
 * Untrusted PDFs: check, then turn each page into a picture and its text. Readers only ever get
 * these, so nothing active in a PDF can reach them.
 */
export class BadPdfError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "BadPdfError"
  }
}

const PAGE_WIDTH = 1400
const MAX_SIDE = 3200
const PAGE_TIMEOUT_MS = 20_000

/** Things a paper never needs. Names can be hidden inside compressed parts, so the parsed file is checked too. */
const ACTIVE = /\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia|XFA|SubmitForm|ImportData|GoToE)\b/

export type OpenPdf = {
  pageCount: number
  page(n: number): Promise<{ image: Buffer; text: string; width: number; height: number }>
  close(): Promise<void>
}

export async function openPaper(bytes: Uint8Array, maxPages: number): Promise<OpenPdf> {
  const head = Buffer.from(bytes.subarray(0, 1024)).toString("latin1")
  const tail = Buffer.from(bytes.subarray(-2048)).toString("latin1")
  if (!head.startsWith("%PDF-") || !tail.includes("%%EOF")) throw new BadPdfError("This is not a complete PDF file.")
  // Compressed parts are noise here and would match by chance. "#4a" is another way to write a letter of a name.
  const raw = Buffer.from(bytes).toString("latin1").replace(/stream\r?\n[\s\S]*?endstream/g, "").replace(/#([0-9a-fA-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
  if (ACTIVE.test(raw)) throw new BadPdfError("This PDF contains scripts, forms or attached files. Please export it again as a plain PDF.")

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs")
  const folder = (name: string) => `${path.join(process.cwd(), "node_modules/pdfjs-dist", name).replaceAll("\\", "/")}/`
  if (!pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(`${folder("legacy/build")}pdf.worker.mjs`).href
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes), // pdf.js takes ownership of the buffer
    cMapUrl: folder("cmaps"), standardFontDataUrl: folder("standard_fonts"), wasmUrl: folder("wasm"),
    enableXfa: false, maxImageSize: 40_000_000, canvasMaxAreaInBytes: 120_000_000, useSystemFonts: false, verbosity: 0,
  })
  const pdf = await task.promise.catch((error: Error) => {
    throw new BadPdfError(error.name === "PasswordException" ? "This PDF is protected with a password." : "This PDF is damaged and can't be opened.")
  })
  const refuse = async (message: string) => {
    await task.destroy()
    throw new BadPdfError(message)
  }
  if (pdf.numPages > maxPages) await refuse(`A paper can have up to ${maxPages} pages. This one has ${pdf.numPages}.`)
  const [scripts, files, meta] = await Promise.all([pdf.getJSActions(), pdf.getAttachments(), pdf.getMetadata().catch(() => null)])
  const info = meta?.info as { IsXFAPresent?: boolean } | undefined
  if (scripts || files || info?.IsXFAPresent) await refuse("This PDF contains scripts, forms or attached files. Please export it again as a plain PDF.")

  return {
    pageCount: pdf.numPages,
    async page(n) {
      const { createCanvas } = await import("@napi-rs/canvas")
      const page = await pdf.getPage(n)
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: Math.min(PAGE_WIDTH / base.width, MAX_SIDE / Math.max(base.width, base.height)) })
      const [width, height] = [Math.max(1, Math.ceil(viewport.width)), Math.max(1, Math.ceil(viewport.height))]
      const canvas = createCanvas(width, height)
      const drawing = page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport, background: "white", annotationMode: pdfjs.AnnotationMode.DISABLE })
      const timer = setTimeout(() => drawing.cancel(), PAGE_TIMEOUT_MS)
      try {
        await drawing.promise
      } catch {
        throw new BadPdfError(`Page ${n} of this PDF could not be drawn.`)
      } finally {
        clearTimeout(timer)
      }
      const { items } = await page.getTextContent()
      const image = await canvas.encode("webp", 80)
      page.cleanup()
      return { image, text: itemsToText(items).replaceAll("\u0000", "").trim().slice(0, 30_000), width, height }
    },
    close: () => task.destroy(),
  }
}
