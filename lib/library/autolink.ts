/**
 * Finds library terms in plain text, so prose gets infotips without hand-written `[[links]]`.
 *
 * Matched: each entry's term and those aliases that name it unambiguously. Skipped: generic English
 * words ("sign", "strength"), short abbreviations ("AK", "PD") and aliases shared by two entries.
 * Matching is whole-word and case-insensitive; each entry is linked once per text.
 */
import type { Entry } from "./types"

/** Aliases too generic to link on their own. Compared lower-case. */
const STOP = new Set(
  [
    "sign", "signs", "chapter", "verse", "part", "degree", "strength", "power", "planet", "planets", "points", "together",
    "exchange", "fall", "horoscope", "birth chart", "citation", "sutra", "remedies", "gemstones", "mantra", "almanac",
    "weekday", "waxing", "waning", "char", "kaal", "labh", "shubh", "amrit", "rog", "udveg", "tara", "hora", "bhadra",
    "karana", "rekha", "moon sign", "sight", "glance", "lordship", "together", "junction", "intervention", "fortnight",
    "lunar day", "temperament", "significator", "affliction", "combinations", "planetary combination",
    "pada", "sloka", "shloka", "adhyaya", "ansh", "amsa", "zodiac sign", "sidereal", "nadi", "gana", "yoni", "varna",
    "vashya", "vasya", "jaimini", "parashari", "parashara", "varahamihira", "lagadha", "mantreswara", "kalyana varma",
    "sphujidhvaja", "dasha balance", "main period", "major period", "period system", "planetary periods", "auspicious time",
    "together", "dark half", "bright half", "quarter", "sunrise", "native", "fast", "astrologer", "significators", "dharma", "danda",
  ].map((s) => s.toLowerCase()),
)

export type TermMatcher = { re: RegExp; slugOf: Map<string, string> }

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const usable = (alias: string) => alias.length >= 4 && !/^[A-Z0-9]{2,4}$/.test(alias) && !/^\d/.test(alias) && !STOP.has(alias.toLowerCase())

/** Build the matcher once per library. */
export function buildMatcher(entries: readonly Entry[]): TermMatcher {
  const owners = new Map<string, Set<string>>()
  const add = (name: string, slug: string) => {
    const k = name.toLowerCase()
    if (!owners.has(k)) owners.set(k, new Set())
    owners.get(k)!.add(slug)
  }
  for (const e of entries) {
    add(e.term, e.slug)
    for (const a of e.aliases) if (usable(a)) add(a, e.slug)
  }
  const slugOf = new Map<string, string>()
  for (const [name, slugs] of owners) {
    if (slugs.size === 1) slugOf.set(name, [...slugs][0])
    else {
      // A name shared by entries goes to the one whose own term it is, if exactly one.
      const own = entries.filter((e) => e.term.toLowerCase() === name)
      if (own.length === 1) slugOf.set(name, own[0].slug)
    }
  }
  // Longest first, so "Vimshottari dasha" wins over "dasha".
  const names = [...slugOf.keys()].sort((a, b) => b.length - a.length).map(escape)
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.join("|")})(?![\\p{L}\\p{N}])`, "giu")
  return { re, slugOf }
}

export type Piece = { text: string } | { slug: string; label: string }

/**
 * Split text into plain pieces and term links. `skip` holds slugs not to link (the entry itself,
 * or ones already linked nearby); it is updated so each slug is linked once across calls.
 */
export function autoLink(text: string, m: TermMatcher, skip: Set<string> = new Set()): Piece[] {
  const out: Piece[] = []
  let last = 0
  m.re.lastIndex = 0
  for (const hit of text.matchAll(m.re)) {
    const slug = m.slugOf.get(hit[0].toLowerCase())
    if (!slug || skip.has(slug)) continue
    skip.add(slug)
    if (hit.index > last) out.push({ text: text.slice(last, hit.index) })
    out.push({ slug, label: hit[0] })
    last = hit.index + hit[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}
