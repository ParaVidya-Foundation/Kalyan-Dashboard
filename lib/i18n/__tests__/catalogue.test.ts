import { readFileSync, readdirSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { LOCALES, type TranslatedLocale } from "../config"
import { addDictionary, clearMissing, missingText, translate, type Dictionary } from "../translate"
import { engineTexts } from "./corpus"
import { extractTexts } from "./extract"

const TRANSLATED = LOCALES.filter((l): l is TranslatedLocale => l !== "en")
const load = (name: string) => JSON.parse(readFileSync(`locales/${name}.json`, "utf8"))
const dicts = Object.fromEntries(TRANSLATED.map((l) => [l, load(l)])) as Record<TranslatedLocale, Dictionary>
for (const l of TRANSLATED) addDictionary(l, dicts[l])
const keys = Object.keys(dicts["hi-IN"]).sort()
const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort()
/** A letter of each language's own script. */
const SCRIPT: Record<TranslatedLocale, RegExp> = { "hi-IN": /[\u0900-\u097F]/, "mr-IN": /[\u0900-\u097F]/, "bn-IN": /[\u0980-\u09FF]/, "te-IN": /[\u0C00-\u0C7F]/, "ta-IN": /[\u0B80-\u0BFF]/ }
/** Sample articles and papers: their text stays in English (docs/i18n.md). */
const SAMPLES = /^(Explore our extensive collection of furniture)/

describe.each(TRANSLATED)("%s catalogue", (locale) => {
  const dict = dicts[locale]
  it("has exactly the keys of the other languages, all filled in", () => {
    expect(Object.keys(dict).sort()).toEqual(keys)
    expect(keys.filter((k) => !dict[k].trim() && k.trim())).toEqual([])
    const edges = (s: string) => `${/^\s/.test(s)}${/\s$/.test(s)}`
    expect(keys.filter((k) => k.trim() && edges(dict[k]) !== edges(k))).toEqual([])
  })
  it("keeps every placeholder", () => {
    expect(keys.filter((k) => holes(dict[k]).join() !== holes(k).join())).toEqual([])
  })
  it("is written in its own script only", () => {
    const others = TRANSLATED.filter((l) => SCRIPT[l].source !== SCRIPT[locale].source).map((l) => SCRIPT[l])
    // "।" and "॥" belong to the Devanagari block but are used by Bengali too.
    expect(keys.filter((k) => others.some((re) => re.test(dict[k].replace(/[।॥]/g, ""))))).toEqual([])
  })
  it("uses the glossary's words for single terms", () => {
    const glossary = load("glossary") as Record<string, Record<string, Dictionary>>
    const wrong = Object.values(glossary).flatMap((terms) => Object.entries(terms).filter(([term, words]) => dict[term] !== words[locale]).map(([term]) => term))
    expect(wrong).toEqual([])
  })
  it("covers every text the astrology engine writes", () => {
    const texts = engineTexts(40)
    expect(texts.length).toBeGreaterThan(5000)
    expect(texts.filter((t) => translate(locale, t) === t)).toEqual([])
  }, 120_000)
  it("leaves no text of the interface in English", () => {
    const { calls, loose } = extractTexts()
    expect(calls.length).toBeGreaterThan(1500)
    clearMissing()
    const missing = new Set<string>()
    for (const { text } of [...calls, ...loose]) {
      if (!/[A-Za-z]{2}/.test(text) || dict[text] !== undefined || /^use (client|server)$/.test(text) || SAMPLES.test(text)) continue
      if (text.includes("{") || (translate(locale, text) === text && missingText().includes(text))) missing.add(text)
    }
    expect([...missing]).toEqual([])
  }, 120_000)
})

it("has no leftover entries: every key is found in the source or in what the engine writes", () => {
  const files: string[] = []
  for (const root of ["app", "components", "lib", "hooks"])
    for (const f of readdirSync(root, { recursive: true, encoding: "utf8" })) if (/\.tsx?$/.test(f) && !/__tests__/.test(f)) files.push(readFileSync(`${root}/${f}`, "utf8"))
  const source = [...files, ...engineTexts(60)].join("\n").replace(/\\(["'`])/g, "$1").toLowerCase()
  const piece = (k: string) => k.split(/\{\w+\}/).sort((a, b) => b.length - a.length)[0].trim().toLowerCase()
  // Built from pieces, for charts too rare to turn up among the made-up ones.
  // Names of blog categories, which come from the database.
  const rare = ["Case Studies", "Parashari Jyotish", "Tutorials", "{n} yoga is present:", "{x} in the 7th house support the marriage.", "In your Hora (D2) chart, {a} is in the Sun's hora (wealth through your own effort) and {b} is in the Moon's hora (wealth that is held and preserved)."]
  expect(keys.filter((k) => !source.includes(piece(k)) && !rare.includes(k))).toEqual([])
}, 120_000)
