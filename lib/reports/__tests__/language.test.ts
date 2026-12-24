import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { PDFDocument } from "pdf-lib"
import { beforeAll, describe, expect, it } from "vitest"
import { births } from "@/lib/i18n/__tests__/corpus"
import { LOCALES, type TranslatedLocale } from "@/lib/i18n/config"
import { addDictionary, type Dictionary } from "@/lib/i18n/translate"
import { buildDoc } from "../build"
import { REPORT_KINDS, type ReportKind } from "../catalog"
import { faultsOf } from "../check"
import { addReportDictionary, SCRIPT_OF, translateReport } from "../language"
import { drawReport, type ReportAssets } from "../pdf"
import { ASSETS, DATA, dataFor, file, open } from "./people"

/** REPORT_LANG: one language only. REPORT_FROM and REPORT_COUNT: which made-up births to read. REPORTS_OUT: a folder to keep the PDFs in. */
const { REPORT_LANG, REPORT_FROM = "0", REPORT_COUNT = "6", REPORTS_OUT } = process.env
const LANGS = LOCALES.filter((l): l is TranslatedLocale => l !== "en" && (!REPORT_LANG || l === REPORT_LANG))
const read = (path: string): Dictionary => JSON.parse(readFileSync(path, "utf8"))
const SCRIPT = { devanagari: /[\u0900-\u097f]/, bengali: /[\u0980-\u09ff]/, telugu: /[\u0c00-\u0c7f]/, tamil: /[\u0b80-\u0bff]/ }
const holes = (s: string) => [...new Set(s.match(/\{\w+\}/g))].sort()
const namesOf = (d: (typeof DATA)[number]) => [d.chart, d.partner!].flatMap((c) => [c.input.name, c.input.place.name])

const SAMPLE = births(Number(REPORT_FROM) + Number(REPORT_COUNT)).slice(Number(REPORT_FROM))

describe.each(LANGS)("reports in %s", (locale: TranslatedLocale) => {
  const own = read(`locales/reports/${locale}.json`)
  const script = SCRIPT_OF[locale]
  beforeAll(() => {
    addDictionary(locale, read(`locales/${locale}.json`))
    addReportDictionary(locale, own)
  })

  it("have a translation for every phrase, in the right script and with every value", () => {
    expect(Object.keys(own).sort()).toEqual(Object.keys(read("locales/reports/hi-IN.json")).sort())
    for (const [key, text] of Object.entries(own)) {
      expect(holes(text), key).toEqual(holes(key))
      for (const [name, letters] of Object.entries(SCRIPT)) if (name !== script) expect(letters.test(text.replace(/[\u0964\u0965]/g, "")), `${key}: ${name}`).toBe(false)
      if (/[A-Za-z]{3}/.test(key.replace(/\{\w+\}/g, "")) && key !== "the {x}") expect(SCRIPT[script].test(text), key).toBe(true)
    }
  })

  it("leave no English behind, and keep names as they were typed", { timeout: 60_000 }, () => {
    const data = [...SAMPLE.slice(0, -1).map((b, i) => dataFor(b, SAMPLE[i + 1])), ...DATA]
    const left = new Set<string>()
    for (const d of data)
      for (const kinds of [...REPORT_KINDS.map((k) => [k]), ["career", "wealth"]] as ReportKind[][]) {
        const doc = buildDoc(kinds, d)
        const out = translateReport(doc, locale, namesOf(d))
        out.untranslated.forEach((x) => left.add(x))
        expect(out.doc.chapters.map((c) => [c.id, c.blocks.length])).toEqual(doc.chapters.map((c) => [c.id, c.blocks.length]))
        const [english, text] = [JSON.stringify(doc), JSON.stringify(out.doc)]
        for (const name of namesOf(d)) if (english.includes(name)) expect(text).toContain(name)
        expect(text).not.toMatch(/\{\w+\}|undefined|NaN/)
      }
    expect([...left]).toEqual([])
  })

  it.each<[ReportKind]>([["full"], ["gemstone"], ["numerology"], ["match"]])("make a sound PDF of %s", { timeout: 60_000 }, async (kind) => {
    const fonts: ReportAssets = { ...ASSETS, scripts: { devanagari: ASSETS.scripts!.devanagari, [script]: file(`fonts/report/noto-${script}.ttf`) }, regular: { [script]: file(`fonts/report/noto-${script}-regular.ttf`) } }
    for (const i of kind === "full" ? [0, 2] : [0]) {
      const started = performance.now()
      const { doc, language } = translateReport(buildDoc([kind], DATA[i]), locale, namesOf(DATA[i]))
      const translated = performance.now()
      const bytes = await drawReport(doc, fonts, undefined, language)
      if (REPORTS_OUT) {
        mkdirSync(REPORTS_OUT, { recursive: true })
        writeFileSync(`${REPORTS_OUT}/${locale}-${kind}-${i}.pdf`, bytes)
        appendFileSync(`${REPORTS_OUT}/sizes.txt`, `${locale} ${kind} ${Math.round(bytes.length / 1024)} KB, translate ${Math.round(translated - started)} ms, draw ${Math.round(performance.now() - translated)} ms\n`)
      }
      const pages = (await PDFDocument.load(bytes)).getPageCount()
      const pdf = await open(bytes)
      expect(await faultsOf(pdf, { size: bytes.length, pages, chapters: doc.chapters.length })).toEqual([])
      expect(bytes.length).toBeLessThan(1_500_000)
      await pdf.loadingTask.destroy()
    }
  })
})
