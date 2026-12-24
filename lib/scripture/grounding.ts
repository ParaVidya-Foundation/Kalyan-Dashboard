import { z } from "zod"
import { foldText } from "@/lib/books/text"
import { isSchool, schoolsIn, type School } from "./catalog"
import { refsIn, versesOf } from "./refs"
import { isDevanagari, toIast } from "./sanskrit"

/**
 * The check between the model and the reader. The model returns paragraphs with quotations; what is
 * shown is decided here:
 *   - a quotation must stand word for word in its passage, and is then printed from the library;
 *   - a paragraph needs such a quotation, or it is removed;
 *   - what a school teaches needs a quotation from a commentary of that school;
 *   - a verse number in a paragraph must be one of the verses the model was given;
 *   - Sanskrit lines and quoted sentences in a paragraph must be in the passages.
 */
export const scriptureDraftSchema = z.object({
  found: z.boolean().describe("True only if the passages answer the question, at least in part."),
  parts: z.array(
    z.object({
      role: z.enum(["explanation", "school", "comparison"]).describe("school: what one tradition teaches. comparison: how traditions differ. explanation: everything else."),
      school: z.string().describe("For role school: the school id given with the passage. Otherwise empty."),
      text: z.string().describe("One paragraph, without verse text, quotation marks or source numbers."),
      sources: z.array(z.object({ passage: z.number().describe("Number of the passage."), quote: z.string().describe("Exact words copied from that passage, 4 to 40 words.") })),
    }),
  ),
  hindi: z.array(z.object({ passage: z.number(), text: z.string() })).describe("Only when the question is in Hindi: a Hindi rendering of the English verse translations used. Otherwise empty."),
  missing: z.string().describe("What the question asks that the passages do not cover, in one sentence. Empty if nothing."),
  followUps: z.array(z.string()).describe("Up to 3 short follow-up questions that these passages can answer."),
})
export type ScriptureDraft = z.infer<typeof scriptureDraftSchema>

export type GivenPassage = { id: number; kind: "text" | "translation" | "commentary"; school: string | null; verses: string[]; content: string }
export type CheckedPart = { role: "explanation" | "school" | "comparison"; school: School | null; text: string; quotes: { passage: number; text: string }[] }
export type Checked = { parts: CheckedPart[]; hindi: { passage: number; text: string }[]; removed: string[] }

const WORD = /[\p{L}\p{M}\p{N}]+/gu
const wordsOf = (text: string) => [...text.matchAll(WORD)].map((m) => ({ at: m.index, end: m.index + m[0].length, word: foldText(m[0]) }))

/** The stretch of `content` that a quotation copies, or null. Case, accents and punctuation may differ. */
export function locate(quote: string, content: string, least = 4): string | null {
  const pieces = quote.split(/\[?(?:\.{3,}|\u2026)\]?/).map((p) => wordsOf(p).map((w) => w.word)).filter((p) => p.length)
  if (pieces.reduce((n, p) => n + p.length, 0) < least) return null
  const source = wordsOf(content)
  const found: string[] = []
  let from = 0
  for (const piece of pieces) {
    let at = -1
    for (let i = from; i + piece.length <= source.length && at < 0; i++) if (piece.every((w, k) => source[i + k].word === w)) at = i
    if (at < 0) return null
    found.push(content.slice(source[at].at, source[at + piece.length - 1].end))
    from = at + piece.length
  }
  return found.join(" … ")
}

/** Sanskrit has long words: two of them are enough for a quotation. */
const LEAST = (quote: string) => (isDevanagari(quote) ? 2 : 4)

const QUOTED = /["“”„«]([^"“”„«»]{12,})["“”»]/gu

export function checkDraft(draft: ScriptureDraft, passages: GivenPassage[]): Checked | null {
  if (!draft.found) return null
  const given = new Set(passages.flatMap((p) => p.verses))
  const removed: string[] = []
  const parts: CheckedPart[] = []
  for (const part of draft.parts) {
    let text = part.text.trim()
    if (!text) continue
    const quotes = part.sources.flatMap(({ passage, quote }) => {
      const source = passages[passage - 1]
      const exact = source && locate(quote, source.content, LEAST(quote))
      return exact ? [{ passage: passage - 1, text: exact }] : []
    })
    if (!quotes.length) {
      removed.push("no quotation found in the sources")
      continue
    }
    const behind = new Set(quotes.flatMap((q) => (passages[q.passage].kind === "commentary" ? [passages[q.passage].school] : [])))
    const school = part.role === "school" && isSchool(part.school) ? part.school : null
    // Some authors belong to no school. What they say is shown as an explanation, with their name at the quotation.
    const role = part.role === "school" && !isSchool(part.school) && ![...behind].some(Boolean) ? "explanation" : part.role
    if (role === "school" && (!school || !behind.has(school))) {
      removed.push("a school's teaching without a quotation from that school")
      continue
    }
    if (part.role === "comparison" && [...behind].filter(Boolean).length < 2) {
      removed.push("a comparison without quotations from two schools")
      continue
    }
    if (schoolsIn(text).some((named) => !behind.has(named))) {
      removed.push("a school or teacher named without a quotation from it")
      continue
    }
    if (refsIn(text).some((r) => versesOf(r).some((v) => !given.has(v) && ![...given].some((g) => g.startsWith(`${v}.`))))) {
      removed.push("a verse number that is not in the sources")
      continue
    }
    const sanskrit = text.match(/[\u0900-\u097f][\u0900-\u097f\s।॥ऽ]*[।॥]{1,2}/gu)?.filter((line) => /ः|॥|्\s/u.test(line)) ?? []
    if (sanskrit.some((line) => !passages.some((p) => locate(line, p.content, 1)))) {
      removed.push("a Sanskrit line that is not in the sources")
      continue
    }
    // Words in quotation marks must be somebody's words. If they are not, they are only the model's own.
    text = text.replace(QUOTED, (all, inner: string) => (passages.some((p) => locate(inner, p.content, 1)) ? all : inner))
    parts.push({ role, school, text, quotes: quotes.filter((q, i) => quotes.findIndex((o) => o.passage === q.passage && o.text === q.text) === i) })
  }
  if (!parts.length) return null
  // Hindi only for a translation, and only Hindi: never a new "Sanskrit" verse.
  const hindi = draft.hindi.flatMap(({ passage, text }) => {
    const source = passages[passage - 1]
    return source?.kind === "translation" && isDevanagari(text) && !/॥/.test(text) && text.trim().length <= 1200 ? [{ passage: passage - 1, text: text.trim() }] : []
  })
  return { parts, hindi, removed }
}

/** For tests and reports: do two texts say the same verse? */
export const sameText = (a: string, b: string) => foldText(toIast(a)).replace(/[^a-z]/g, "") === foldText(toIast(b)).replace(/[^a-z]/g, "")
