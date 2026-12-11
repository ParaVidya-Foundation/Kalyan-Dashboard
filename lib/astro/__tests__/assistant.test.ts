/** Chart assistant: every fact in an answer must come from the chart it was given. */
import { describe, expect, it } from "vitest"
import { answerQuestion, SUGGESTED_QUESTIONS } from "../assistant"
import { computeBirthChart } from "../chart"
import { SIGNS } from "../constants"
import { activePeriods } from "../dasha"
import type { BirthInput } from "../types"

const chart = computeBirthChart({
  name: "Assistant",
  gender: "male",
  date: "1990-06-15",
  time: "09:50:00",
  place: { name: "Mumbai", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" },
} as BirthInput)
const text = (q: string, now?: Date) => answerQuestion(q, chart, now).lines.join(" ")
const planet = (id: string) => chart.planets.find((p) => p.id === id)!

describe("chart assistant", () => {
  it("Lagna and its lord", () => {
    const t = text("What is my lagna?")
    expect(t).toContain(`Your Lagna is ${chart.ascendant.signName}`)
    const lord = SIGNS[chart.ascendant.sign].lord
    expect(t).toContain(`${lord} is in ${planet(lord).signName}`)
  })
  it("defines a term when asked without 'my'", () => {
    expect(text("What is lagna?")).toMatch(/rising on the eastern horizon/)
    expect(text("What are special lagnas?")).toMatch(/does not calculate special lagnas/)
  })
  it("Moon sign, Sun sign and nakshatra are not mistaken for planet questions", () => {
    expect(text("what is my moon sign")).toContain(`Your Moon sign (rashi) is ${planet("Moon").signName}`)
    expect(text("my sun sign?")).toContain(`Sun sign is ${planet("Sun").signName}`)
    expect(text("what is my nakshatra")).toContain(`birth nakshatra is ${planet("Moon").nakshatra}`)
  })
  it("running dasha matches activePeriods", () => {
    const now = new Date("2026-12-11T00:00:00Z")
    const [md, ad] = activePeriods(chart.dashas.vimshottari.periods, now)
    const t = text("Which dasha am I running?", now)
    expect(t).toContain(`${md.lord} mahadasha`)
    expect(t).toContain(`antardasha is ${ad.lord}`)
  })
  it("planet, house and house-lord questions", () => {
    const s = planet("Saturn")
    expect(text("Where is Saturn?")).toContain(`Saturn is in ${s.signName}`)
    expect(text("Where is Saturn?")).toContain(`${s.house}`)
    const h7 = chart.houses[6]
    expect(text("Tell me about my 7th house")).toContain(`Your 7th house is ${h7.signName}. Its lord ${h7.lord}`)
    expect(text("who is my 7th lord")).toContain(`is ${h7.lord}`)
  })
  it("yogas and manglik reflect the chart", () => {
    const present = chart.yogas.filter((y) => y.present && y.category !== "dosha")
    const t = text("Which yogas are present?")
    for (const y of present.slice(0, 8)) expect(t).toContain(y.name)
    expect(text("Am I manglik?")).toMatch(chart.manglik.fromLagna || chart.manglik.fromMoon || chart.manglik.fromVenus ? /^Yes/ : /^No/)
  })
  it("every suggestion gets a matched answer, and no chart asks for one", () => {
    for (const q of SUGGESTED_QUESTIONS) expect(text(q), q).not.toMatch(/could not match/)
    expect(answerQuestion("Where is Saturn?", null).links?.[0].href).toBe("/")
  })
})
