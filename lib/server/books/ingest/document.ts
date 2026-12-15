import "server-only"
import { createRequire } from "node:module"
import path from "node:path"
import { strFromU8, unzipSync } from "fflate"
import type { BookFileKind } from "../../database.types"

/**
 * One way to read every supported format: a list of pages with text, plus pictures for OCR (two
 * when a scan shows an open book, so lines of facing pages are not read as one). EPUB, DOCX and TXT have no pages, so each chapter or section is one, and
 * `paged` is false: answers then cite the chapter instead of a page number.
 */
export type BookDocument = {
  paged: boolean
  pageCount: number
  page(n: number): Promise<{ text: string; heading: string | null; images: (() => Promise<Buffer[]>) | null }>
  close(): Promise<void>
}

/** The file itself is the problem, so trying again will not help. */
export class UnreadableBookError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "UnreadableBookError"
  }
}

const MAX_PAGES = 3000
const MAX_UNPACKED = 200 * 1024 * 1024

export async function openBook(bytes: Uint8Array, kind: BookFileKind): Promise<BookDocument> {
  const starts = strFromU8(bytes.subarray(0, 1024), true)
  if (kind === "pdf") {
    if (!starts.includes("%PDF-")) throw new UnreadableBookError("This is not a PDF file.")
    return openPdf(bytes)
  }
  if (kind !== "txt" && !starts.startsWith("PK")) throw new UnreadableBookError(`This is not a ${kind.toUpperCase()} file.`)
  const sections = kind === "txt" ? readText(bytes) : kind === "epub" ? readEpub(bytes) : readDocx(bytes)
  if (!sections.length) throw new UnreadableBookError("No text was found in this file.")
  return {
    paged: false,
    pageCount: sections.length,
    page: async (n) => ({ ...sections[n - 1], images: null }),
    close: async () => {},
  }
}

// ---------------------------------------------------------------- PDF
async function openPdf(bytes: Uint8Array): Promise<BookDocument> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs")
  const root = path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"))
  const folder = (name: string) => path.join(root, name).replaceAll("\\", "/") + "/"
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes), // pdf.js takes ownership of the buffer
    cMapUrl: folder("cmaps"),
    standardFontDataUrl: folder("standard_fonts"),
    wasmUrl: folder("wasm"),
    verbosity: 0,
  })
  const pdf = await task.promise.catch((error: Error) => {
    throw new UnreadableBookError(error.name === "PasswordException" ? "This PDF is password protected." : `This PDF cannot be opened: ${error.message}`)
  })
  if (pdf.numPages > MAX_PAGES) throw new UnreadableBookError(`Books can have up to ${MAX_PAGES} pages; this one has ${pdf.numPages}.`)

  // Top-level bookmarks are the chapters, when there are enough of them to be useful.
  const headings = new Map<number, string>()
  for (const item of (await pdf.getOutline().catch(() => null)) ?? []) {
    try {
      const target = typeof item.dest === "string" ? await pdf.getDestination(item.dest) : item.dest
      const title = item.title.replace(/\s+/g, " ").trim().slice(0, 200)
      if (target?.[0] && title) {
        const page = (await pdf.getPageIndex(target[0])) + 1
        if (!headings.has(page)) headings.set(page, title)
      }
    } catch {
      // A broken bookmark only costs that chapter name.
    }
  }
  if (headings.size < 3) headings.clear()

  return {
    paged: true,
    pageCount: pdf.numPages,
    async page(n) {
      const page = await pdf.getPage(n)
      const { items } = await page.getTextContent()
      return {
        text: itemsToText(items),
        heading: headings.get(n) ?? null,
        images: async () => {
          const { createCanvas } = await import("@napi-rs/canvas")
          const base = page.getViewport({ scale: 1 })
          // About 300 dpi for a normal book page, capped so an odd page size cannot exhaust memory.
          const viewport = page.getViewport({ scale: Math.min(300 / 72, 4000 / Math.max(base.width, base.height)) })
          const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
          await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport, background: "white" }).promise
          page.cleanup()
          const { width, height } = canvas
          if (width < height * 1.15) return [await canvas.encode("png")]
          const middle = gutter(canvas.getContext("2d").getImageData(0, 0, width, height).data, width, height)
          const half = (x: number, w: number) => {
            const side = createCanvas(w, height)
            side.getContext("2d").drawImage(canvas, x, 0, w, height, 0, 0, w, height)
            return side.encode("png")
          }
          return [await half(0, middle), await half(middle, width - middle)]
        },
      }
    },
    close: () => task.destroy(),
  }
}

type TextItem = { str: string; transform: number[]; width: number; height: number; hasEOL: boolean }

/** Lines and paragraphs from the pieces of text of a PDF page. */
export function itemsToText(items: readonly (TextItem | object)[]): string {
  let text = ""
  let last: { x: number; y: number; height: number } | null = null
  for (const item of items) {
    if (!("str" in item)) continue
    const [x, y] = [item.transform[4], item.transform[5]]
    if (item.str.trim()) {
      const height: number = item.height || last?.height || 0
      if (last && text.endsWith("\n")) {
        // Scanned books often end the line after every word: what continues to the right at the same height is one line.
        if (x >= last.x - 1 && Math.abs(last.y - y) < Math.min(last.height, height) * 0.4) text = `${text.trimEnd()} `
        // A gap clearly larger than the line height is a paragraph break.
        else if (last.y - y > Math.max(last.height, height) * 1.9) text += "\n"
      }
      last = { x: x + item.width, y, height }
    }
    text += item.str + (item.hasEOL ? "\n" : "")
  }
  return text
}

/** Where an open book folds: the strip with the least ink near the middle of the picture. */
export function gutter(rgba: ArrayLike<number>, width: number, height: number): number {
  const strip = Math.max(1, Math.round(width * 0.01))
  let best = { x: width >> 1, score: Infinity }
  for (let x = Math.round(width * 0.42); x <= width * 0.58; x += strip) {
    let dark = 0
    for (let y = 0; y < height; y += 4) for (let c = x - strip; c < x + strip; c += 2) if (rgba[(y * width + c) * 4 + 1] < 140) dark++
    // Prefer the middle when several strips are equally empty.
    const score = dark + (Math.abs(x - width / 2) / width) * height * 0.05
    if (score < best.score) best = { x, score }
  }
  return best.x
}

// ---------------------------------------------------------------- EPUB, DOCX, TXT
type Section = { text: string; heading: string | null }

function unzip(bytes: Uint8Array, wanted: (name: string) => boolean): Record<string, Uint8Array> {
  let total = 0
  try {
    return unzipSync(bytes, {
      filter(file) {
        if (!wanted(file.name)) return false
        total += file.originalSize
        if (total > MAX_UNPACKED) throw new UnreadableBookError("This file unpacks to more than 200 MB.")
        return true
      },
    })
  } catch (error) {
    throw error instanceof UnreadableBookError ? error : new UnreadableBookError("This file is damaged and cannot be unpacked.")
  }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…" }
const decode = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi, (whole, dec, hex, name) => {
    const code = dec ? Number(dec) : hex ? parseInt(hex, 16) : null
    return code === null ? (ENTITIES[String(name).toLowerCase()] ?? whole) : code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ""
  })
const attribute = (tag: string, name: string) => decode(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i").exec(tag)?.[1] ?? "")

function readEpub(bytes: Uint8Array): Section[] {
  const files = unzip(bytes, (name) => /\.(opf|x?html?|xml)$/i.test(name))
  const read = (name: string) => (files[name] ? strFromU8(files[name]) : null)
  const opfPath = attribute(/<rootfile\b[^>]*>/i.exec(read("META-INF/container.xml") ?? "")?.[0] ?? "", "full-path")
  const opf = read(opfPath)
  if (!opf) throw new UnreadableBookError("This EPUB has no table of contents file.")
  const hrefs = new Map([...opf.matchAll(/<item\b[^>]*>/gi)].map(([tag]) => [attribute(tag, "id"), attribute(tag, "href")]))
  const sections = [...opf.matchAll(/<itemref\b[^>]*>/gi)].flatMap(([tag]) => {
    const href = hrefs.get(attribute(tag, "idref"))
    const html = href && read(path.posix.join(path.posix.dirname(opfPath), decodeURIComponent(href.split("#")[0])))
    return html ? htmlSections(html) : []
  })
  // One or two headings are the book's title, not its chapters.
  return new Set(sections.flatMap((s) => s.heading ?? [])).size < 3 ? sections.map((s) => ({ ...s, heading: null })) : sections
}

/** Split at h1 and h2, so each section carries its own heading. */
function htmlSections(html: string): Section[] {
  const body = html.replace(/^[\s\S]*?<body\b[^>]*>/i, "").replace(/<(script|style|head|svg)\b[\s\S]*?<\/\1>/gi, "")
  return body.split(/(?=<h[12]\b)/i).flatMap((part) => {
    const title = /^<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/i.exec(part)
    const plain = (s: string) => decode(s.replace(/\s+/g, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h\d|tr|blockquote|section)>/gi, "\n\n").replace(/<\/t[dh]>/gi, " ").replace(/<[^>]*>/g, ""))
    const text = plain(part).trim()
    return text ? [{ text, heading: title ? plain(title[1]).replace(/\s+/g, " ").trim().slice(0, 200) || null : null }] : []
  })
}

function readDocx(bytes: Uint8Array): Section[] {
  const xml = unzip(bytes, (name) => name === "word/document.xml")["word/document.xml"]
  if (!xml) throw new UnreadableBookError("This Word file has no text.")
  const sections: Section[] = []
  for (const [paragraph] of strFromU8(xml).matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) {
    const text = decode([...paragraph.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(?:tab|br)\b[^>]*>/g)].map((m) => m[1] ?? " ").join("")).trim()
    if (!text) continue
    if (/<w:pStyle w:val="(?:Heading[12]|Title)"/.test(paragraph)) sections.push({ text, heading: text.slice(0, 200) })
    else if (sections.length) sections[sections.length - 1].text += `\n\n${text}`
    else sections.push({ text, heading: null })
  }
  return sections
}

function readText(bytes: Uint8Array): Section[] {
  if (bytes.subarray(0, 4096).includes(0)) throw new UnreadableBookError("This is not a plain text file.")
  const text = new TextDecoder("utf-8").decode(bytes)
  // Form feeds are page breaks in many text exports.
  return text.split("\f").flatMap((part) => (part.trim() ? [{ text: part, heading: null }] : []))
}
