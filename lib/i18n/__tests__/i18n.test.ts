import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { parsePreferences } from "@/lib/account/preferences"
import { answerAboutChart } from "@/lib/astro/chart-reading"
import { searchModules } from "@/lib/nav/search"
import { LOCALES, LOCALE_CHART_STYLE, matchLocale } from "../config"
import { questionToEnglish } from "../question"
import { addDictionary, intlTag, translate } from "../translate"
import { chartsOf, NOW } from "./corpus"

for (const l of LOCALES) if (l !== "en") addDictionary(l, JSON.parse(readFileSync(`locales/${l}.json`, "utf8")))

describe("translate", () => {
  it("returns English untouched, and as the fallback for unknown text", () => {
    expect(translate("en", "Dashboard")).toBe("Dashboard")
    expect(translate("hi-IN", "Zzyzx quark")).toBe("Zzyzx quark")
  })
  it("puts names in as they are, even when a name is also a word of the catalogue", () => {
    expect(translate("hi-IN", "Delete {name}", { name: "Venus" })).toContain("Venus")
  })
  it("rebuilds engine sentences with the same numbers", () => {
    for (const l of LOCALES) {
      const out = translate(l, "Saturn, lord of the 7th, is in the 8th house")
      expect(out).toContain("7")
      expect(out).toContain("8")
    }
  })
  it("keeps the line breaks of an answer", () => {
    expect(translate("ta-IN", "Sun\nMoon").split("\n").length).toBe(2)
  })
  it("localizes dates with digits 0-9", () => {
    for (const l of LOCALES) expect(new Intl.DateTimeFormat(intlTag(l), { dateStyle: "long" }).format(NOW)).toContain("2026")
  })
})

describe("languages and chart styles", () => {
  it("recognises supported languages only", () => {
    expect(["hi", "bn_in", "MR-in", "te-IN", "ta", "en-GB", "fr", "", null].map(matchLocale)).toEqual(["hi-IN", "bn-IN", "mr-IN", "te-IN", "ta-IN", "en", null, null, null])
  })
  it("starts Telugu and Tamil with the South Indian layout, the others with the North Indian", () => {
    expect(LOCALES.map((l) => LOCALE_CHART_STYLE[l])).toEqual(["north", "north", "north", "north", "south", "south"])
  })
  it("gives new accounts no language (English) and the style of the language", () => {
    expect(parsePreferences({})).toMatchObject({ language: null, chartStyle: "auto" })
    expect(parsePreferences({ language: "xx", chartStyle: "east" })).toMatchObject({ language: null, chartStyle: "auto" })
    expect(parsePreferences({ language: "te-IN", chartStyle: "north" })).toMatchObject({ language: "te-IN", chartStyle: "north" })
  })
})

describe("this device's choice", () => {
  const stored = new Map<string, string>()
  beforeEach(() => {
    vi.resetModules()
    stored.clear()
    vi.stubGlobal("localStorage", { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) })
    vi.stubGlobal("document", { documentElement: { lang: "en", dataset: {} } })
    vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined })
  })
  it("starts in English, switches in place and is remembered", async () => {
    const store = await import("../store")
    store.startI18n()
    expect(store.getLocale()).toBe("en")
    const heard = vi.fn()
    store.subscribe(heard)
    await store.setLocale("bn-IN")
    expect([store.getLocale(), document.documentElement.lang, heard.mock.calls.length]).toEqual(["bn-IN", "bn-IN", 1])
    vi.resetModules()
    const next = await import("../store")
    next.startI18n()
    await vi.waitFor(() => expect(next.getLocale()).toBe("bn-IN"))
  })
  it("the last of two quick switches wins", async () => {
    const store = await import("../store")
    await Promise.all([store.setLocale("ta-IN"), store.setLocale("mr-IN")])
    expect(store.getLocale()).toBe("mr-IN")
  })
  it("a picked chart style survives a language switch until it is cleared", async () => {
    const store = await import("../store")
    store.setChartStyle("north")
    await store.setLocale("te-IN")
    expect(store.getChartStyle()).toBe("north")
    store.setChartStyle(null)
    expect(store.getChartStyle()).toBeNull()
    store.startI18n()
    expect(store.getChartStyle()).toBeNull()
  })
})

describe("questions typed in Indian languages", () => {
  const cases: [string, string][] = [
    ["मेरा करियर कैसा रहेगा?", "How does my career look?"],
    ["मेरे सातवें भाव के बारे में बताओ", "Tell me about my 7th house"],
    ["माझे लग्न कोणते आहे?", "What is my lagna?"],
    ["माझा विवाह कसा असेल?", "How does my marriage look?"],
    ["আমার নক্ষত্র কী?", "What is my nakshatra?"],
    ["শনি কোথায়?", "Where is Saturn?"],
    ["నా 10వ భావం గురించి చెప్పండి", "Tell me about my 10th house"],
    ["నేను మాంగలికుడినా?", "Am I manglik?"],
    ["குரு எங்கே இருக்கிறார்?", "Where is Jupiter?"],
    ["என் திருமணம் எப்படி இருக்கும்?", "How does my marriage look?"],
    ["दशा क्या होती है?", "What is a dasha"],
    ["Where is Rahu?", "Where is Rahu?"],
    ["आज मौसम कैसा है?", "आज मौसम कैसा है?"],
  ]
  it.each(cases)("%s", (typed, english) => expect(questionToEnglish(typed)).toBe(english))

  it("gets the same facts as the English question, in the reader's language", () => {
    const [chart] = chartsOf(1)
    const english = answerAboutChart("Where is Saturn?", chart, null, NOW)
    expect(answerAboutChart(questionToEnglish("சனி எங்கே?"), chart, null, NOW)).toEqual(english)
    for (const line of english.lines) expect(translate("ta-IN", line)).toMatch(/[\u0B80-\u0BFF]/)
  })
})

describe("menu search", () => {
  it.each(LOCALES.filter((l) => l !== "en"))("finds tools by their %s name, and still by the English one", (locale) => {
    const localize = (t: string) => translate(locale, t)
    for (const english of ["Panchang", "Shadbala", "Ashtakavarga"]) {
      const target = searchModules(english)[0].item
      expect(searchModules(localize(target.label), {}, 12, localize)[0].item.href).toBe(target.href)
      expect(searchModules(english, {}, 12, localize)[0].item.href).toBe(target.href)
    }
  })
})
