import { describe, expect, it } from "vitest"
import { ChartInputError as ChartInputErrorFromChart, computeBirthChart, ENGINE_VERSION as VersionFromChart } from "../chart"
import { canonicalChartKey, chartId } from "../chart-id"
import { AstroError, ChartInputError } from "../errors"
import { DEFAULT_CHART_OPTIONS, resolveChartOptions } from "../options"
import type { BirthInput } from "../types"
import { ENGINE_VERSION } from "../version"

const base: BirthInput = {
  name: "Test",
  gender: "other",
  date: "1990-06-15",
  time: "09:50",
  place: { name: "Mumbai", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" },
}

describe("options", () => {
  it("fills every default explicitly", () => {
    expect(resolveChartOptions()).toEqual({ ayanamsa: "lahiri", nodeType: "mean", sunrise: "upper-limb-refracted", dashaYear: "julian" })
    expect(resolveChartOptions({ nodeType: "true" })).toEqual({ ayanamsa: "lahiri", nodeType: "true", sunrise: "upper-limb-refracted", dashaYear: "julian" })
    expect(Object.isFrozen(DEFAULT_CHART_OPTIONS)).toBe(true)
  })

  it("is what the chart records in meta", () => {
    const c = computeBirthChart(base)
    expect({ ayanamsa: c.meta.ayanamsa, nodeType: c.meta.nodeType, sunrise: c.meta.sunrise, dashaYear: c.meta.dashaYear }).toEqual(resolveChartOptions())
  })
})

describe("chartId", () => {
  it("is stable and ignores presentation fields", () => {
    const renamed: BirthInput = { ...base, name: "Someone else", gender: "female", place: { ...base.place, name: "Bombay", country: "IN" } }
    expect(chartId(renamed)).toBe(chartId(base))
    expect(chartId(base)).toMatch(/^[0-9a-f]{28}$/)
  })

  it("treats explicit defaults and equivalent time spellings as equal", () => {
    expect(chartId(base, { ayanamsa: "lahiri", nodeType: "mean" })).toBe(chartId(base))
    expect(chartId({ ...base, time: "9:50:00" })).toBe(chartId(base))
  })

  it("changes with anything that changes the calculation", () => {
    const id = chartId(base)
    expect(chartId({ ...base, time: "09:51" })).not.toBe(id)
    expect(chartId({ ...base, date: "1990-06-16" })).not.toBe(id)
    expect(chartId({ ...base, place: { ...base.place, latitude: 19.077 } })).not.toBe(id)
    expect(chartId({ ...base, place: { ...base.place, timezone: "Asia/Dubai" } })).not.toBe(id)
    expect(chartId({ ...base, utcOffsetMinutes: 330 })).not.toBe(id)
    expect(chartId(base, { ayanamsa: "raman" })).not.toBe(id)
    expect(chartId(base, { nodeType: "true" })).not.toBe(id)
  })

  it("includes the engine version", () => {
    expect(JSON.parse(canonicalChartKey(base))[0]).toBe(ENGINE_VERSION)
  })
})

describe("errors", () => {
  it("chart.ts re-exports the shared error class and version", () => {
    expect(ChartInputErrorFromChart).toBe(ChartInputError)
    expect(VersionFromChart).toBe(ENGINE_VERSION)
  })

  it("invalid input throws ChartInputError with a stable code", () => {
    let caught: unknown
    try {
      computeBirthChart({ ...base, date: "1990-02-30" })
    } catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(ChartInputError)
    expect(caught).toBeInstanceOf(AstroError)
    expect((caught as AstroError).code).toBe("invalid_input")
  })

  it("rejects out-of-range coordinates and years", () => {
    expect(() => computeBirthChart({ ...base, place: { ...base.place, latitude: 91 } })).toThrow(ChartInputError)
    expect(() => computeBirthChart({ ...base, date: "1799-12-31" })).toThrow(ChartInputError)
  })
})
