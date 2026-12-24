import type { SourceLink, SourcePassage, SourceResult } from "./types"

/** Viśvarūpa packs: JSON lines addressed "bg:2.47". */

const lines = <T>(text: string) => text.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as T)

export function readTranslation(jsonl: string, prefix: string): SourceResult {
  const all = lines<{ en: string | null; locus: string }>(jsonl)
  const passages = all.filter((l) => l.en?.trim()).map(({ en, locus }): SourcePassage => {
    if (!locus.startsWith(`${prefix}:`)) throw new Error(`Unexpected place ${locus}`)
    const address = locus.slice(prefix.length + 1)
    return { chapter: Number(address.split(".")[0]), address, verses: [address], content: en!.replace(/\s+/g, " ").trim() }
  })
  const left = all.filter((l) => !l.en?.trim()).map((l) => l.locus.slice(prefix.length + 1))
  return { passages, warnings: left.length ? [`The source has nothing for ${left.join(", ")}.`] : [] }
}

/** The Sanskrit of a pack, in Devanagari. */
export function readDevanagari(jsonl: string, prefix: string): SourceResult {
  return readTranslation(lines<{ dev: string; locus: string }>(jsonl).map(({ dev, locus }) => JSON.stringify({ en: dev, locus })).join("\n"), prefix)
}

const PLACES: Record<string, string> = { "up:katha": "katha-upanishad", "up:shvetashvatara": "shvetashvatara-upanishad" }

/** Verses with the same words elsewhere, found by comparing the letters of both texts. */
export function readParallels(jsonl: string, prefix: string): SourceLink[] {
  return lines<{ s: string; t: string; p: string; coverage: number }>(jsonl).flatMap(({ s, t, p, coverage }) => {
    if (p !== "PARALLEL") return []
    const [from, to] = s.startsWith(`${prefix}:`) ? [s, t] : [t, s]
    const place = Object.keys(PLACES).find((k) => to.startsWith(`${k}.`))
    if (!from.startsWith(`${prefix}:`) || !place) return []
    return [{ verse: from.slice(prefix.length + 1), toWork: PLACES[place], toVerse: to.slice(place.length + 1), basis: `Same wording in Sanskrit (${Math.round(coverage * 100)}% of the letters)` }]
  })
}
