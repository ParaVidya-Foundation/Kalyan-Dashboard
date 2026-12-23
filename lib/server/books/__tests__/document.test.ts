import { strToU8, zipSync } from "fflate"
import { describe, expect, it } from "vitest"
import { docx, epub, LANTERN_BOOK, scannedPdf, textPdf } from "@/test/support/book-files"
import { gutter, itemsToText, openBook, UnreadableBookError } from "../ingest/document"

describe("openBook", () => {
  it("reads the text of a PDF page by page", async () => {
    const book = await openBook(textPdf(LANTERN_BOOK), "pdf")
    expect(book.pageCount).toBe(10)
    expect((await book.page(3)).text).toContain("burns for exactly nine hours")
    await book.close()
  })
  it("splits a scanned open book into two pictures", async () => {
    const book = await openBook(scannedPdf(LANTERN_BOOK.slice(1, 3), true), "pdf")
    const page = await book.page(1)
    expect(page.text.trim()).toBe("")
    expect(await page.images!()).toHaveLength(2)
    await book.close()
  })
  it("reads EPUB chapters in order, without markup", async () => {
    const book = await openBook(epub([{ title: "One &amp; Only", html: "<p>First <b>bold</b>&nbsp;text.</p><script>bad()</script>" }, { title: "Two", html: "<p>Second.</p>" }, { title: "Three", html: "<p>Third.</p>" }]), "epub")
    expect(book.paged).toBe(false)
    const first = await book.page(1)
    expect(first.heading).toBe("One & Only")
    expect(first.text).toContain("First bold text.")
    expect(first.text).not.toContain("bad()")
    expect((await book.page(2)).heading).toBe("Two")
  })
  it("does not take the title of an EPUB for a chapter", async () => {
    const book = await openBook(epub([{ title: "The Whole Book", html: "<p>Text.</p>" }]), "epub")
    expect((await book.page(1)).heading).toBeNull()
  })
  it("reads Word headings as chapters", async () => {
    const book = await openBook(docx([{ text: "Planets", style: "Heading1" }, { text: "Mars &lt; Sun" }, { text: "Signs", style: "Heading1" }, { text: "Aries" }]), "docx")
    expect(book.pageCount).toBe(2)
    expect(await book.page(1)).toMatchObject({ heading: "Planets", text: "Planets\n\nMars < Sun" })
  })
  it("refuses files that are not what they claim, are broken, or unpack to something huge", async () => {
    const bad = (bytes: Uint8Array, kind: "pdf" | "epub" | "docx" | "txt") => expect(openBook(bytes, kind)).rejects.toBeInstanceOf(UnreadableBookError)
    await bad(strToU8("hello"), "pdf")
    await bad(strToU8("%PDF-1.7 broken"), "pdf")
    await bad(strToU8("hello"), "epub")
    await bad(strToU8("PK broken"), "docx")
    await bad(new Uint8Array([1, 0, 2]), "txt")
    await bad(zipSync({ "word/document.xml": new Uint8Array(201 * 1024 * 1024) }), "docx")
  }, 60_000)
})

it("joins the pieces of one printed line, as scanned PDFs store them", () => {
  const piece = (str: string, x: number, y: number) => ({ str, transform: [1, 0, 0, 1, x, y], width: str.length * 6, height: 10, hasEOL: true })
  const items = [piece("CH.", 60, 700), piece("13.]", 90, 701), piece("JATAKA", 200, 699), piece("First line,", 60, 685), piece("second line.", 60, 672), piece("Next paragraph.", 60, 640)]
  expect(itemsToText(items)).toBe("CH. 13.] JATAKA\nFirst line,\nsecond line.\n\nNext paragraph.\n")
})

it("finds the fold of an open book away from the exact middle", () => {
  const [width, height] = [200, 40]
  const pixels = new Uint8Array(width * height * 4).fill(255)
  // Ink everywhere except a strip around x = 90.
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (Math.abs(x - 90) > 5) pixels.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3)
  expect(Math.abs(gutter(pixels, width, height) - 90)).toBeLessThanOrEqual(4)
})
