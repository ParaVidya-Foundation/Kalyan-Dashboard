/**
 * Turning extracted book pages into clean, citable passages. Pure functions, no I/O.
 *
 * Pages arrive as raw lines (a blank line marks a paragraph gap). Running headers and footers are
 * removed, printed page numbers are worked out by agreement between neighbouring pages, chapters
 * come from the file's outline or from headings in the text, and the result is cut into
 * overlapping passages that never cross a chapter and know their first and last page.
 */

/** `text` holds a form feed between the two printed pages of a scan that shows an open book. */
export type RawPage = { no: number; text: string; /** Outline entry that starts on this page. */ heading?: string | null }

export type Chunk = {
  ordinal: number
  chapter: string | null
  pageStart: number | null
  pageEnd: number | null
  labelStart: string | null
  labelEnd: string | null
  /** Where each page begins in `content`, so a quote can be traced to its own page. */
  pages: PageStart[]
  content: string
}
export type PageStart = { at: number; no: number; label: string | null }

/** Passage size in characters. About 300 tokens: small enough to cite, within the embedder's 512. */
const TARGET = 1200
const MAX = 1600
const OVERLAP = 200

const SANSKRIT: Record<string, string> = { ś: "sh", ṣ: "sh", ṛ: "ri", ṝ: "ri", ḷ: "l", ṃ: "m", ṁ: "m", ḥ: "h", ṅ: "n", ñ: "n", ṭ: "t", ḍ: "d", ṇ: "n" }

/** Lower case, with Sanskrit transliteration written the common English way (Parāśara → parashara). */
export function foldText(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[śṣṛṝḷṃṁḥṅñṭḍṇ]/g, (c) => SANSKRIT[c])
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019\u02bc]/g, "'")
}

/** True when text is mostly words. False for an empty or scrambled text layer, which then needs OCR. */
export function looksReadable(text: string): boolean {
  const tokens = text.split(/\s+/).filter((t) => t.length > 1)
  if (tokens.length < 8) return false
  const words = tokens.filter((t) => /^[("'\u2018\u201c[]*\p{L}[\p{L}\p{M}'\u2019-]{0,20}[.,;:!?\u0964)"'\u2019\u201d\]]*$/u.test(t) && (/[aeiouyāīūṛ]/i.test(t) || /[^\x00-\u024f]/.test(t)))
  return words.length / tokens.length > 0.55
}

const shape = (line: string) => foldText(line).replace(/\d+/g, "#").replace(/[^\p{L}#]+/gu, " ").trim()
/** Neighbouring letters, to compare lines that OCR may have misread. */
const letterPairs = (text: string) => {
  const letters = text.replace(/[^\p{L}]/gu, "")
  return new Set(Array.from({ length: Math.max(0, letters.length - 1) }, (_, i) => letters.slice(i, i + 2)))
}
const alike = (a: Set<string>, b: Set<string>) => (2 * [...a].filter((x) => b.has(x)).length) / (a.size + b.size || 1)
const NUMBER_ONLY = /^[^\p{L}\d]{0,3}(\d{1,4})[^\p{L}\d]{0,3}$/u
const NUMBER_AT_EDGE = /^(\d{1,4})\s+\D|\D\s+(\d{1,4})$/

type Page = { no: number; lines: string[]; label: string | null; heading: string | null }

/** Positions of the first and last two non-empty lines, where headers, footers and page numbers sit. */
function edges(lines: string[]): number[] {
  const filled = lines.flatMap((l, i) => (l.trim() ? [i] : []))
  return [...new Set([...filled.slice(0, 2), ...filled.slice(-2)])]
}

/** Split into lines, drop running headers, footers and page numbers, and label pages as printed. */
export function cleanPages(raw: RawPage[]): Page[] {
  const leaves = raw.flatMap((p) => p.text.split("\f").map((text, i) => ({ no: p.no, text, heading: i === 0 ? (p.heading ?? null) : null })))
  const pages = leaves.map((p) => ({
    no: p.no,
    heading: p.heading,
    label: null as string | null,
    lines: p.text.replace(/\r\n?/g, "\n").replace(/\u00ad\n?/g, "").replace(/[\u0000-\u0008\u000b-\u001f\ufffd]/g, " ").split("\n").map((l) => l.replace(/\s+/g, " ").trim()),
  }))

  const seen = new Map<string, number>()
  for (const p of pages) {
    for (const s of new Set(edges(p.lines).map((i) => shape(p.lines[i])))) if (s.replace(/[# ]/g, "").length > 2) seen.set(s, (seen.get(s) ?? 0) + 1)
  }
  const repeated = Math.max(3, Math.ceil(pages.length * 0.02))
  const running = [...seen].filter(([, count]) => count >= repeated).map(([s]) => letterPairs(s))
  // OCR misreads some headers ("BBIHAT JATAKA. [CH. 1I"), so a short line close to a common one counts too.
  const isRunning = (line: string) => (seen.get(shape(line)) ?? 0) >= repeated || (line.length < 60 && !/^\W*chap/i.test(line) && running.some((r) => alike(r, letterPairs(shape(line))) >= 0.45))

  // Every number at a page edge votes for "printed number = position - offset".
  const votes = pages.map((p, position) => {
    const found = new Set<number>()
    for (const i of edges(p.lines)) {
      const line = p.lines[i]
      const alone = NUMBER_ONLY.exec(line)
      const atEdge = isRunning(line) || line.length < 60 ? NUMBER_AT_EDGE.exec(line) : null
      const n = Number(alone?.[1] ?? atEdge?.[1] ?? atEdge?.[2] ?? NaN)
      if (n > 0) found.add(position - n)
    }
    return found
  })
  // A number counts when at least four pages nearby agree, so a misread digit does not.
  const agreed = votes.map((own, i) => {
    const tally = new Map<number, number>()
    for (const offsets of votes.slice(Math.max(0, i - 8), i + 9)) for (const o of offsets) tally.set(o, (tally.get(o) ?? 0) + 1)
    // The same digit is often misread on several pages, so it also needs two thirds of the votes of the commonest.
    const enough = Math.max(4, (Math.max(0, ...tally.values()) * 2) / 3)
    const backed = (o: number) => (tally.get(o) ?? 0) >= enough
    return { own: [...own].filter(backed).sort((a, b) => tally.get(b)! - tally.get(a)!)[0] ?? null, backed }
  })
  pages.forEach((p, i) => {
    let offset = agreed[i].own
    if (offset === null) {
      // No readable number here: take it from the pages around. Where they disagree, the scan has extra or missing pages.
      const near = [agreed.slice(Math.max(0, i - 8), i).reverse(), agreed.slice(i + 1, i + 9)].flatMap((side) => side.find((a) => a.own !== null && agreed[i].backed(a.own))?.own ?? [])
      if (near.length && near.every((o) => o === near[0])) offset = near[0]
    }
    if (offset !== null && i - offset > 0) p.label = String(i - offset)
  })

  for (const p of pages) {
    const drop = new Set(edges(p.lines).filter((i) => isRunning(p.lines[i]) || NUMBER_ONLY.test(p.lines[i])))
    p.lines = p.lines.filter((_, i) => !drop.has(i))
  }
  return pages
}

const CHAPTER = /^(?:[\u2022\u00b7*]\s*)?((?:chapter|ch\.|adhyaya|lecture|appendix|part|section)\s*(?:[ivxlcdm]{1,7}|\d{1,3}|[a-c]|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty(?:[- ]\w+)?))\b[\s.:\u2014\u2013-]*(.*)$/i
const SMALL_WORDS = /^(?:from|with|into|upon|over|their|that|when|through|under|between|about|your|this)$/
/** "Remedial Measures ... 416": a line of a table of contents. */
const LEADER = /(?:\.\s?){3,}\s*[\divxl]{1,5}$|\u2026\s*[\divxl]{1,5}$/i

/** "CHAPTER" as OCR may spell it, with a number that may be unreadable: "CHAPTEB VIII.", "CHAPTER IH." */
const MISREAD_CHAPTER = /^(?:\S{1,3}\s)?CHAP[TL][A-Za-z]{1,4}\s+([A-Za-z\d]{1,8})[^\p{L}\d]*$/u
const ROMAN = /^(?=[ivxlc])(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$/i

/** A heading such as "CHAPTER IV", "Ch. 4. The Planets". Not a sentence that mentions one. */
function chapterHeading(lines: string[], i: number): string | null {
  let line = lines[i]
  // "CH. 13.] TITLE OF THE BOOK 125" is a page header, not a heading.
  if (line.length > 90 || /[[\]]/.test(line) || (/^ch\..*\s\d{1,4}$/i.test(line) && lines.findIndex((l) => l) === i)) return null
  const misread = MISREAD_CHAPTER.exec(line)
  const unreadable = !!misread && !ROMAN.test(misread[1]) && !/^\d{1,3}$/.test(misread[1])
  if (misread) line = `CHAPTER ${unreadable ? "I" : misread[1]}`
  const match = CHAPTER.exec(line)
  if (!match) return null
  const rest = match[2].replace(/[\s.\u2026]*\d*$/, "").trim()
  const isTitle = (t: string) => t.length > 1 && t.length <= 80 && !/[,;]$/.test(t) && (t === t.toUpperCase() || t.split(" ").filter((w) => w.length > 3 && !SMALL_WORDS.test(w)).every((w) => /^[^a-z]/.test(w)))
  const number = match[1].replace(/^ch\.\s*/i, "Chapter ")
  if (rest) return isTitle(rest) ? `${number}: ${rest.replace(/\.$/, "")}` : null
  // "... see stanza 4,\nChapter II." is a reference that wrapped onto a new line.
  const previous = lines[i - 1]
  if (line !== line.toUpperCase() && previous && !/[.!?:]["'\u2019\u201d)]?$/.test(previous)) return null
  // The title usually stands on the next line.
  const next = lines.slice(i + 1, i + 4).find((l) => l)
  const title = next && /\p{L}{3}/u.test(next) && isTitle(next) ? next.replace(/\.$/, "") : null
  // A wrong chapter number in a citation is worse than none.
  if (unreadable) return title ?? UNNUMBERED
  return title ? `${number}: ${title}` : number
}

const CONTENTS = "Contents"
/** A new chapter starts here, but neither its number nor its title could be read. */
const UNNUMBERED = "Unnumbered"
const isContents = (page: (string | null)[]) => page.filter((h) => h === CONTENTS).length > 2

/**
 * For every line of every page: the chapter that starts there, `CONTENTS` for a line of a table
 * of contents, or null. A heading followed closely by another heading is a contents entry.
 */
function findHeadings(pages: Page[]): (string | null)[][] {
  const flat = pages.flatMap((page, p) => page.lines.flatMap((line, i) => (line ? [{ p, i, leader: LEADER.test(line), heading: chapterHeading(page.lines, i) }] : [])))
  const found = pages.map((page) => page.lines.map(() => null as string | null))
  flat.forEach((line, n) => {
    const listed = line.leader || (line.heading && flat.slice(n + 1, n + 4).some((l) => l.leader || l.heading))
    found[line.p][line.i] = listed ? CONTENTS : line.heading
  })
  // Anything above the last entry on a contents page is an entry too.
  return checkNumbers(
    found.map((page) => {
      const last = page.lastIndexOf(CONTENTS)
      return isContents(page) ? page.map((h, i) => (h && i < last ? CONTENTS : h)) : page
    }),
  )
}

const NUMBERED = /^(chapter) ([ivxlc]+|\d+)(?=:|$)/i
function toNumber(numeral: string): number {
  if (/^\d/.test(numeral)) return Number(numeral)
  const values = [...numeral.toLowerCase()].map((c) => ({ i: 1, v: 5, x: 10, l: 50, c: 100 })[c] ?? 0)
  return values.reduce((sum, v, i) => sum + (v < (values[i + 1] ?? 0) ? -v : v), 0)
}

/**
 * OCR can misread a chapter number or miss a heading. A number out of order is dropped ("XL" between
 * IX and XII), and passages before a gap are cited as a range, since a missed chapter may hold them.
 */
function checkNumbers(found: (string | null)[][]): (string | null)[][] {
  const result = found.map((page) => [...page])
  const marks = found.flatMap((page, p) => page.flatMap((heading, i) => (heading && heading !== CONTENTS ? [{ p, i, heading, match: NUMBERED.exec(heading) }] : [])))
  const numbered = marks.flatMap((m, at) => (m.match ? [{ ...m, at, numeral: m.match[2], n: toNumber(m.match[2]) }] : []))
  const trusted = numbered.filter(({ n }, k) => {
    const [before, after] = [k > 0 ? numbered[k - 1].n : 0, numbered[k + 1]?.n]
    return !(after !== undefined && n > after && after > before)
  })
  for (const m of numbered) if (!trusted.includes(m)) result[m.p][m.i] = m.heading.slice(m.match![0].length).replace(/^: /, "") || UNNUMBERED
  trusted.forEach((m, k) => {
    const next = trusted[k + 1]
    // Headings in between whose number could not be read may account for the gap. If not, one was missed.
    if (next && next.n - m.n > next.at - m.at) for (const { p, i } of marks.slice(m.at, next.at)) result[p][i] = `${m.match![0]}\u2013${before(next.n, m.numeral)}`
  })
  return result
}

/** The chapter before `n`, written like `example`. */
function before(n: number, example: string): string {
  if (/^\d/.test(example)) return String(n - 1)
  let [rest, roman] = [n - 1, ""]
  for (const [value, letters] of [[100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]] as const) while (rest >= value) [rest, roman] = [rest - value, roman + letters]
  return roman
}

type Sentence = { text: string; page: Page; chapter: string | null; startsParagraph: boolean }

function splitSentences(paragraph: string): string[] {
  const parts = paragraph.split(/(?<=[.!?]["'\u2019\u201d)]?)\s+(?=["'\u2018\u201c(]?[\p{Lu}\d])|(?<=[\u0964\u0965])\s+/u)
  // A sentence longer than a passage (verse, table, missing full stops) is cut at spaces.
  return parts.flatMap((s) => {
    const out: string[] = []
    while (s.length > TARGET) {
      const at = s.lastIndexOf(" ", TARGET)
      out.push(s.slice(0, at > 0 ? at : TARGET))
      s = s.slice(at > 0 ? at + 1 : TARGET)
    }
    return [...out, s]
  })
}

function toSentences(pages: Page[]): Sentence[] {
  const sentences: Sentence[] = []
  const hasOutline = pages.some((p) => p.heading)
  const found = findHeadings(pages)
  let chapter: string | null = null
  let begun = false // a chapter has started, so a page with dotted lines is a table, not the contents
  let open = false // the previous page ended in the middle of a sentence
  pages.forEach((page, p) => {
    // A chapter may start half way down its first page.
    const start = page.heading ? page.lines.findIndex((l, i) => l.length < 100 && (chapterHeading(page.lines, i) || alike(letterPairs(shape(l)), letterPairs(shape(page.heading!))) > 0.75)) : -1
    if (page.heading && start < 0) chapter = page.heading
    else if (chapter === CONTENTS) chapter = null
    if (isContents(found[p]) && !begun) chapter = CONTENTS

    let paragraph = ""
    const flush = () => {
      const text = paragraph.trim()
      paragraph = ""
      if (!text) return
      splitSentences(text).forEach((t, i) => sentences.push({ text: t, page, chapter, startsParagraph: i === 0 && !open }))
      open = false
    }
    page.lines.forEach((line, i) => {
      if (i === start) {
        flush()
        chapter = page.heading
        open = false
      }
      const heading = found[p][i]
      // The file's own outline is more reliable than headings found in the text.
      if (heading && heading !== CONTENTS && !hasOutline) {
        flush()
        chapter = heading === UNNUMBERED ? null : heading
        begun = true
        open = false
      }
      if (!line) return flush()
      if (/\p{Ll}-$/u.test(paragraph) && /^\p{Ll}/u.test(line)) paragraph = paragraph.slice(0, -1) + line
      else paragraph += (paragraph ? " " : "") + line
    })
    flush()
    const last = sentences[sentences.length - 1]
    open = !!last && last.page === page && !/[.!?:\u0964\u0965]["'\u2019\u201d)]?$/.test(last.text)
  })
  return sentences
}

/** Cut cleaned pages into passages. */
export function chunkPages(pages: Page[]): Chunk[] {
  const sentences = toSentences(pages)
  const chunks: Chunk[] = []
  let current: Sentence[] = []
  let fresh = 0 // sentences in `current` that no earlier passage contains
  const size = (list: Sentence[]) => list.reduce((n, s) => n + s.text.length + 1, 0)

  const close = () => {
    let content = ""
    const starts: PageStart[] = []
    current.forEach((s, i) => {
      content += i === 0 ? "" : s.startsParagraph ? "\n\n" : " "
      if (s.page !== current[i - 1]?.page) starts.push({ at: content.length, no: s.page.no, label: s.page.label })
      content += s.text
    })
    const letters = content.match(/\p{L}/gu)?.length ?? 0
    if (fresh > 0 && content.length >= 40 && letters / content.length > 0.35) {
      const [first, last] = [current[0], current[current.length - 1]]
      chunks.push({
        ordinal: chunks.length,
        chapter: first.chapter,
        pageStart: first.page.no,
        pageEnd: last.page.no,
        labelStart: first.page.label,
        labelEnd: last.page.label,
        pages: starts,
        content,
      })
    }
    fresh = 0
  }

  for (const sentence of sentences) {
    const previous = current[current.length - 1]
    if (previous) {
      const length = size(current)
      const newChapter = previous.chapter !== sentence.chapter
      if (newChapter || length + sentence.text.length > MAX || (length >= TARGET && sentence.startsParagraph)) {
        close()
        // Repeat the last sentences, so a point made across the cut is whole in one passage.
        let keep: Sentence[] = []
        if (!newChapter) for (let i = current.length - 1; i >= 0 && size(keep) + current[i].text.length <= OVERLAP; i--) keep = [current[i], ...keep]
        current = keep
      }
    }
    current.push(sentence)
    fresh++
  }
  close()
  return chunks
}

/** What the search index and the embedder see: the passage with its book and chapter. */
export function searchableText(chunk: Pick<Chunk, "chapter" | "content">, title: string): string {
  return `${title}${chunk.chapter ? `. ${chunk.chapter}` : ""}\n${chunk.content}`
}

const QUESTION_WORDS = new Set("what which who whom whose when where why how does did can could should would shall tell explain describe define meaning mean means please give about according book books author chapter page say says said find know want happen happens come comes kind kinds sort sorts type types kya hai".split(" "))

const ORDINALS: Record<string, string> = { first: "1st", second: "2nd", third: "3rd", fourth: "4th", fifth: "5th", sixth: "6th", seventh: "7th", eighth: "8th", ninth: "9th", tenth: "10th", eleventh: "11th", twelfth: "12th" }

/**
 * Text as the keyword index sees it. Books write Sanskrit words with or without the final "a"
 * (Yog, Yoga; Lagn, Lagna), so it is dropped on both sides. British "colour" becomes "color",
 * and "seventh house" becomes "7th house" ("llth" is how OCR often reads "11th").
 */
export const searchForm = (text: string) =>
  foldText(text)
    .replace(/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)\b/g, (w) => ORDINALS[w])
    .replace(/\b[l1]{2}th\b/g, "11th")
    .replace(/(\p{L}{3,})a(?![\p{L}\p{M}])/gu, "$1")
    .replace(/(\p{L}{3,})our(s|ed|able|ite)?(?![\p{L}\p{M}])/gu, "$1or$2")

/** The words of a question worth searching for; any of them may match. */
export function toKeywords(...texts: string[]): string {
  const words = searchForm(texts.join(" ")).match(/[\p{L}\p{M}\p{N}]{2,}/gu) ?? []
  return [...new Set(words)].filter((w) => !QUESTION_WORDS.has(w)).slice(0, 32).join(" ")
}
