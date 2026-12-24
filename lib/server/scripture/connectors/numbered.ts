import type { SourcePassage, SourceResult } from "./types"

/**
 * Books that are plain text with numbered verses: proofread books of Project Gutenberg, and Max Müller's
 * Upanishads on English Wikisource. The numbers are followed one by one, and the result must have
 * exactly the chapters and verses the catalogue names, so a misread book is refused.
 */

/** How many verses each section has: 18, [51, 55], or [[29, 25, 17], [15, 15, 19]]. */
export type Shape = (number | number[])[]

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }
const decode = (s: string) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d, x, name) => (d ? String.fromCodePoint(Number(d)) : x ? String.fromCodePoint(parseInt(x, 16)) : (ENTITIES[name] ?? all)))

/** The book itself, without Project Gutenberg's licence text, whose date changes. */
export function gutenbergBook(file: string): string {
  const start = /\*\*\* ?START OF TH[^\n]*\n/.exec(file)
  const end = file.search(/\*\*\* ?END OF TH/)
  if (!start || end < 0) throw new Error("This is not a Project Gutenberg text file")
  return file.slice(start.index + start[0].length, end).replace(/\r/g, "").trim()
}

/** The text of a Wikisource page: footnotes left out, "⟦27⟧" where printed page 27 begins. */
export function wikisourcePage(json: string): string {
  const html = (JSON.parse(json) as { parse: { text: string } }).parse.text
  const from = html.indexOf("prp-pages-output")
  if (from < 0) throw new Error("This Wikisource page has no scanned text")
  const notes = html.search(/<(?:div|ol)[^>]*class="[^"]*(?:reflist|references)/)
  return decode(
    html
      .slice(html.indexOf(">", from) + 1, notes > from ? notes : undefined)
      .replace(/<style.*?<\/style>/gs, "")
      .replace(/<sup[^>]*class="reference".*?<\/sup>/gs, "")
      .replace(/<span class="pagenum[^>]*data-page-number="([^"]*)"[^>]*>/g, "⟦$1⟧")
      .replace(/<br\s*\/?>|<\/p>|<\/div>/g, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/\u200b/g, "")
    .replace(/[ \u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim()
}

/** The part of a book from one heading (its last appearance) to the next. */
export function partOf(text: string, from: string, to?: string): string {
  const line = (name: string) => [...text.matchAll(new RegExp(`^\\s*${name}\\s*$`, "gm"))].at(-1)?.index ?? -1
  const [start, end] = [line(from), to ? line(to) : text.length]
  if (start < 0 || end <= start) throw new Error(`"${from}" is not in the book`)
  return text.slice(start, end)
}

/** Corrects a misprint that hides a number. It must be there exactly once. */
export function correct(text: string, wrong: string, right: string): string {
  if (text.split(wrong).length !== 2) throw new Error(`"${wrong}" is not there exactly once`)
  return text.replace(wrong, right)
}

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 }
export const fromRoman = (s: string) => [...s].reduce((n, c, i) => n + (ROMAN[c] < (ROMAN[s[i + 1]] ?? 0) ? -ROMAN[c] : ROMAN[c]), 0)

/** Names of the sections in order: "" for a book without chapters, then "1", "2" or "1.1", "1.2". */
const sectionsOf = (shape: Shape) => (shape.length === 1 && typeof shape[0] === "number" ? [{ name: "", count: shape[0] }] : shape.flatMap((c, i) => (typeof c === "number" ? [{ name: `${i + 1}`, count: c }] : c.map((count, k) => ({ name: `${i + 1}.${k + 1}`, count })))))

type Mark = { from: number; to: number; rest: string } | null
/** "12. Text" and "13-15. Text". */
export const ARABIC = (line: string): Mark => {
  const m = /^(\d{1,3})(?:\s?(?:-|–|,|and|&)\s?(\d{1,3}))?\.\s+(?=\S)/.exec(line)
  return m ? { from: Number(m[1]), to: Number(m[2] ?? m[1]), rest: line.slice(m[0].length) } : null
}
/** "XIV" alone on its line. */
export const ROMAN_LINE = (line: string): Mark => {
  const m = /^\s*([IVXLC]+)\.?\s*$/.exec(line)
  return m ? { from: fromRoman(m[1]), to: fromRoman(m[1]), rest: "" } : null
}

export type Options = { shape: Shape; mark?: (line: string) => Mark; /** Lines between verses that are headings, not text. */ heading?: RegExp; /** Only the verse itself: its first paragraph. */ firstParagraph?: boolean; /** A mark counts only after this many empty lines. */ gap?: number; /** Numbers the printed book itself leaves out: "2.2.32". */ skip?: string[] }

export function readNumbered(text: string, { shape, mark = ARABIC, heading, firstParagraph = false, gap = 0, skip = [] }: Options): SourceResult {
  const sections = sectionsOf(shape)
  const warnings: string[] = []
  type Open = { section: number; from: number; to: number; lines: string[] }
  const found: Open[] = []
  let section = -1
  let last = 0
  let empty = gap
  let page = ""
  let open: Open | null = null
  let afterHeading = false
  for (const line of text.split("\n")) {
    const pages = [...line.matchAll(/⟦([^⟧]*)⟧/g)]
    const bare = line.replace(/⟦[^⟧]*⟧/g, "").trim()
    if (heading?.test(bare)) {
      open = null
      empty = gap
      afterHeading = true
      continue
    }
    const m = empty >= gap ? mark(bare) : null
    // A new section begins with 1 again; any other number out of order is part of the text.
    const fresh = m?.from === 1 && last !== 0 && last >= sections[section].count
    // Otherwise two short sections would quietly become one.
    if (m?.from === 1 && afterHeading && !fresh && section >= 0) throw new Error(`Section ${sections[section].name} ends at ${last}, expected ${sections[section].count}`)
    if (bare) afterHeading = false
    if (m && !fresh && section >= 0 && skip.includes(`${sections[section].name}.${last + 1}`)) last++
    if (m && (section < 0 ? m.from === 1 : fresh || m.from === last + 1) && m.to >= m.from) {
      if (section < 0 || fresh) section++
      if (section >= sections.length) throw new Error(`More sections than the ${sections.length} expected`)
      last = m.to
      const lead = /^\s*(?:⟦[^⟧]*⟧\s*)*/.exec(line)![0]
      const first = line.slice(lead.length).slice(bare.length - m.rest.length)
      open = { section, from: m.from, to: m.to, lines: [`${lead.trim() || (page && `⟦${page}⟧`)}${first}`] }
      found.push(open)
    } else open?.lines.push(line)
    if (pages.length) page = pages.at(-1)![1]
    empty = bare ? 0 : empty + 1
  }
  for (const [i, { name, count }] of sections.entries()) {
    const reached = Math.max(0, ...found.filter((f) => f.section === i).map((f) => f.to))
    if (reached !== count) throw new Error(`Section ${name || "1"} ends at ${reached}, expected ${count}`)
  }
  const passages = found.map((f): SourcePassage => {
    const { name } = sections[f.section]
    const at = (n: number) => (name ? `${name}.${n}` : `${n}`)
    const body = f.lines.join("\n").trim()
    const { content, pages } = tidy(firstParagraph ? body.split(/\n\s*\n/)[0] : body)
    if (!content) throw new Error(`${at(f.from)} is empty`)
    return { chapter: Number(name.split(".")[0] || 1), address: f.to > f.from ? `${at(f.from)}-${f.to}` : at(f.from), verses: Array.from({ length: f.to - f.from + 1 }, (_, i) => at(f.from + i)), ...(pages.length ? { pages } : {}), content }
  })
  return { passages, warnings }
}

/** Joined lines; footnote numbers and the marks for italics removed. Paragraphs stay apart. */
function tidy(raw: string): { content: string; pages: { at: number; page: string }[] } {
  const text = raw
    .replace(/\[FOOTNOTE[^\]]*\]/g, "")
    .replace(/\[\d{1,3}\]/g, "")
    .replace(/@n/g, "n")
    .replace(/\/([A-Za-z]{1,2})\//g, "$1")
    .replace(/(?<![\p{L}\d])_([^_\n]+(?:\n[^_\n]+)?)_/gu, "$1")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
  const pages: { at: number; page: string }[] = []
  let content = ""
  let from = 0
  for (const m of text.matchAll(/ ?⟦([^⟧]*)⟧ ?/g)) {
    content += text.slice(from, m.index)
    if (content && !/\s$/.test(content) && /^ | $/.test(m[0])) content += " "
    if (m[1]) pages.push({ at: content.length, page: m[1] })
    from = m.index + m[0].length
  }
  return { content: (content + text.slice(from)).trim(), pages }
}

const wordsOf = (text: string) => new Set(text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/[a-z]{3,}/g) ?? [])

/**
 * The same sutras counted differently by two schools: each piece of `other` gets the place of the sutra
 * in `main` that has the same words, in rising order. One without a counterpart joins the sutra before it.
 */
export function alignSutras(other: SourcePassage[], sutras: Map<string, string>, main: Map<string, string>): SourceResult {
  const warnings: string[] = []
  const section = (address: string) => address.slice(0, address.lastIndexOf("."))
  const passages: SourcePassage[] = []
  for (const [name, mine] of Map.groupBy(other, (p) => section(p.address))) {
    const theirs = [...main].filter(([address]) => section(address) === name).map(([address, text]) => ({ address, words: wordsOf(text) }))
    const like = mine.map((p) => {
      const a = wordsOf(sutras.get(p.address) ?? "")
      return theirs.map(({ words: b }) => {
        const shared = [...a].filter((w) => b.has(w)).length
        return shared / Math.max(1, a.size + b.size - shared)
      })
    })
    // The best rising pairing; places that agree in number win a tie.
    const best = Array.from({ length: mine.length + 1 }, () => new Array<number>(theirs.length + 1).fill(0))
    const worth = (i: number, j: number) => (like[i][j] >= 0.25 ? like[i][j] + (mine[i].address === theirs[j].address ? 0.01 : 0) : -1)
    for (let i = mine.length - 1; i >= 0; i--) for (let j = theirs.length - 1; j >= 0; j--) best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], worth(i, j) + best[i + 1][j + 1])
    const pair = new Array<number>(mine.length).fill(-1)
    for (let i = 0, j = 0; i < mine.length && j < theirs.length; ) {
      if (worth(i, j) > 0 && best[i][j] === worth(i, j) + best[i + 1][j + 1]) pair[i++] = j++
      else if (best[i][j] === best[i + 1][j]) i++
      else j++
    }
    // Between two sure pairs, equally many sutras on both sides belong together one by one.
    for (let i = 0; i < mine.length; i++) {
      if (pair[i] >= 0) continue
      let next = i
      while (next < mine.length && pair[next] < 0) next++
      const from = i ? pair[i - 1] + 1 : 0
      if ((next < mine.length ? pair[next] : theirs.length) - from === next - i) for (let k = i; k < next; k++) pair[k] = from + k - i
      i = next
    }
    let before = 0
    mine.forEach((p, i) => {
      if (pair[i] >= 0) before = pair[i]
      else warnings.push(`${p.address} has no sutra of its own in the other numbering; it is shown with ${theirs[before].address}.`)
      passages.push({ ...p, verses: [theirs[before].address] })
    })
  }
  return { passages, warnings }
}

/** Griffith's Ramayana: books of cantos, in verse. Each canto is one passage and keeps its lines. */
export function readCantos(text: string, books: number[]): SourceResult {
  const warnings: string[] = []
  const cantos: (Omit<SourcePassage, "content"> & { lines: string[] })[] = []
  // The table of contents names every book and canto too, but indented.
  const lines = text.split("\n")
  const starts = lines.flatMap((l, i) => (/^BOOK [IVX]+\./.test(l) ? [i] : [])).slice(-books.length)
  if (starts.length !== books.length) throw new Error(`Found ${starts.length} books, expected ${books.length}`)
  const end = lines.findIndex((l, i) => i > starts.at(-1)! && /^APPENDIX\./.test(l))
  starts.forEach((start, b) => {
    let last = 0
    let open: string[] | null = null
    for (const line of lines.slice(start + 1, starts[b + 1] ?? (end > 0 ? end : undefined))) {
      const m = /^Canto ([IVXLC]+)\.\s*(.*)$/.exec(line)
      if (!m) {
        open?.push(line)
        continue
      }
      const n = fromRoman(m[1])
      if (n <= last) throw new Error(`Book ${b + 1}: canto ${n} follows canto ${last}`)
      if (n > last + 1) warnings.push(`Book ${b + 1}: the translator left out canto ${last + 1}${n > last + 2 ? `-${n - 1}` : ""}.`)
      last = n
      open = [m[2]]
      cantos.push({ chapter: b + 1, address: `${b + 1}.${n}`, verses: [`${b + 1}.${n}`], lines: open })
    }
    if (last !== books[b]) throw new Error(`Book ${b + 1} ends at canto ${last}, expected ${books[b]}`)
  })
  const passages = cantos.map(({ lines, ...canto }): SourcePassage => ({
    ...canto,
    verse: true,
    content: lines.map((l) => l.replace(/^\s*>|\(\d{1,4}\)/g, "").replace(/_/g, "").trim()).filter((l) => l && !/^[*\s]+$/.test(l)).join("\n"),
  }))
  return { passages, warnings }
}
