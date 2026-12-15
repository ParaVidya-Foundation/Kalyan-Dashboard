import { createHash } from "node:crypto"
import { describe, expect, it } from "vitest"
import { chartsOf, chartOutputs, dayOutputs, matchOutputs } from "./corpus"

/** Outputs of the calculation modules, hashed before localization was added (2026-12-14). `generatedAt` is the clock, so it's left out. */
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v, (k, x) => (k === "generatedAt" ? undefined : x))).digest("hex").slice(0, 16)

describe("localization never changes a calculation", () => {
  const charts = chartsOf(10)
  it("charts, dashas, transits, varshaphala, predictions and chat answers", () => {
    expect(charts.map((c) => hash(chartOutputs(c)))).toMatchSnapshot()
  })
  it("matchmaking", () => {
    expect(charts.slice(1).map((g, i) => hash(matchOutputs(charts[i], g)))).toMatchSnapshot()
  })
  it("panchang and muhurta", () => {
    expect(Array.from({ length: 24 }, (_, i) => hash(dayOutputs(i)))).toMatchSnapshot()
  })
})
