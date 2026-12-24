import { toDigits } from "./sanskrit"

/** Finding "Gita 2.47" or "गीता अध्याय २ श्लोक ४७" in a question. Pure functions. */

const UPANISHADS = { isha: "ईश", kena: "केन", prashna: "प्रश्न", mundaka: "मुण्डक", mandukya: "माण्डूक्य", taittiriya: "तैत्तिरीय", aitareya: "ऐतरेय", chandogya: "छान्दोग्य", brihadaranyaka: "बृहदारण्यक" }
const PURANAS = { brahma: "ब्रह्म", padma: "पद्म", vishnu: "विष्णु", shiva: "शिव", bhagavata: "भागवत", narada: "नारद", markandeya: "मार्कण्डेय", agni: "अग्नि", bhavishya: "भविष्य", brahmavaivarta: "ब्रह्मवैवर्त", linga: "लिङ्ग", varaha: "वराह", skanda: "स्कन्द", vamana: "वामन", kurma: "कूर्म", matsya: "मत्स्य", garuda: "गरुड", brahmanda: "ब्रह्माण्ड", vayu: "वायु", "devi bhagavata": "देवी\\s*भागवत" }
const WORK_NAMES: [string, RegExp][] = [
  ["bhagavad-gita", /\b(?:bhagav[ae]d\s*-?\s*)?g[ie]e?ta\b|\bb\.?\s?g\.?(?=\s*\d)|गीता/iu],
  ["katha-upanishad", /\bkath?(?:a\s*-?\s*u|o)panish\w*|\bkath?a\s+up\w*|कठ\s*उपनिषद|कठोपनिषद/iu],
  ["shvetashvatara-upanishad", /\bsh?vet[aā]sh?vatara\w*|श्वेताश्वतर/iu],
  ["brahma-sutra", /\b(?:brahma|vedanta)\s*-?\s*s[uo]o?tras?\b|ब्रह्म\s*सूत्र/iu],
  ["yoga-sutra", /\byoga\s*-?\s*s[uo]o?tras?\b|\bpatanjali\w*|पतञ्जलि|पतंजलि|योग\s*सूत्र/iu],
  ["mahabharata", /\bmah[aā]bh[aā]rat\w*|महाभारत/iu],
  ["valmiki-ramayana", /\br[aā]m[aā]yan\w*|रामायण/iu],
  ["rigveda", /\brig\s*-?\s*ved\w*|ऋग्वेद/iu],
  ["yajurveda", /\byajur\s*-?\s*ved\w*|यजुर्वेद/iu],
  ["samaveda", /\bs[aā]ma\s*-?\s*ved\w*|सामवेद/iu],
  ["atharvaveda", /\batharva\s*-?\s*ved\w*|अथर्ववेद/iu],
  ["manusmriti", /\bmanu\s*-?\s*smriti\b|\blaws of manu\b|मनुस्मृति/iu],
  ...Object.entries(UPANISHADS).map(([name, sa]): [string, RegExp] => [`${name}-upanishad`, new RegExp(`\\b${name}\\s*-?\\s*up\\w*|\\b${name.replace(/a$/, "")}(?:avasy)?opanish\\w*|${sa}\\s*(?:ो|उ)पनिषद`, "iu")]),
  ...Object.entries(PURANAS).map(([name, sa]): [string, RegExp] => [`${name.replace(/ /g, "-")}-purana`, new RegExp(`\\b${name}a?\\s*-?\\s*pur[aā]n\\w*|${sa}\\s*पुराण`, "iu")]),
]
/** Works named in a question. */
export const worksIn = (text: string) => WORK_NAMES.filter(([, name]) => name.test(text)).map(([slug]) => slug)

export type VerseRef = { chapter: number; /** Only in works counted in three steps, like Chandogya 6.8.7. */ section?: number; from: number; to: number }
/** Verses per chapter: [18] for a work without chapters, [47, 72], or [[29, 25, 17], [15, 15, 19]] with sections. */
export type Chapters = (number | number[])[]
export const isFlat = (chapters: Chapters) => chapters.length === 1 && typeof chapters[0] === "number"
const hasSections = (chapters: Chapters) => chapters.some((c) => typeof c !== "number")
export const verseTotal = (chapters: Chapters) => chapters.flat().reduce((a, b) => a + b, 0)

const NUMBER = /(?<![\d.:])(\d{1,3})\s*[.:]\s*(\d{1,3})(?:\s*[.:]\s*(\d{1,3}))?(?:\s*[-–—]\s*(\d{1,3}))?(?![\d]|[.:]\d)/gu
const WORDS = /(?:chapter|ch\.?|adhyaya?|अध्याय)\s*(\d{1,3})[\s,;]*(?:and\s+|का\s+|के\s+|ke\s+|ka\s+)?(?:verses?|v\.?|shlokas?|slokas?|canto|sarga|श्लोक|सर्ग)\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?/giu
const SINGLE = /(?:verses?|mantras?|shlokas?|slokas?|upani[sṣ]h?ad|श्लोक|मन्त्र|मंत्र|पनिषद्?)\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?(?![\d.:])/giu

const upTo = (from: number, to: string | undefined) => Math.min(Math.max(from, Number(to ?? 0)), from + 11)

/** Verse numbers in a text, in the order they appear. At most 12 verses each. */
export function refsIn(text: string): VerseRef[] {
  const plain = toDigits(text)
  const refs = [
    ...[...plain.matchAll(NUMBER)].map((m) => (m[3] ? { at: m.index, chapter: Number(m[1]), section: Number(m[2]), from: Number(m[3]), to: upTo(Number(m[3]), m[4]) } : { at: m.index, chapter: Number(m[1]), from: Number(m[2]), to: upTo(Number(m[2]), m[4]) })),
    ...[...plain.matchAll(WORDS)].map((m) => ({ at: m.index, chapter: Number(m[1]), from: Number(m[2]), to: upTo(Number(m[2]), m[3]) })),
  ]
  const seen = new Set<string>()
  return refs.sort((a, b) => a.at - b.at).flatMap(({ at: _, ...ref }) => {
    const key = `${ref.chapter}.${"section" in ref ? `${ref.section}.` : ""}${ref.from}`
    if (seen.has(key) || !ref.chapter) return []
    seen.add(key)
    return [ref]
  })
}

export const versesOf = ({ chapter, section, from, to }: VerseRef) => Array.from({ length: to - from + 1 }, (_, i) => `${chapter}.${section === undefined ? "" : `${section}.`}${from + i}`)

/** The verses a text names, in the numbering of one work. They may not exist: see `verseExists`. */
export function versesNamed(text: string, chapters: Chapters): string[] {
  if (isFlat(chapters)) return [...new Set([...toDigits(text).matchAll(SINGLE)].flatMap((m) => Array.from({ length: upTo(Number(m[1]), m[2]) - Number(m[1]) + 1 }, (_, i) => `${Number(m[1]) + i}`)))]
  const deep = hasSections(chapters)
  return [...new Set(refsIn(text).flatMap((ref) => {
    // "Ramayana 1.2.3" names a line of canto 1.2; "Chandogya 6.8" a whole section.
    if (!deep && ref.section !== undefined) return [`${ref.chapter}.${ref.section}`]
    if (deep && ref.section === undefined) {
      const sections = chapters[ref.chapter - 1]
      const count = typeof sections === "object" ? sections[ref.from - 1] : undefined
      return count ? versesOf({ chapter: ref.chapter, section: ref.from, from: 1, to: Math.min(12, count) }) : [`${ref.chapter}.${ref.from}`]
    }
    return versesOf(ref)
  }))]
}

/** How many verses there are where this one would be, or undefined if there is no such place. */
export function countAt(chapters: Chapters, verse: string): number | undefined {
  const at = verse.split(".").map(Number)
  const place = isFlat(chapters) ? chapters[0] : chapters[at[0] - 1]
  return typeof place === "object" ? (at.length === 3 ? place[at[1] - 1] : undefined) : place
}
export function verseExists(chapters: Chapters, verse: string): boolean {
  // Works whose chapters are not recorded cannot be checked here; the search then simply finds nothing.
  const n = Number(verse.split(".").pop())
  return !chapters.length || (n >= 1 && n <= (countAt(chapters, verse) ?? 0))
}

export const byVerse = (a: string, b: string) => {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number))
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0)
  return 0
}

/** Chapters too long for one page, and how many of their parts one page shows. */
export const PAGED: Record<string, number> = { "valmiki-ramayana": 10 }

export const chapterPath = (work: string, verse: string) => {
  const at = verse.split(".")
  const size = PAGED[work]
  const page = size ? Math.ceil(Number(at[1]) / size) : 1
  return `/education/scriptures/${work}/${at.length > 1 ? at[0] : 1}${page > 1 ? `?page=${page}` : ""}#v${verse.replace(/\./g, "-")}`
}
