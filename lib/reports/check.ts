import type { PDFDocumentProxy } from "pdfjs-dist"

/** A finished report must stay easy to send. The longest one is about a third of this. */
export const MAX_BYTES = 2_000_000
/** The cover and the title page carry no number. */
const PLAIN_PAGES = 2

type Dest = [{ num: number; gen: number }, ...unknown[]]
type Expected = { size: number; pages: number; chapters: number }

/**
 * Reads the finished file the way a PDF reader does and returns what is wrong with it; an empty list is a good file.
 * Every page: its number, its fonts, and that each link leads to a page. The contents: each line shows the page it leads to.
 */
export async function faultsOf(pdf: PDFDocumentProxy, { size, pages, chapters }: Expected, onProgress?: (share: number) => void | Promise<void>): Promise<string[]> {
  const faults: string[] = []
  if (size > MAX_BYTES) faults.push("file size")
  if (pdf.numPages !== pages) faults.push("page count")
  const pageOf = async (dest: unknown) => (Array.isArray(dest) ? (await pdf.getPageIndex((dest as Dest)[0]).catch(() => -1)) + 1 : 0)
  const outline = (await pdf.getOutline()) ?? []
  if (outline.length !== chapters) faults.push("bookmarks")
  for (const leaf of outline.flatMap((o) => [o, ...o.items])) if (!(await pageOf(leaf.dest))) faults.push(`bookmark ${leaf.title}`)
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n)
    const [text, links, ops] = await Promise.all([page.getTextContent(), page.getAnnotations(), page.getOperatorList()])
    if (!ops.fnArray.length) faults.push(`page ${n} is empty`)
    const items = text.items.flatMap((i) => ("str" in i && i.str.trim() ? [{ str: i.str.trim(), x: i.transform[4] as number, y: i.transform[5] as number }] : []))
    if (n > PLAIN_PAGES && !items.some((i) => i.str === `${n} / ${pages}`)) faults.push(`number of page ${n}`)
    for (const name of new Set(text.items.flatMap((i) => ("fontName" in i ? [i.fontName] : [])))) {
      const font = page.commonObjs.has(name) ? (page.commonObjs.get(name) as { missingFile?: boolean } | null) : null
      if (!font || font.missingFile) faults.push(`font on page ${n}`)
    }
    for (const l of links) {
      const to = await pageOf(l.dest)
      if (!to) faults.push(`link on page ${n}`)
      const [, bottom, right, top] = l.rect as number[]
      // A line of the contents reaches the right margin and shows its page number there.
      const shown = right > page.view[2] - 60 && items.filter((i) => i.y >= bottom && i.y <= top).sort((a, b) => b.x - a.x)[0]?.str
      if (shown && shown !== String(to)) faults.push(`page number of ${l.contentsObj?.str ?? "a line"} in the contents`)
    }
    page.cleanup()
    await onProgress?.(n / pdf.numPages)
  }
  return faults
}
