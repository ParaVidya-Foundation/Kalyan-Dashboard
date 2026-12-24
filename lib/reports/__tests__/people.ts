import { readFileSync } from "node:fs"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { computeBirthChart } from "@/lib/astro/chart"
import { compatibility } from "@/lib/astro/compatibility"
import { ashtakoota } from "@/lib/astro/matching"
import { computePredictions } from "@/lib/astro/prediction/engine"
import { computeTransits, computeVarshaphala } from "@/lib/astro/predictive"
import type { BirthInput } from "@/lib/astro/types"
import { BUILT_IN } from "@/lib/numerology/content"
import { buildReport } from "@/lib/numerology/report"
import type { MatchResponse } from "@/lib/services/matching-service"
import type { ReportData } from "../build"
import { isTurned } from "../catalog"
import type { ReportAssets } from "../pdf"

/** All people here are made up. */
export const NOW = new Date("2026-12-24T06:00:00Z")
export const PUNE = { name: "Pune, Maharashtra, India", latitude: 18.5204, longitude: 73.8567, timezone: "Asia/Kolkata" }
export const person = (name: string, date: string, time: string, over: Partial<BirthInput> = {}): BirthInput => ({ name, gender: "female", date, time, place: PUNE, ...over }) as BirthInput
export const PEOPLE = [
  person("Example Person", "1988-06-23", "14:20"),
  person("Second Example", "1971-11-02", "04:05", { gender: "male" }),
  person("आशा", "2003-02-14", "21:47", { place: { name: "Tromsø", latitude: 69.6496, longitude: 18.956, timezone: "Europe/Oslo" } }),
  person("Old Example", "1932-01-30", "11:11"),
]
export function dataFor(input: BirthInput, other = PEOPLE[1]): ReportData {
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
export const DATA = PEOPLE.map((p) => dataFor(p))
export const file = (name: string) => new Uint8Array(readFileSync(`public/${name}`))
export const ASSETS: ReportAssets = { body: file("fonts/report/inter-regular.ttf"), bold: file("fonts/report/inter-semibold.ttf"), serif: file("fonts/report/lora-semibold.ttf"), logo: file("fonts/report/logo-small.png"), cover: file("images/report-cover.jpg"), scripts: { devanagari: file("fonts/report/noto-devanagari.ttf") } }
export const open = (bytes: Uint8Array) => getDocument({ data: bytes.slice(), verbosity: 0 }).promise
