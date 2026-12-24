import { fold, letterOf as defaultLetter, LIBRARY, stripLinks, type Entry, type Library, type CategoryId, type Level, type EntryStatus } from "./index"

export type SearchFilters = {
  category?: CategoryId | null
  level?: Level | null
  status?: EntryStatus | null
  letter?: string | null
}

export type Hit = { entry: Entry; score: number; /** Which name matched, when it was an alias. */ via?: string }

type Indexed = { entry: Entry; names: string[]; tags: string; short: string; body: string }

const cache = new WeakMap<Library, Indexed[]>()

function indexOf(lib: Library): Indexed[] {
  let idx = cache.get(lib)
  if (!idx) {
    idx = lib.entries.map((entry) => ({
      entry,
      names: [entry.term, ...entry.aliases, entry.iast ?? "", entry.english ?? ""].filter(Boolean).map(fold),
      tags: fold(entry.tags.join(" ")),
      short: fold(entry.short),
      body: fold(stripLinks([entry.meaning, entry.application ?? "", entry.etymology ?? "", entry.derivation ?? "", ...entry.rules, ...entry.schools.map((s) => `${s.school} ${s.view}`)].join(" "))),
    }))
    cache.set(lib, idx)
  }
  return idx
}

/** Edit distance up to `max`, early exit beyond it. For typo tolerance on names only. */
function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      best = Math.min(best, cur[j])
    }
    if (best > max) return false
    prev = cur
  }
  return prev[b.length] <= max
}

function scoreOne(ix: Indexed, q: string, words: string[]): { score: number; via?: string } {
  let score = 0
  let via: string | undefined
  ix.names.forEach((n, i) => {
    let s = 0
    if (n === q) s = 100
    else if (n.startsWith(q)) s = 70
    else if (n.split(" ").some((w) => w.startsWith(q))) s = 55
    else if (n.includes(q)) s = 40
    else if (q.length >= 4 && n.split(" ").some((w) => within(w, q, q.length >= 7 ? 2 : 1))) s = 30
    if (i > 0 && s) s -= 5 // the heading beats an alias
    if (s > score) {
      score = s
      via = i > 0 ? (i <= ix.entry.aliases.length ? ix.entry.aliases[i - 1] : undefined) : undefined
    }
  })
  // Every word must appear somewhere for a text match.
  const hay = `${ix.names.join(" ")} ${ix.tags} ${ix.short} ${ix.body}`
  if (!score && words.every((w) => hay.includes(w))) {
    score = words.every((w) => ix.tags.includes(w) || ix.short.includes(w)) ? 20 : 10
  }
  return { score, via }
}

const passes = (e: Entry, f: SearchFilters, letterOf: (e: Entry) => string) =>
  (!f.category || e.category === f.category) && (!f.level || e.level === f.level) && (!f.status || e.status === f.status) && (!f.letter || letterOf(e) === f.letter)

/**
 * Search the library. Matches headings, aliases, IAST and English names (diacritics and common
 * spelling variants ignored, one or two typos tolerated), then tags and text. Empty query: all
 * entries passing the filters, alphabetically.
 */
export function searchLibrary(query: string, filters: SearchFilters = {}, lib: Library = LIBRARY, letterOf = defaultLetter): Hit[] {
  const q = fold(query)
  const idx = indexOf(lib).filter((ix) => passes(ix.entry, filters, letterOf))
  if (!q) return idx.map((ix) => ({ entry: ix.entry, score: 0 }))
  const words = q.split(" ").filter(Boolean)
  return idx
    .map((ix) => ({ entry: ix.entry, ...scoreOne(ix, q, words) }))
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.term.length - b.entry.term.length || a.entry.term.localeCompare(b.entry.term))
}

