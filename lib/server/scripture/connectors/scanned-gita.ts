import type { SourcePassage, SourceResult } from "./types"

/**
 * "The Bhagavad Gita, with the commentary of Sri Sankaracharya", translated by A. Mahadeva Sastri
 * (Mysore, 1901), from the Internet Archive's reading of the scan (DjVu XML).
 *
 * Every verse starts with its number at the beginning of a line, and the comment on it follows. The
 * scan has misread and missing numbers, so each piece is compared with another translation of the same
 * verse: a piece that fits a different verse better is left out and reported, never guessed.
 */

type Word = { text: string; x: number; y: number; height: number }
type Line = { text: string; height: number; page: number }

const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, e: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" })[e]!)
const median = (n: number[]) => [...n].sort((a, b) => a - b)[n.length >> 1] ?? 0

/** Printed lines of every page, from the positions of the words. Running heads and footnotes are dropped. */
export function readLines(xml: string): Line[] {
  const out: Line[] = []
  xml.split("<OBJECT ").slice(1).forEach((page, number) => {
    const words: Word[] = [...page.matchAll(/<WORD coords="(\d+),(\d+),(\d+),(\d+)[^"]*"[^>]*>([^<]*)<\/WORD>/g)].map((m) => {
      const [x, bottom, , top] = [m[1], m[2], m[3], m[4]].map(Number)
      return { text: decode(m[5]), x, y: Math.max(bottom, top), height: Math.abs(bottom - top) }
    })
    if (words.length < 20) return
    const size = median(words.map((w) => w.height))
    const rows: Word[][] = []
    for (const word of words.sort((a, b) => a.y - b.y)) {
      const row = rows.at(-1)
      if (row && Math.abs(median(row.map((w) => w.y)) - word.y) < size * 0.6) row.push(word)
      else rows.push([word])
    }
    const lines = rows.map((row) => ({ text: row.sort((a, b) => a.x - b.x).map((w) => w.text).join(" "), height: median(row.map((w) => w.height)), page: number }))
    // The head of a page: its number, the title or the discourse, and the verses on it.
    while (lines.length && !/DISCOURSE/.test(lines[0].text) && (/gita|yoga|bhagav|\[?\s*dis[.,]|^\W*\d+\s*[-—\]]/i.test(lines[0].text) || !/[a-z]{3}/.test(lines[0].text)) && lines[0].text.length < 60) lines.shift()
    const note = lines.findIndex((l, i) => i > 2 && /^\s*[*†‡]\s*\S/.test(l.text))
    out.push(...(note > 0 ? lines.slice(0, note) : lines))
  })
  return out
}

const words = (text: string) => new Set(text.toLowerCase().match(/[a-z]{4,}/g) ?? [])
function likeness(piece: Set<string>, verse: Set<string>) {
  let shared = 0
  for (const w of verse) if (piece.has(w)) shared++
  return shared / Math.max(4, verse.size)
}

const NUMBER = /^\W{0,3}([\dIilLTgqoOSsbBzZ]{1,3})(?:\s?[-—,&]\s?([\dIilLTgqoOSsbBzZ]{1,3}))?\s*[.,:;]?\s+(?=\W{0,2}[A-Z])/
/** A number that could not be read at all: a scrap of one to four signs before the first word. */
const SCRAP = /^\W{0,3}\S{1,5}\s+(?=\W{0,2}[A-Z])/
const MISREAD: Record<string, string> = { I: "1", i: "1", l: "1", L: "1", T: "1", g: "9", q: "9", o: "0", O: "0", S: "5", s: "5", b: "6", B: "8", z: "2", Z: "2" }
/** "ig" is how the scan often reads 19. Only a proposal: the words of the verse must confirm it. */
const toNumber = (sign: string | undefined) => (sign ? Number(sign.replace(/\D/g, (c) => MISREAD[c] ?? "x")) : NaN)

export function readScannedGita(xml: string, pageNumbers: Record<number, string>, translation: Map<string, string>, chapters: { verses: number; /** First verse of the main numbering that this edition calls 1. */ first?: number }[]): SourceResult {
  const lines = readLines(xml)
  const starts = lines.flatMap((l, i) => (/\bDISCOURSE\b/.test(l.text) && /[A-Z]{4}/.test(l.text) && !/[a-z]{4}/.test(l.text) ? [i] : []))
  const warnings: string[] = []
  // Table of contents and running text also say "discourse": the true starts are pages apart.
  const heads = starts.filter((at, i) => i === 0 || lines[at].page - lines[starts[i - 1]].page > 2)
  if (heads.length !== chapters.length) throw new Error(`Found ${heads.length} chapter headings, expected ${chapters.length}`)

  const passages: SourcePassage[] = []
  chapters.forEach(({ verses: total, first = 1 }, c) => {
    const chapter = c + 1
    const shift = first - 1
    const count = total - shift
    const from = heads[c] + 1
    const own = lines.slice(from, heads[c + 1] ?? lines.length)
    // Indexes follow the last chapter.
    const end = c === chapters.length - 1 ? own.findIndex((l) => /^\W*INDEX\b/.test(l.text)) : -1
    if (end > 0) own.length = end
    const verse = (n: number) => words(translation.get(`${chapter}.${n + shift}`) ?? "")
    const textAt = (i: number, size = 6) => words(own.slice(i, i + size).map((l) => l.text).join(" "))
    /** Verses have three to nine printed lines: take the length that fits best. */
    const fitAt = (i: number, n: number) => Math.max(...[4, 6, 9].map((size) => likeness(textAt(i, size), verse(n))))
    const at = own.flatMap((l, i) => {
      const m = NUMBER.exec(l.text)
      const from = toNumber(m?.[1])
      const to = toNumber(m?.[2])
      if (from >= 1 && from <= count) return [{ i, from, to: to > from && to - from < 12 && to <= count ? to : from }]
      if (!m && !SCRAP.test(l.text)) return []
      // The number is unreadable: which verse is this? Only a clear answer counts.
      const text = textAt(i)
      const [top, second] = Array.from({ length: count }, (_, n) => ({ n: n + 1, fit: likeness(text, verse(n + 1)) })).sort((a, b) => b.fit - a.fit)
      return top.fit >= 0.45 && top.fit - (second?.fit ?? 0) >= 0.15 ? [{ i, from: top.n, to: top.n }] : []
    })
    // The longest rising run of numbers whose text fits the verse.
    const scored = at.map((s) => {
      const fit = Math.max(...Array.from({ length: s.to - s.from + 1 }, (_, k) => fitAt(s.i, s.from + k)))
      // A number that was printed clearly is worth more than one worked out from the words.
      return { ...s, fit: fit < 0.2 ? 0 : fit + (/^\W{0,2}\d{1,2}\s?[.,]/.test(own[s.i].text) ? 0.5 : 0) }
    })
    const good = scored.filter((s) => s.fit >= 0.2)
    const best = good.map((s) => ({ s, length: s.fit, before: -1 }))
    best.forEach((b, i) => {
      for (let j = 0; j < i; j++) if (best[j].s.to < b.s.from && best[j].length + b.s.fit > b.length) Object.assign(b, { length: best[j].length + b.s.fit, before: j })
    })
    const chain: typeof good = []
    for (let i = best.reduce((top, b, k) => (b.length > (best[top]?.length ?? -1) ? k : top), 0); i >= 0 && best[i]; i = best[i].before) chain.unshift(best[i].s)

    // "42" printed where 41 was meant, or read so: if the text is that of the missing verse before it, it holds both.
    chain.forEach((s, k) => {
      const before = (chain[k - 1]?.to ?? 0) + 1
      if (before < s.from && s.from - before < 3 && fitAt(s.i, before) > fitAt(s.i, s.from) + 0.1) {
        warnings.push(`Chapter ${chapter}: the text numbered ${s.from} is that of verse ${before}; it is cited as ${before}-${s.to}.`)
        s.from = before
      }
    })

    const covered = new Set<number>()
    chain.forEach((s, k) => {
      const next = chain[k + 1]
      const body = own.slice(s.i, next?.i ?? own.length)
const { text, pages } = joinPages(body.map((l, i) => ({ ...l, text: i ? l.text : l.text.replace(NUMBER.test(l.text) ? NUMBER : SCRAP, "") })))
      const verses = Array.from({ length: s.to - s.from + 1 }, (_, n) => s.from + n)
      // A number was missed inside this piece: later comments would be credited to the wrong verse.
      const gap = next && next.from > s.to + 1
      for (const v of verses) covered.add(v)
      const missed = gap ? Array.from({ length: next.from - s.to - 1 }, (_, n) => s.to + 1 + n) : []
      // The piece then holds all of them, and is cited as such.
      const all = [...verses, ...missed]
      missed.forEach((v) => covered.add(v))
      passages.push({
        chapter,
        address: `${chapter}.${all[0]}${all.length > 1 ? `-${all.at(-1)}` : ""}`,
        verses: all.map((v) => `${chapter}.${v + shift}`),
        pages: pages.flatMap(({ at, page }) => (pageNumbers[page] ? [{ at, page: pageNumbers[page] }] : [])),
        content: text,
      })
      if (missed.length) warnings.push(`Chapter ${chapter}: the number of verse ${missed.join(", ")} could not be read; its text is cited together with verse ${s.to}.`)
    })
    const lost = Array.from({ length: count }, (_, n) => n + 1).filter((n) => !covered.has(n))
    if (lost.length) warnings.push(`Chapter ${chapter}: nothing found for verse ${lost.join(", ")}.`)
  })
  return { passages, warnings }
}

/** Join printed lines, closing words that were divided at the end of a line, and note where each page begins. */
function joinPages(lines: Line[]): { text: string; pages: { at: number; page: number }[] } {
  let text = ""
  const pages: { at: number; page: number }[] = []
  for (const line of lines) {
    const next = line.text.replace(/\s+/g, " ").replace(/\s+([,;:.!?)])/g, "$1").trim()
    if (!next) continue
    if (/\p{Ll}-$/u.test(text) && /^\p{Ll}/u.test(next)) text = text.slice(0, -1)
    else if (text) text += " "
    if (pages.at(-1)?.page !== line.page) pages.push({ at: text.length, page: line.page })
    text += next
  }
  return { text, pages }
}
