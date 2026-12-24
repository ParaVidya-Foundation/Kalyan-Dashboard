import { toDigits } from "./sanskrit"

/** Finding "Gita 2.47" or "गीता अध्याय २ श्लोक ४७" in a question. Pure functions. */

const UPANISHADS = { isha: "ईश", kena: "केन", prashna: "प्रश्न", mundaka: "मुण्डक", mandukya: "माण्डूक्य", taittiriya: "तैत्तिरीय", aitareya: "ऐतरेय", chandogya: "छान्दोग्य", brihadaranyaka: "बृहदारण्यक" }
const PURANAS = { brahma: "ब्रह्म", padma: "पद्म", vishnu: "विष्णु", shiva: "शिव", bhagavata: "भागवत", narada: "नारद", markandeya: "मार्कण्डेय", agni: "अग्नि", bhavishya: "भविष्य", brahmavaivarta: "ब्रह्मवैवर्त", linga: "लिङ्ग", varaha: "वराह", skanda: "स्कन्द", vamana: "वामन", kurma: "कूर्म", matsya: "मत्स्य", garuda: "गरुड", brahmanda: "ब्रह्माण्ड", vayu: "वायु", "devi bhagavata": "देवी\\s*भागवत" }
const WORK_NAMES: [string, RegExp][] = [
  ["bhagavad-gita", /\b(?:bhagav[ae]d\s*-?\s*)?g[ie]e?ta\b|\bb\.?\s?g\.?(?=\s*\d)|गीता/iu],
  ["katha-upanishad", /\bkath?a\s+up\w*|कठ\s*उपनिषद|कठोपनिषद/iu],
  ["shvetashvatara-upanishad", /\bsh?vet[aā]sh?vatara\w*|श्वेताश्वतर/iu],
  ["brahma-sutra", /\b(?:brahma|vedanta)\s*-?\s*s[uo]o?tras?\b|ब्रह्म\s*सूत्र/iu],
  ["yoga-sutra", /\byoga\s*-?\s*s[uo]o?tras?\b|योग\s*सूत्र/iu],
  ["mahabharata", /\bmah[aā]bh[aā]rat\w*|महाभारत/iu],
  ["valmiki-ramayana", /\br[aā]m[aā]yan\w*|रामायण/iu],
  ["rigveda", /\brig\s*-?\s*ved\w*|ऋग्वेद/iu],
  ["yajurveda", /\byajur\s*-?\s*ved\w*|यजुर्वेद/iu],
  ["samaveda", /\bs[aā]ma\s*-?\s*ved\w*|सामवेद/iu],
  ["atharvaveda", /\batharva\s*-?\s*ved\w*|अथर्ववेद/iu],
  ["manusmriti", /\bmanu\s*-?\s*smriti\b|\blaws of manu\b|मनुस्मृति/iu],
  ...Object.entries(UPANISHADS).map(([name, sa]): [string, RegExp] => [`${name}-upanishad`, new RegExp(`\\b${name}\\s*-?\\s*up\\w*|${sa}\\s*(?:ो|उ)पनिषद`, "iu")]),
  ...Object.entries(PURANAS).map(([name, sa]): [string, RegExp] => [`${name.replace(/ /g, "-")}-purana`, new RegExp(`\\b${name}a?\\s*-?\\s*pur[aā]n\\w*|${sa}\\s*पुराण`, "iu")]),
]
/** Works named in a question. */
export const worksIn = (text: string) => WORK_NAMES.filter(([, name]) => name.test(text)).map(([slug]) => slug)

export type VerseRef = { chapter: number; from: number; to: number }

const PATTERNS = [
  /(\d{1,3})\s*[.:]\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?(?![\d.])/gu,
  /(?:chapter|ch\.?|adhyaya?|अध्याय)\s*(\d{1,3})[\s,;]*(?:and\s+|का\s+|के\s+|ke\s+|ka\s+)?(?:verses?|v\.?|shlokas?|slokas?|श्लोक)\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?/giu,
]

/** Verse numbers in a text, in the order they appear. At most 12 verses each. */
export function refsIn(text: string): VerseRef[] {
  const plain = toDigits(text)
  const refs = PATTERNS.flatMap((p) => [...plain.matchAll(p)].map((m) => ({ at: m.index, chapter: Number(m[1]), from: Number(m[2]), to: Math.max(Number(m[2]), Number(m[3] ?? 0)) })))
  const seen = new Set<string>()
  return refs.sort((a, b) => a.at - b.at).flatMap(({ chapter, from, to }) => {
    const key = `${chapter}.${from}`
    if (seen.has(key) || !chapter) return []
    seen.add(key)
    return [{ chapter, from, to: Math.min(to, from + 11) }]
  })
}

export const versesOf = ({ chapter, from, to }: VerseRef) => Array.from({ length: to - from + 1 }, (_, i) => `${chapter}.${from + i}`)

export const byVerse = (a: string, b: string) => {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number))
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0)
  return 0
}

export const chapterPath = (work: string, verse: string) => {
  const [chapter] = verse.split(".")
  return `/scripture/${work}/${chapter}#v${verse.replace(/\./g, "-")}`
}
