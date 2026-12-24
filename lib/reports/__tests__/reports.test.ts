import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { describe, expect, it, vi } from "vitest"
import { computeBirthChart } from "@/lib/astro/chart"
import { compatibility } from "@/lib/astro/compatibility"
import { PLANET_IDS } from "@/lib/astro/constants"
import { ashtakoota } from "@/lib/astro/matching"
import { computePredictions } from "@/lib/astro/prediction/engine"
import { computeTransits, computeVarshaphala } from "@/lib/astro/predictive"
import type { BirthInput } from "@/lib/astro/types"
import { BUILT_IN } from "@/lib/numerology/content"
import { plain } from "@/lib/numerology/pdf"
import { buildReport } from "@/lib/numerology/report"
import type { MatchResponse } from "@/lib/services/matching-service"
import { buildDoc, type ReportData } from "../build"
import { isTurned, REPORT_KINDS, REPORTS, type ReportKind } from "../catalog"
import { faultsOf, MAX_BYTES } from "../check"
import type { Block, ReportDoc } from "../doc"
import { drawReport, loadReportAssets, type ReportAssets } from "../pdf"
import { AILMENTS, IN_HOUSE, LORD_PERIOD, PERIOD, STONES } from "../texts"

/** All people here are made up. Set REPORTS_OUT to a folder to keep the PDFs and look at them. */
const NOW = new Date("2026-12-24T06:00:00Z")
const PUNE = { name: "Pune, Maharashtra, India", latitude: 18.5204, longitude: 73.8567, timezone: "Asia/Kolkata" }
const person = (name: string, date: string, time: string, over: Partial<BirthInput> = {}): BirthInput => ({ name, gender: "female", date, time, place: PUNE, ...over }) as BirthInput
const PEOPLE = [
  person("Example Person", "1988-06-23", "14:20"),
  person("Second Example", "1971-11-02", "04:05", { gender: "male" }),
  person("आशा", "2003-02-14", "21:47", { place: { name: "Tromsø", latitude: 69.6496, longitude: 18.956, timezone: "Europe/Oslo" } }),
  person("Old Example", "1932-01-30", "11:11"),
]
function dataFor(input: BirthInput, other = PEOPLE[1]): ReportData {
  const chart = computeBirthChart(input)
  const partner = computeBirthChart(other)
  const moon = (c: typeof chart) => c.planets.find((p) => p.id === "Moon")!
  const who = (c: typeof chart) => ({ name: c.input.name, ascendant: c.ascendant.signName, moonSign: moon(c).signName, nakshatra: moon(c).nakshatra, pada: moon(c).pada, manglik: c.manglik })
  const [man, woman] = isTurned(input, other) ? [partner, chart] : [chart, partner]
  const points = ashtakoota({ moonLon: moon(man).longitude }, { moonLon: moon(woman).longitude })
  return {
    chart, now: NOW, partner,
    transits: computeTransits(chart, NOW),
    predictions: computePredictions(chart, { from: NOW, to: new Date("2046-12-24T06:00:00Z") }),
    year: computeVarshaphala(chart, 2026),
    numbers: buildReport(input.date, "with-driver-conductor", BUILT_IN),
    match: { boy: who(man), girl: who(woman), match: points, analysis: compatibility(man, woman, points), manglik: { boy: false, girl: false, compatible: true, note: "Neither chart has Mangal dosha from the Lagna or the Moon." } } as MatchResponse,
  }
}
const DATA = PEOPLE.map((p) => dataFor(p))
const file = (name: string) => new Uint8Array(readFileSync(`public/${name}`))
const ASSETS: ReportAssets = { body: file("fonts/report/inter-regular.ttf"), bold: file("fonts/report/inter-semibold.ttf"), serif: file("fonts/report/lora-semibold.ttf"), logo: file("fonts/report/logo-small.png"), cover: file("images/report-cover.jpg"), scripts: { devanagari: file("fonts/report/noto-devanagari.ttf") } }
const open = (bytes: Uint8Array) => getDocument({ data: bytes.slice(), verbosity: 0 }).promise

const blocks = (d: ReportDoc) => d.chapters.flatMap((c) => c.blocks)
const readings = (d: ReportDoc) => blocks(d).filter((b): b is Extract<Block, { type: "reading" }> => b.type === "reading")

describe("the texts", () => {
  it("have a cited saying for every planet in every house, every period and every stone", () => {
    for (const id of PLANET_IDS) {
      expect(IN_HOUSE[id]).toHaveLength(12)
      for (const s of [...IN_HOUSE[id], PERIOD[id]]) {
        expect(s.good ?? s.care, id).toBeTruthy()
        expect(s.verse).toMatch(/^\d+\.\d/)
      }
      expect(STONES[id].stone && AILMENTS[id].verse).toBeTruthy()
    }
    expect(LORD_PERIOD).toHaveLength(12)
  })
})

describe("the reports", () => {
  it("are all described, and each has the promised frame", () => {
    expect(REPORTS.map((r) => r.id)).toEqual([...REPORT_KINDS])
    for (const kind of REPORT_KINDS) {
      const ids = buildDoc([kind], DATA[0]).chapters.map((c) => c.id)
      expect(ids[0], kind).toBe("summary")
      expect(ids.slice(-2), kind).toEqual(["advice", "method"])
      expect(new Set(ids).size, kind).toBe(ids.length)
      expect(ids.length, kind).toBeGreaterThan(4)
    }
  })
  it("say only what the fonts can write, and never print a hole", () => {
    for (const [i, data] of DATA.entries())
      for (const kind of REPORT_KINDS) {
        const text = JSON.stringify(buildDoc([kind], data)).replaceAll("आशा", "").replaceAll("\u2212", "-")
        expect(plain(text), `${kind} ${i}`).toBe(text)
        expect(text, `${kind} ${i}`).not.toMatch(/undefined|NaN|\[object|Invalid Date/)
      }
  })
  it("predict no death, illness or childlessness, and promise nothing", () => {
    const text = DATA.map((d) => JSON.stringify(blocks(buildDoc(REPORT_KINDS.filter((k) => k !== "match"), d)).filter((b) => b.type === "reading"))).join(" ")
    expect(text).not.toMatch(/\b(will die|death|dies|childless|widow|barren|guarantee|cure[sd]?|incurable|suicide)\b/i)
  })
  it("rest on the chart they are given", () => {
    for (const data of DATA) {
      const doc = buildDoc(["full"], data)
      const table = blocks(doc).find((b): b is Extract<Block, { type: "table" }> => b.type === "table" && b.head[0] === "Point")!
      for (const p of data.chart.planets) expect(table.rows.find((r) => r[0] === p.id)).toEqual(expect.arrayContaining([p.signName, p.nakshatra, String(p.house)]))
      for (const p of data.chart.planets) expect(readings(doc).some((r) => r.title.startsWith(`${p.id} in the `) && r.because?.includes(p.signName)), p.id).toBe(true)
      expect(readings(doc).filter((r) => r.title === "Sade Sati is running").length).toBe(data.transits!.sadeSati.active ? 1 : 0)
    }
    expect(buildDoc(["full"], DATA[0])).not.toEqual(buildDoc(["full"], { ...DATA[0], chart: DATA[1].chart }))
  })
  it("give each person of a match their own findings, whoever was chosen first", () => {
    const [a, b] = [PEOPLE[0], PEOPLE[1]]
    const pages = (d: ReportDoc) => blocks(d).filter((x) => x.type === "facts" && x.rows[0][0] === "Name").map((x) => JSON.stringify(x))
    const [first, turned] = [buildDoc(["match"], dataFor(a, b)), buildDoc(["match"], dataFor(b, a))]
    expect(pages(first)).toHaveLength(2)
    expect(pages(first)).toEqual(pages(turned))
    for (const p of [a, b]) expect(pages(first).find((x) => x.includes(p.name))).toContain(computeBirthChart(p).ascendant.signName)
    expect(first.chapters.filter((c) => c.id !== "summary").map((c) => c.title)).toEqual(turned.chapters.filter((c) => c.id !== "summary").map((c) => c.title))
  })
  it("join several kinds without repeating a chapter", () => {
    const doc = buildDoc(["career", "wealth", "gemstone"], DATA[0])
    const ids = doc.chapters.map((c) => c.id)
    expect(doc.title).toBe("Combined Report")
    expect(ids.filter((x) => x === "birth")).toHaveLength(1)
    expect(ids).toEqual(expect.arrayContaining(["career", "wealth", "gems", "strengths", "bindus", "dashas"]))
  })
})

describe("the PDF", () => {
  const out = process.env.REPORTS_OUT
  it.each<[ReportKind[]]>([...REPORT_KINDS.map((k): [ReportKind[]] => [[k]]), [["career", "wealth", "health"]]])("of %s can be opened, with linked contents and bookmarks", { timeout: 60_000 }, async (kinds) => {
    for (const [i, data] of DATA.entries()) {
      if (i && !kinds.includes("full") && !(out && i === 2)) continue
      const doc = buildDoc(kinds, data)
      const steps: number[] = []
      const bytes = await drawReport(doc, ASSETS, (s) => void steps.push(s))
      if (out) (mkdirSync(out, { recursive: true }), writeFileSync(`${out}/${kinds.join("-")}-${i}.pdf`, bytes))
      expect(steps.at(-1)).toBe(1)
      expect([...steps].sort((a, b) => a - b)).toEqual(steps)
      const pdf = await PDFDocument.load(bytes)
      const count = pdf.getPageCount()
      expect(count).toBeGreaterThan(6)
      expect(count).toBeLessThan(110)
      const read = await open(bytes)
      const checks: number[] = []
      expect(await faultsOf(read, { size: bytes.length, pages: count, chapters: doc.chapters.length }, (s) => void checks.push(s))).toEqual([])
      expect(checks.at(-1)).toBe(1)
      // The summary keeps its promise of one page.
      const starts = await Promise.all((await read.getOutline()).map(async (o) => (await read.getPageIndex((o.dest as [never])[0])) + 1))
      expect(starts[1] - starts[0]).toBeLessThanOrEqual(1)
      expect(bytes.length).toBeLessThan(kinds.includes("full") ? 700_000 : 450_000)
      await read.loadingTask.destroy()
    }
  })
  it("needs only files that are part of a release", async () => {
    const asked: string[] = []
    vi.stubGlobal("fetch", async (url: string) => (asked.push(`public${url}`), new Response("x")))
    await loadReportAssets("आशा আশা ఆశ ஆஷா").finally(() => vi.unstubAllGlobals())
    expect(asked).toHaveLength(9)
    // PDFs and public/Report are ignored by git: such a file works on this computer and is missing on the site.
    expect(execFileSync("git", ["ls-files", "--", ...asked], { encoding: "utf8" }).trim().split("\n").sort()).toEqual([...asked].sort())
  })
  it("starts with the Kalyan cover, its picture untouched", async () => {
    const bytes = await drawReport(buildDoc(["career"], DATA[0]), ASSETS)
    const picture = async (b: Uint8Array) => {
      const pdf = await PDFDocument.load(b)
      return pdf.context.enumerateIndirectObjects().flatMap(([, o]) => (o instanceof PDFRawStream && o.dict.get(PDFName.of("Width"))?.toString() === "1240" ? [Buffer.from(o.contents).toString("base64")] : []))
    }
    expect(await picture(bytes)).toEqual([Buffer.from(ASSETS.cover).toString("base64")])
    const pdf = await open(bytes)
    expect((await (await pdf.getPage(1)).getTextContent()).items).toEqual([])
    await pdf.loadingTask.destroy()
  })
  it("notices a report with a wrong number, a dead link or a size out of bounds", async () => {
    const doc = buildDoc(["loshu"], DATA[0])
    const bytes = await drawReport(doc, ASSETS)
    const broken = await PDFDocument.load(bytes)
    const pages = broken.getPageCount()
    broken.removePage(pages - 1)
    const pdf = await open(await broken.save())
    const faults = await faultsOf(pdf, { size: MAX_BYTES + 1, pages, chapters: doc.chapters.length })
    expect(faults).toEqual(expect.arrayContaining(["file size", "page count"]))
    expect(faults.some((f) => f.startsWith("bookmark") || f.startsWith("link"))).toBe(true)
    await pdf.loadingTask.destroy()
  })
  it("writes names in Indian scripts, and leaves out what it can't write", async () => {
    const draw = async (scripts: ReportAssets["scripts"]) => {
      const pdf = await open(await drawReport(buildDoc(["career"], DATA[2]), { ...ASSETS, scripts }))
      const text = (await (await pdf.getPage(5)).getTextContent()).items.map((i) => ("str" in i ? i.str : "")).join("|")
      await pdf.loadingTask.destroy()
      return text
    }
    expect(await draw(ASSETS.scripts)).toContain("Prepared for")
    expect(await draw({})).not.toMatch(/Prepared for|\?/)
  })
})
