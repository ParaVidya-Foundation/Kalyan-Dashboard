import { z } from "zod"
import { foldText, type PageStart } from "./text"
import type { BookSource } from "./types"

/**
 * The check that keeps answers honest. The model must back every paragraph with exact quotes from
 * the passages it was given. Each quote is looked up in that passage here; a paragraph whose quotes
 * cannot be found is dropped, and an answer with nothing left becomes "not in the books".
 */
export const draftSchema = z.object({
  found: z.boolean().describe("True only if the passages answer the question, at least in part."),
  paragraphs: z.array(
    z.object({
      text: z.string().describe("One paragraph or list of the answer, in Markdown, without source numbers."),
      sources: z.array(z.object({ passage: z.number().describe("Number of the passage."), quote: z.string().describe("Exact words copied from that passage, 6 to 40 words.") })),
    }),
  ),
  missing: z.string().describe("What the question asks that the passages do not cover, in one sentence. Empty if nothing."),
  followUps: z.array(z.string()).describe("Up to 3 short follow-up questions that these passages can answer."),
})
export type Draft = z.infer<typeof draftSchema>

export type Passage = {
  id: number
  bookId: string
  slug: string
  title: string
  author: string
  chapter: string | null
  pageStart: number | null
  pageEnd: number | null
  labelStart: string | null
  labelEnd: string | null
  pages: PageStart[]
  content: string
}

const letters = (text: string) => foldText(text).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()

const quoteParts = (quote: string) => quote.split(/\[?(?:\.{3,}|\u2026)\]?/).map(letters).filter(Boolean)

/** Is this quote really in the passage? Ignores case, accents, punctuation and line breaks. */
export function quoteIsIn(quote: string, content: string): boolean {
  const haystack = ` ${letters(content)} `
  const parts = quoteParts(quote)
  return parts.join(" ").split(" ").length >= 4 && parts.every((part) => haystack.includes(` ${part} `))
}

export function pageLabel(p: Pick<Passage, "pageStart" | "pageEnd" | "labelStart" | "labelEnd">): string | null {
  const range = (a: string | number, b: string | number | null) => (b === null || b === a ? `${a}` : `${a}–${b}`)
  if (p.labelStart) return `p. ${range(p.labelStart, p.labelEnd)}`
  return p.pageStart ? `file page ${range(p.pageStart, p.pageEnd)}` : null
}

/** The page or pages a quote stands on: usually one, even when the passage runs over several. */
export function quotePage(quote: string, p: Passage): string | null {
  if (!p.pages.length) return pageLabel(p)
  const haystack = ` ${letters(p.content)} `
  const wordsBefore = (text: string) => text.split(" ").filter(Boolean).length
  const places = quoteParts(quote).map((part) => {
    const from = wordsBefore(haystack.slice(0, Math.max(0, haystack.indexOf(` ${part} `))))
    return [from, from + wordsBefore(part) - 1]
  })
  const starts = p.pages.map((page) => wordsBefore(letters(p.content.slice(0, page.at))))
  const pageAt = (word: number) => p.pages[Math.max(0, starts.findLastIndex((start) => start <= word))]
  const first = pageAt(Math.min(...places.map((x) => x[0])))
  const last = pageAt(Math.max(...places.map((x) => x[1])))
  return pageLabel({ pageStart: first.no, pageEnd: last.no, labelStart: first.label, labelEnd: last.label })
}

export type Grounded = { text: string; sources: BookSource[]; droppedParagraphs: number }

/** Keep only what the passages support. Returns null when nothing is left. */
export function ground(draft: Draft, passages: Passage[]): Grounded | null {
  if (!draft.found) return null
  const sources: BookSource[] = []
  const numbers = new Map<string, number>()
  const paragraphs: string[] = []
  for (const paragraph of draft.paragraphs) {
    const cited: number[] = []
    for (const { passage: index, quote } of paragraph.sources) {
      const passage = passages[index - 1]
      if (!passage || !quoteIsIn(quote, passage.content)) continue
      const page = quotePage(quote, passage)
      const place = `${index} ${page}`
      let n = numbers.get(place)
      if (!n) {
        n = sources.length + 1
        numbers.set(place, n)
        sources.push({ n, slug: passage.slug, title: passage.title, author: passage.author, chapter: passage.chapter, page, excerpt: quote.trim().slice(0, 400) })
      }
      if (!cited.includes(n)) cited.push(n)
    }
    const text = paragraph.text.trim()
    if (text && cited.length) paragraphs.push(`${text} ${cited.sort((a, b) => a - b).map((n) => `[${n}]`).join("")}`)
  }
  if (!paragraphs.length) return null
  return { text: paragraphs.join("\n\n"), sources, droppedParagraphs: draft.paragraphs.length - paragraphs.length }
}
