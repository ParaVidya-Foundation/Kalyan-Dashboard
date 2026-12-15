/** Made-up births (no real person) used to prove two things: calculations don't change, and every sentence the engine writes can be translated. */
import { answerAboutChart, suggestionsFor } from "@/lib/astro/chart-reading"
import { SUGGESTED_QUESTIONS } from "@/lib/astro/assistant"
import { computeBirthChart } from "@/lib/astro/chart"
import { compatibility } from "@/lib/astro/compatibility"
import { computeDay } from "@/lib/astro/day"
import { gradeDay } from "@/lib/astro/muhurta"
import { matchChecks } from "@/lib/astro/match-checks"
import { ashtakoota } from "@/lib/astro/matching"
import { computeTransits, computeVarshaphala } from "@/lib/astro/predictive"
import { computePredictions } from "@/lib/astro/prediction/engine"
import type { BirthChart, BirthInput } from "@/lib/astro/types"
import { VARGA_NAMES } from "@/lib/astro/varga"

const PLACES = [
  { name: "New Delhi, India", latitude: 28.61, longitude: 77.21, timezone: "Asia/Kolkata" },
  { name: "Chennai, India", latitude: 13.08, longitude: 80.27, timezone: "Asia/Kolkata" },
  { name: "London, UK", latitude: 51.51, longitude: -0.13, timezone: "Europe/London" },
  { name: "Sydney, Australia", latitude: -33.87, longitude: 151.21, timezone: "Australia/Sydney" },
]

export const NOW = new Date("2026-06-15T06:30:00Z")

export function births(n: number): BirthInput[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(1950 + ((i * 7) % 60), (i * 5) % 12, 1 + ((i * 11) % 28), (i * 13) % 24, (i * 17) % 60))
    return { name: `Testperson${i}`, gender: i % 2 ? "female" : "male", date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16), place: PLACES[i % PLACES.length] } as BirthInput
  })
}

const QUESTIONS = [
  ...SUGGESTED_QUESTIONS,
  "Explain this chart", "Where is Rahu?", "Where is the Moon?", "Where is Venus?", "Where is Mars?", "my 13th house", "my 10th house", "my 2nd house", "my sun sign", "my moon sign", "my nakshatra", "my panchang", "shadbala", "what is antardasha",
  "what is a nakshatra", "what is navamsa", "what are divisional charts", "what is ashtakavarga", "what is shadbala", "what is manglik", "what is a yoga", "what is sade sati", "what is panchang", "what is arudha", "what is retrograde", "what is combust", "lord of 7th house", "hello", "blah blah",
  "What about my siblings?", "What about my parents?", "Will I own a vehicle?", "What about my spiritual path?", "How is my health?", "What about children?", "Will I own property?", "Will I build wealth?",
]

export function chartOutputs(chart: BirthChart, questions: readonly string[] = QUESTIONS) {
  const answers = questions.map((q) => answerAboutChart(q, chart, null, NOW))
  const divisions = Object.keys(VARGA_NAMES).map(Number)
  const vargaAnswers = divisions.flatMap((d) => [...suggestionsFor(d), "my 7th house", "Where is Saturn?", "What is my lagna?"].map((q) => answerAboutChart(q, chart, d, NOW)))
  return {
    chart,
    transits: computeTransits(chart, NOW),
    varsha: computeVarshaphala(chart, 2012),
    predictions: computePredictions(chart, { from: NOW, to: new Date("2046-06-15T06:30:00Z") }),
    answers,
    vargaAnswers,
  }
}

export function matchOutputs(boy: BirthChart, girl: BirthChart) {
  const moon = (c: BirthChart) => ({ moonLon: c.planets.find((p) => p.id === "Moon")!.longitude })
  const match = ashtakoota(moon(boy), moon(girl))
  return { match, checks: matchChecks(boy, girl), analysis: compatibility(boy, girl, match) }
}

export function dayOutputs(i: number) {
  const day = computeDay(new Date(Date.UTC(2026, i % 12, 1 + ((i * 9) % 28))).toISOString().slice(0, 10), PLACES[i % PLACES.length])
  return { day, plain: gradeDay(day), personal: gradeDay(day, { nakshatra: (i * 5) % 27, moonSign: (i * 7) % 12 }) }
}

export const chartsOf = (n: number) => births(n).map((b) => computeBirthChart(b))
export { QUESTIONS }

/** Every English text the engine wrote for the made-up births above. */
export function engineTexts(n: number): string[] {
  const seen = new Set<string>()
  const walk = (v: unknown, key = "") => {
    if (typeof v === "string") {
      const internal = /^\d{4}-\d\d-\d\d|^[a-z]+(-[a-z]+)*$|^\/|^Testperson\d+$/.test(v) || /^(timezone|engine|id|ruleId|href|country)$/.test(key)
      if (/[A-Za-z]{2}/.test(v) && !internal && !PLACES.some((p) => p.name === v)) seen.add(v)
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, key))
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k)
  }
  const charts = chartsOf(n)
  charts.forEach((c) => walk(chartOutputs(c)))
  charts.forEach((b, i) => [1, 7, 13].forEach((d) => walk(matchOutputs(b, charts[(i + d) % n]))))
  for (let i = 0; i < 30; i++) walk(dayOutputs(i))
  return Array.from(seen)
}
