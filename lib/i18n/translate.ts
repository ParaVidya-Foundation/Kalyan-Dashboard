/**
 * Translation of interface text and of the sentences the astrology engine writes. Client-safe, no React.
 *
 * Keys are the English text itself (gettext style), looked up through i18next, so a missing key falls
 * back to readable English. Two kinds of text go through `translate`:
 *  - interface text: `translate(locale, "Saved {count} charts", { count })`;
 *  - engine text, already complete English ("Saturn, lord of the 7th, is in the 8th house"). The engine and
 *    saved charts stay untouched: the sentence is matched against the same catalogue's templates
 *    ("{planet}, lord of the {n}, is in the {m} house") and rebuilt in the reader's language. The catalogue is
 *    fixed and reviewed; nothing is machine-translated at run time, and an unknown sentence stays English.
 */
import i18next from "i18next"
import type { Locale } from "./config"

export type Params = Record<string, string | number | null | undefined>
export type Dictionary = Record<string, string>

const NS = "translation"
const i18n = i18next.createInstance()
void i18n.init({
  lng: "en",
  fallbackLng: "en",
  ns: [NS],
  defaultNS: NS,
  resources: {},
  initAsync: false,
  keySeparator: false,
  nsSeparator: false,
  pluralSeparator: "\u0001",
  contextSeparator: "\u0002",
  interpolation: { prefix: "{", suffix: "}", escapeValue: false, skipOnVariables: true },
})

type Template = { key: string; names: string[]; re: RegExp; weight: number; head: string; tail: boolean; counts: boolean[] }
type Index = { dict: Dictionary; lower: Map<string, string>; templates: Template[]; strict: boolean; cache: Map<string, string | null> }
const indexes = new Map<Locale, Index>()

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const HOLE = /\{(\w+)\}/g
/** Values put in as they are: people's and places' names. */
const VERBATIM = /^(name|place|raw)/

/**
 * `strict` is for long texts of many sentences (the PDF reports). A value may then not run on into the next sentence, a full stop
 * after the last value stays at the end, and {n} and the numbers of houses stand for numbers only.
 */
export function addDictionary(locale: Locale, dict: Dictionary, strict = false) {
  i18n.addResourceBundle(locale, NS, dict, true, true)
  const templates: Template[] = []
  const lower = new Map<string, string>()
  for (const key of Object.keys(dict)) {
    if (!key.includes("{")) {
      lower.set(key.toLowerCase(), key)
      continue
    }
    const names: string[] = []
    const body = key
      .split(HOLE)
      .map((part, i) => {
        if (i % 2 === 0) return escape(part)
        const seen = names.indexOf(part)
        if (seen >= 0) return `\\${seen + 1}`
        names.push(part)
        return "(.+?)"
      })
      .join("")
    // A name fits any text, so a pattern such as "{name} to {name2}" would match every sentence with "to" in it.
    if (names.some((n) => VERBATIM.test(n)) && key.replace(HOLE, "").length < 8) continue
    // "lord of {h}", "house {m}" and "the {k} house": without this, "lord of 6: Jupiter" reads as the lord of "6: Jupiter".
    const counts = names.map((n) => n === "n" || new RegExp(`\\b(?:lord of (?:the )?|house )\\{${n}\\}(?! [Ll]agna)|\\{${n}\\} house\\b`, "i").test(key))
    templates.push({ key, names, counts, re: new RegExp(`^${body}$`, "s"), weight: key.replace(HOLE, "").length, head: key.split("{")[0], tail: key.endsWith("}") && dict[key].endsWith(key.slice(key.lastIndexOf("{"))) })
  }
  templates.sort((a, b) => b.weight - a.weight)
  indexes.set(locale, { dict, lower, templates, strict, cache: new Map() })
}

export const hasDictionary = (locale: Locale) => locale === "en" || indexes.has(locale)
export const dictionaryOf = (locale: Locale): Dictionary => indexes.get(locale)?.dict ?? {}

const missed = new Set<string>()
/** English text shown to readers of another language because the catalogue lacks it (for the tests and the browser checks). */
export const missingText = () => Array.from(missed)
export const clearMissing = () => missed.clear()

const MONTH = /^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]* (\d{4})$/
const ORDINAL = /^(\d+)(?:st|nd|rd|th)$/
/** Signs and numbers that read the same everywhere: "12°30′", "D9", "×1.20", "(R)", "05:45 AM". */
const NEUTRAL = /^(?:[^A-Za-z]|\b(?:D\d+|A\d+|AM|PM|UTC|GMT|LMT|KP|AI|ID|PDF|JSON|R)\b)*$/

const PLANET = /^(?:Sun|Moon|Mars|Mercury|Jupiter|Venus|Saturn|Rahu|Ketu)$/

/** "8th", "1st, 5th and 9th", "15.1-5, 8.12 and 8.18" */
const COUNT = /^[+-]?\d[\d.-]*(?:st|nd|rd|th)?(?:(?:, | and )\d[\d.-]*(?:st|nd|rd|th)?)*$/
/** The end of a sentence inside a value. In brackets, "a, b; c, d" is a list. */
const BREAK = /[.?!;]\s/
const FULL_STOP = /[.?!]\s/

/** Splits at the commas outside brackets. */
function splitOutside(text: string): string[] {
  const parts = [""]
  let depth = 0
  for (const piece of text.split(/(, |[()])/)) {
    if (piece === "(") depth++
    if (piece === ")") depth--
    if (piece === ", " && depth === 0) parts.push("")
    else parts[parts.length - 1] += piece
  }
  return parts
}

const look = (ix: Index, text: string): string | undefined => {
  const hit = ix.dict[text]
  if (hit !== undefined) return hit
  const key = ix.lower.get(text.toLowerCase())
  return key === undefined ? undefined : ix.dict[key]
}

/** Engine text in another language, or null when any part of it is unknown. */
function rebuild(locale: Locale, ix: Index, text: string, depth: number): string | null {
  const cached = ix.cache.get(text)
  if (cached !== undefined) return cached
  const out = build(locale, ix, text, depth)
  if (ix.cache.size > 4000) ix.cache.clear()
  ix.cache.set(text, out)
  return out
}

function build(locale: Locale, ix: Index, text: string, depth: number): string | null {
  const hit = look(ix, text)
  if (hit !== undefined) return hit
  const ordinal = ORDINAL.exec(text)
  if (ordinal) return ordinal[1]
  const date = MONTH.exec(text)
  if (date) return formatDate(locale, new Date(`${date[1]} ${date[2].slice(0, 3)} ${date[3]} 12:00 UTC`))
  if (NEUTRAL.test(text)) return text
  if (depth > 14) return null

  const padded = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!
  if (padded[1] || padded[3]) {
    const inner = rebuild(locale, ix, padded[2], depth + 1)
    return inner === null ? null : padded[1] + inner + padded[3]
  }

  for (const t of ix.templates) {
    if (t.head && !text.startsWith(t.head)) continue
    const m = t.re.exec(text)
    if (!m) continue
    const values: Params = {}
    let stop = ""
    if (ix.strict && !t.tail) {
      if (m.slice(1).some((v, i) => (t.key.includes(`({${t.names[i]}})`) ? FULL_STOP : BREAK).test(v))) continue
      if (t.key.endsWith("}") && m[m.length - 1].endsWith(".")) (m[m.length - 1] = m[m.length - 1].slice(0, -1)), (stop = ix.dict["."] ?? ".")
    }
    if (ix.strict && t.tail && /^\d[\d.-]*\.$/.test(m[m.length - 1])) (m[m.length - 1] = m[m.length - 1].slice(0, -1)), (stop = ix.dict["."] ?? ".")
    if (ix.strict && t.counts.some((count, i) => count && !COUNT.test(m[i + 1]))) continue
    const known = t.names.every((name, i) => {
      const value = VERBATIM.test(name) ? m[i + 1] : rebuild(locale, ix, m[i + 1], depth + 1)
      values[name] = value
      return value !== null
    })
    if (known) return fill(locale, t.key, values) + stop
  }

  const join = (parts: string[], glue: string) => {
    if (parts.length < 2) return null
    const done = parts.map((p) => rebuild(locale, ix, p, depth + 1))
    return done.every((p) => p !== null) ? done.join(glue) : null
  }
  /** "initiative and self-expression and imagination and expression": the "and" that joins two known texts. */
  const pairs = () => {
    if (!ix.strict) return null
    for (let i = text.indexOf(" and "); i >= 0; i = text.indexOf(" and ", i + 1)) {
      const both = join([text.slice(0, i), text.slice(i + 5)], ` ${ix.dict["and"] ?? "&"} `)
      if (both) return both
    }
    return null
  }
  const sentences = join(text.split(/(?<=[.?!])\s+(?=[A-Z0-9"“×])/), " ")
  if (sentences) return sentences
  if (text.endsWith(".") && text.length > 2) {
    const inner = rebuild(locale, ix, text.slice(0, -1), depth + 1)
    if (inner !== null) return inner + (ix.dict["."] ?? ".")
  }
  const bracket = /^(.+) \(((?:[^()]|\([^()]*\))+)\)$/.exec(text)
  if (bracket) {
    const inner = join([bracket[1], bracket[2]], "\u0000")
    if (inner) return `${inner.replace("\u0000", " (")})`
  }
  // "Venus Capricorn", "Krittika 3", "Leo 25°53'": a planet in a sign, a nakshatra and its pada, a position.
  const pair = /^(.+) (\d[\d.°′″'"]*|[A-Z][a-z]+)$/.exec(text)
  if (pair && look(ix, pair[1]) && (/\d/.test(pair[2]) || (PLANET.test(pair[1]) && look(ix, pair[2])))) return `${look(ix, pair[1])} ${look(ix, pair[2]) ?? pair[2]}`
  return join(text.split("; "), "; ") ?? join(text.split(/ · /), " · ") ?? join(text.split(/ – /), " – ") ?? join(text.split(/ — /), " — ") ?? join(splitOutside(text), ", ") ?? join(text.split(" and "), ` ${ix.dict["and"] ?? "&"} `) ?? pairs() ?? join(text.split(": "), ": ") ?? join(text.split(" / "), " / ") ?? join(text.split("/"), "/")
}

function fill(locale: Locale, key: string, params: Params): string {
  const values: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(params)) values[k] = v ?? ""
  return i18n.getFixedT(locale)(key, values) as string
}

/** Text in the given language. Values other than names are translated too. */
export function translate(locale: Locale, text: string, params?: Params): string {
  const ix = indexes.get(locale)
  if (locale === "en" || !ix || !text) return params ? fill("en", text, params) : text
  if (params) {
    const values: Params = {}
    for (const [k, v] of Object.entries(params)) values[k] = typeof v === "string" && !VERBATIM.test(k) ? translate(locale, v) : v
    if (ix.dict[text] === undefined) missed.add(text)
    return fill(locale, text, values)
  }
  const out = rebuild(locale, ix, text, 0)
  if (out !== null) return out
  if (/[A-Za-z]{2}/.test(text) && !/[ऀ-෿]/.test(text)) missed.add(text)
  return text
}

/** Dates and numbers keep the digits 0–9 in every language, as the charts and tables do. */
export const intlTag = (locale: Locale, english = "en-IN") => (locale === "en" ? english : `${locale.replace(/-x-.*/, "")}-u-nu-latn`)

const formatDate = (locale: Locale, date: Date) => new Intl.DateTimeFormat(intlTag(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date)
