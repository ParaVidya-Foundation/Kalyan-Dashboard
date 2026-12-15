import { NAV_SECTIONS, fullLabel, type NavModule, type NavSection } from "./modules"

/**
 * In-browser search over the navigation list. The index is built once, on the first search; a
 * search over it takes well under a millisecond, so results can follow every keystroke with
 * no debounce and no request.
 */
export type SearchHit = { item: NavModule; section: NavSection; score: number }
export type SearchGroup = { section: NavSection; hits: SearchHit[] }

type Token = { text: string; folded: string; weight: number }
type Entry = { item: NavModule; section: NavSection; tokens: Token[]; phrases: { text: string; weight: number }[] }

/** Words that don't narrow anything down; dropped unless they are all there is. */
const STOP = new Set(["a", "an", "and", "the", "my", "me", "of", "for", "in", "is", "to", "on", "show", "open", "what", "when", "how", "where"])
/** Words that fit almost any module: they help when they match and don't exclude when they don't. */
const GENERIC = new Set(["chart", "charts", "kundli", "kundali", "report", "page", "analysis", "calculator", "system", "time", "reading"])

export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u0dff]+/g, " ") // letters, digits and the scripts of the Indian languages
    .replace(/\bd (?=\d)/g, "d") // "D-9" and "d 9" both mean D9
    .trim()
}

/** Collapses the usual spelling variants of Sanskrit names: navamsha/navamsa, varsh/vars, yog/yoga. */
export function fold(word: string): string {
  return word
    .replace(/aa/g, "a")
    .replace(/ee|ii/g, "i")
    .replace(/oo|uu/g, "u")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/([bcdgkpst])h/g, "$1")
    .replace(/(.)\1/g, "$1")
}

/** Edit distance with adjacent swaps, giving up once it must exceed `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let before: number[] = []
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1)
    }
    if (Math.min(...row) > max) return max + 1
    before = prev
    prev = row
  }
  return prev[b.length]
}

/** Names in the reader's language are searched alongside the English and transliterated ones. */
export type Localize = (text: string) => string
const english: Localize = (text) => text
const indexes = new Map<Localize, Entry[]>()

function getIndex(localize: Localize): Entry[] {
  const known = indexes.get(localize)
  if (known) return known
  const index = NAV_SECTIONS.flatMap((section) =>
    section.items.map((item) => {
      const tokens = new Map<string, Token>()
      const add = (text: string, weight: number) => {
        for (const word of normalize(text).split(" ")) {
          if (!word || STOP.has(word)) continue
          const known = tokens.get(word)
          if (!known || known.weight < weight) tokens.set(word, { text: word, folded: fold(word), weight })
        }
      }
      add(fullLabel(item), 1)
      item.aliases.forEach((a) => add(a, 0.85))
      if (!item.soon) add(item.desc, 0.6)
      add(section.title, 0.5)
      if (localize !== english) {
        add(localize(item.label), 1)
        add(localize(item.desc), 0.6)
        add(localize(section.title), 0.5)
      }
      const phrases = [
        { text: normalize(localize(item.label)), weight: 1 },
        { text: normalize(item.label), weight: 1 },
        { text: normalize(fullLabel(item)), weight: 1 },
        ...item.aliases.map((a) => ({ text: normalize(a), weight: 0.8 })),
      ]
      return { item, section, tokens: [...tokens.values()], phrases }
    }),
  )
  indexes.set(localize, index)
  return index
}

function typosAllowed(length: number): number {
  return length < 4 ? 0 : length < 7 ? 1 : 2
}

function scoreToken(word: string, folded: string, t: Token): number {
  if (t.text === word) return 100
  if (t.text.startsWith(word)) return 80
  if (t.folded === folded) return 74
  if (folded.length >= 2 && t.folded.startsWith(folded)) return 62
  if (word.length >= 3 && t.text.includes(word)) return 45
  const max = typosAllowed(word.length)
  if (!max || /\d/.test(t.text)) return 0
  // Short words: only forgive a slip after the first letter, or unrelated words creep in.
  if (word.length < 6 && word[0] !== t.text[0]) return 0
  let best = editDistance(folded, t.folded, max)
  // A typo in a word that is still being typed: compare with the start of the target.
  if (best > max && t.folded.length > folded.length) best = editDistance(folded, t.folded.slice(0, folded.length), max)
  return best > max ? 0 : 48 - best * 9
}

/** Best matches first. `visits` nudges modules the visitor opens often up among near-equals. */
export function searchModules(query: string, visits: Record<string, number> = {}, limit = 12, localize: Localize = english): SearchHit[] {
  const phrase = normalize(query)
  if (!phrase) return []
  const all = phrase.split(" ")
  const meaningful = all.filter((w) => !STOP.has(w))
  const words = (meaningful.length ? meaningful : all).map((text) => ({ text, folded: fold(text) }))
  const foldedPhrase = words.map((w) => w.folded).join("")

  const hits: SearchHit[] = []
  for (const entry of getIndex(localize)) {
    let total = 0
    let matched = 0
    let excluded = false
    for (const w of words) {
      let best = 0
      for (const t of entry.tokens) best = Math.max(best, scoreToken(w.text, w.folded, t) * t.weight)
      if (best > 0) {
        total += best
        matched++
      } else if (!GENERIC.has(w.text)) {
        excluded = true
        break
      }
    }

    // Whole-phrase matches, with spaces ignored so "sadesati" finds "Sade Sati".
    let bonus = 0
    for (const p of entry.phrases) {
      const joined = fold(p.text).replace(/ /g, "")
      const b = p.text === phrase ? 45 : p.text.startsWith(phrase) ? 25 : 0
      const spaceless = foldedPhrase.length < 4 ? 0 : joined === foldedPhrase ? 80 : joined.startsWith(foldedPhrase) ? 55 : 0
      if (excluded || !matched) {
        if (spaceless * p.weight > bonus) bonus = spaceless * p.weight
      } else bonus = Math.max(bonus, b * p.weight)
    }
    if ((excluded || !matched) && !bonus) continue

    const base = excluded || !matched ? 0 : total / matched - (words.length - matched) * 5
    const habit = Math.min(6, Math.log2(1 + (visits[entry.item.href] ?? 0)) * 2)
    hits.push({ item: entry.item, section: entry.section, score: base + bonus + habit - (entry.item.soon ? 10 : 0) })
  }

  hits.sort((a, b) => b.score - a.score)
  // Once something matches well, weak look-alikes are noise.
  const floor = (hits[0]?.score ?? 0) * 0.45
  return hits.filter((h) => h.score >= floor).slice(0, limit)
}

/** Groups hits by category; the category holding the best hit comes first. */
export function groupHits(hits: SearchHit[]): SearchGroup[] {
  const groups = new Map<string, SearchGroup>()
  for (const hit of hits) {
    const group = groups.get(hit.section.id)
    if (group) group.hits.push(hit)
    else groups.set(hit.section.id, { section: hit.section, hits: [hit] })
  }
  return [...groups.values()]
}

/** The rest of the word or phrase being typed, taken from the best hit ("nava" → "msa"). */
export function completion(query: string, top: NavModule | undefined, localize: Localize = english): string {
  const typed = query.toLowerCase()
  if (!top || typed.trim().length < 2) return ""
  const source = [localize(top.label), top.label, fullLabel(top), ...top.aliases].find((s) => s.length > typed.length && s.toLowerCase().startsWith(typed))
  return source ? source.slice(query.length) : ""
}
