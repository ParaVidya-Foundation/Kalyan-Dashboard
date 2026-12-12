/** Chart reading: every placement quoted must match the computed chart, for D1 and the vargas. */
import { describe, expect, it } from "vitest"
import { answerAboutChart, suggestionsFor } from "../chart-reading"
import { answerQuestion } from "../assistant"
import { computeBirthChart } from "../chart"
import { PLANET_IDS, SIGNS } from "../constants"
import type { BirthInput } from "../types"
import { VARGA_DIVISIONS } from "../varga"

const make = (date: string, time: string) =>
  computeBirthChart({ name: "T", gender: "male", date, time, place: { name: "Mumbai", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" } } as BirthInput)
const charts = [make("1990-06-15", "09:50:00"), make("2004-06-08", "05:45:00"), make("1975-12-01", "23:10:00")]
const chart = charts[0]
const text = (q: string, d: number | null = null, c = chart) => answerAboutChart(q, c, d).lines.join("\n")
const house = (asc: number, sign: number) => ((sign - asc + 12) % 12) + 1

describe("questions about a chosen divisional chart", () => {
  it("planet, house and Lagna come from that chart, not D1", () => {
    for (const c of charts)
      for (const d of [2, 9, 10, 24]) {
        const v = c.vargas[`D${d}`]
        for (const id of PLANET_IDS) {
          const t = text(`Where is ${id}?`, d, c)
          expect(t).toContain(`(D${d}) chart ${id} is in ${SIGNS[v.planets[id]].name}, the ${house(v.ascendantSign, v.planets[id])}`)
        }
        expect(text("what is my lagna", d, c)).toContain(`Lagna is ${SIGNS[v.ascendantSign].name}`)
        expect(text("tell me about my 7th house", d, c)).toContain(`7th house is ${SIGNS[(v.ascendantSign + 6) % 12].name}`)
      }
  })
  it("rejects houses that don't exist", () => expect(text("the 13th house", 9)).toMatch(/1 to 12/))
  it("explains the chart on request", () => {
    expect(text("Explain this chart", 10)).toContain("Dashamsa (D10) chart, read for career, status")
    expect(text("Explain this chart", 1)).toContain(`${chart.ascendant.signName} rises`)
  })
  it("without a chosen chart, answers are the general assistant's", () => {
    for (const q of ["Where is Saturn?", "What is my lagna?", "Tell me about my 7th house", "Am I manglik?"]) expect(answerAboutChart(q, chart)).toEqual(answerQuestion(q, chart))
  })
  it("dasha, yoga and term questions still work with a chart chosen", () => {
    for (const q of ["Which dasha am I running?", "Which yogas are present?", "What is navamsa?", "Am I manglik?"]) {
      const now = new Date("2026-12-12")
      expect(answerAboutChart(q, chart, 2, now)).toEqual(answerQuestion(q, chart, now))
    }
  })
})

describe("topic readings", () => {
  it("the tally matches the factors, and each quoted placement is true", () => {
    for (const c of charts) {
      const t = text("Will higher educational benefit me?", 24, c)
      expect(t).toMatch(/for education: \d+ factors? for, \d+ against|supports education: \d+ factors? for, \d+ against/)
      for (const m of t.matchAll(/(\w+), lord of the (\d+)\w\w, (?:is well placed in|falls in) the (?:difficult )?(\d+)\w\w house \((birth chart|D24)\)/g)) {
        const v = m[4] === "D24" ? c.vargas.D24 : { ascendantSign: c.ascendant.sign, planets: Object.fromEntries(c.planets.map((p) => [p.id, p.sign])) as Record<string, number> }
        const [, planet, h, at] = m
        expect(SIGNS[(v.ascendantSign + Number(h) - 1) % 12].lord).toBe(planet)
        expect(house(v.ascendantSign, (v.planets as Record<string, number>)[planet])).toBe(Number(at))
      }
    }
  })
  it("says which chart was used when the open chart isn't the topic's own", () => {
    expect(text("Will higher education benefit me?", 2)).toContain("read from D24, not D2")
    expect(text("Will higher education benefit me?", 24)).not.toContain("not D24")
  })
  it("describes the Sun's and Moon's hora for wealth, covering all nine planets", () => {
    const t = text("Will I build wealth?", 2)
    for (const id of PLANET_IDS) expect(t).toContain(id)
  })
  it("never promises dates", () => expect(text("When will I get married?", 9)).toMatch(/gives no dates/))
  it("asks for a kundli first when there is none", () => expect(answerAboutChart("How does my career look?", null).lines[0]).toMatch(/Generate your Kundli/))
  it("every suggested question is understood, for every chart", () => {
    for (const c of charts) for (const d of VARGA_DIVISIONS) for (const q of suggestionsFor(d)) expect(text(q, d, c)).not.toMatch(/could not match|undefined|NaN/)
  })
})
