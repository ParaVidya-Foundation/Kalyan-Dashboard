import { PLANET_ABBR } from "@/lib/astro/constants"
import type { Locale, TranslatedLocale } from "@/lib/i18n/config"
import { loadLocale } from "@/lib/i18n/store"
import { addDictionary, dictionaryOf, hasDictionary, translate, type Dictionary } from "@/lib/i18n/translate"
import type { Block, ChartFigure, ReportDoc } from "./doc"
import type { Language, Script } from "./pdf"

/**
 * A report in another language. The report is always written in English first, by the same rules; this step then rebuilds each
 * finished text from a fixed catalogue: the interface's own (`locales/*.json`) and the reports' (`locales/reports/*.json`).
 * Nothing is machine-translated at run time and nothing is sent anywhere. A text without a translation stays English and is counted.
 */
const LOADERS: Record<TranslatedLocale, () => Promise<{ default: Dictionary }>> = {
  "hi-IN": () => import("@/locales/reports/hi-IN.json"),
  "bn-IN": () => import("@/locales/reports/bn-IN.json"),
  "mr-IN": () => import("@/locales/reports/mr-IN.json"),
  "te-IN": () => import("@/locales/reports/te-IN.json"),
  "ta-IN": () => import("@/locales/reports/ta-IN.json"),
}
export const SCRIPT_OF: Record<TranslatedLocale, Script> = { "hi-IN": "devanagari", "bn-IN": "bengali", "mr-IN": "devanagari", "te-IN": "telugu", "ta-IN": "tamil" }

/** The catalogue of the reports is kept beside the interface's, under a name of its own, so neither changes the other. */
const scope = (locale: TranslatedLocale) => `${locale}-x-report` as Locale
export function addReportDictionary(locale: TranslatedLocale, own: Dictionary) {
  // "{distance}th" would read "3rd and 6th" as one number.
  const { "{distance}th": _, ...shared } = dictionaryOf(locale)
  addDictionary(scope(locale), { ...shared, ...own }, true)
}
export async function loadReportLanguage(locale: TranslatedLocale) {
  if (hasDictionary(scope(locale))) return
  const [own] = await Promise.all([LOADERS[locale](), loadLocale(locale)])
  addReportDictionary(locale, own.default)
}

const ABBR = new Set<string>(Object.values(PLANET_ABBR))
/** Read the same in every language. */
const SAME = /\b(?:UTC|GMT|LMT|Kalyan)\b/g
/** `names`: people and places, which stay as they were typed. */
export function translateReport(doc: ReportDoc, locale: TranslatedLocale, names: readonly string[]): { doc: ReportDoc; language: Language; untranslated: string[] } {
  const own = new Set(names.map((n) => n.trim()).filter(Boolean))
  const left = new Set<string>()
  const say: Language["say"] = (text, values) => translate(scope(locale), text, values)
  const t = (text: string): string => {
    if (!text || own.has(text.trim())) return text
    // "Ma Ke": the planets that stand in a house.
    const words = text.split(" ")
    if (words.every((w) => ABBR.has(w))) return words.map((w) => say(w)).join(" ")
    const out = say(text)
    if (out === text && /[A-Za-z]{3}/.test(text.replace(SAME, ""))) left.add(text)
    return out
  }
  const maybe = (text: string | undefined) => (text === undefined ? undefined : t(text))
  const figure = (f: ChartFigure): ChartFigure => ({ ...f, title: t(f.title), note: maybe(f.note) })
  const block = (b: Block): Block => {
    switch (b.type) {
      case "heading": case "text": return { ...b, text: t(b.text) }
      case "bullets": return { ...b, items: b.items.map(t) }
      case "facts": return { ...b, rows: b.rows.map(([k, v]): [string, string] => [t(k), t(v)]) }
      case "table": return { ...b, head: b.head.map(t), rows: b.rows.map((r) => r.map(t)) }
      case "charts": return { ...b, charts: b.charts.map(figure) }
      case "bars": case "columns": return { ...b, bars: b.bars.map((x) => ({ ...x, label: t(x.label) })) }
      case "timeline": return { ...b, spans: b.spans.map((s) => ({ ...s, label: t(s.label), short: say(s.label.slice(0, 2)) })) }
      case "reading": return { ...b, title: t(b.title), paras: b.paras.map(t), because: maybe(b.because), source: maybe(b.source) }
      case "cards": return { ...b, items: b.items.map((x) => ({ ...x, title: t(x.title), text: t(x.text) })) }
      case "note": return { ...b, title: maybe(b.title), text: t(b.text) }
      case "square": return b
    }
  }
  // "23 Jun 1988, 14:20, Pune": only the date is ours to write.
  const [date, ...rest] = doc.born.split(", ")
  const pair = names.flatMap((a) => names.map((b) => [a, b])).find(([a, b]) => doc.person === `${a} and ${b}`)
  const translated: ReportDoc = {
    ...doc,
    title: t(doc.title),
    subtitle: t(doc.subtitle),
    person: pair ? say("{name} and {name2}", { name: pair[0], name2: pair[1] }) : doc.person,
    born: [t(date), ...rest].join(", "),
    cover: "chart" in doc.cover ? { chart: figure(doc.cover.chart) } : doc.cover,
    made: t(doc.made),
    chapters: doc.chapters.map((c) => ({ ...c, title: t(c.title), intro: maybe(c.intro), blocks: c.blocks.map(block) })),
  }
  return { doc: translated, language: { tag: locale, script: SCRIPT_OF[locale], say }, untranslated: [...left] }
}
