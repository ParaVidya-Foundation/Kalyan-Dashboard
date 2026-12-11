/**
 * Characterization (regression) tests. They record the engine's CURRENT output for a
 * fixed set of births so that any later change to a calculation shows up as a
 * reviewable diff in `__snapshots__/regression/*.json`.
 *
 * These snapshots are not a claim of correctness: known issues are listed in
 * docs/astro-conventions.md. When a change is intended, review the diff, then update
 * with `pnpm test -- -u` and note it in docs/astro-progress.md.
 */
import { describe, expect, it } from "vitest"
import { computeBirthChart } from "../chart"
import { ashtakoota } from "../matching"
import { computeTransits, computeVarshaphala } from "../predictive"
import type { BirthChart, BirthInput } from "../types"

/** Round floats so snapshots ignore last-digit noise but still catch real changes (1e-9). */
function stable<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (key, v) => {
      if (key === "generatedAt") return undefined
      return typeof v === "number" && !Number.isInteger(v) ? Number(v.toFixed(9)) : v
    }),
  )
}

const place = (name: string, latitude: number, longitude: number, timezone: string) => ({ name, latitude, longitude, timezone })

const BIRTHS: Record<string, BirthInput> = {
  // Well-known chart, historical IST, Taurus lagna.
  "delhi-1947": { name: "Delhi 1947", gender: "other", date: "1947-08-15", time: "00:00", place: place("New Delhi", 28.6139, 77.209, "Asia/Kolkata") },
  // Ordinary modern birth.
  "mumbai-1990": { name: "Mumbai 1990", gender: "female", date: "1990-06-15", time: "09:50", place: place("Mumbai", 19.076, 72.8777, "Asia/Kolkata") },
  // Recent date, northern India.
  "ayodhya-2024": { name: "Ayodhya 2024", gender: "male", date: "2024-01-22", time: "12:30", place: place("Ayodhya", 26.7922, 82.1998, "Asia/Kolkata") },
  // High latitude (Arctic circle): ascendant geometry edge.
  "tromso-1985": { name: "Tromso 1985", gender: "other", date: "1985-12-21", time: "10:00", place: place("Tromso", 69.6492, 18.9553, "Europe/Oslo") },
  // DST overlap: 01:30 happens twice; the engine picks the earlier instant.
  "newyork-2021-dst": { name: "New York 2021", gender: "other", date: "2021-11-07", time: "01:30", place: place("New York", 40.7128, -74.006, "America/New_York") },
}

const charts: Record<string, BirthChart> = Object.fromEntries(Object.entries(BIRTHS).map(([k, input]) => [k, computeBirthChart(input)]))

describe("regression: full birth charts", () => {
  for (const key of Object.keys(BIRTHS)) {
    it(key, async () => {
      await expect(JSON.stringify(stable(charts[key]), null, 1)).toMatchFileSnapshot(`./__snapshots__/regression/chart-${key}.json`)
    })
  }

  it("is deterministic apart from generatedAt", () => {
    const again = computeBirthChart(BIRTHS["mumbai-1990"])
    expect(stable(again)).toEqual(stable(charts["mumbai-1990"]))
  })

  it("non-default options (Raman ayanamsa, true node)", async () => {
    const c = computeBirthChart(BIRTHS["mumbai-1990"], { ayanamsa: "raman", nodeType: "true" })
    const subset = { meta: c.meta, ascendant: c.ascendant, planets: c.planets }
    await expect(JSON.stringify(stable(subset), null, 1)).toMatchFileSnapshot("./__snapshots__/regression/chart-mumbai-1990-raman-true.json")
  })
})

describe("regression: predictive and matching", () => {
  it("transits at a fixed instant", async () => {
    const t = computeTransits(charts["mumbai-1990"], new Date("2026-01-01T00:00:00Z"))
    await expect(JSON.stringify(stable(t), null, 1)).toMatchFileSnapshot("./__snapshots__/regression/transits-mumbai-1990-2026.json")
  })

  it("varshaphala 2025", async () => {
    const v = computeVarshaphala(charts["delhi-1947"], 2025)
    const subset = {
      year: v.year,
      age: v.age,
      pravesh: v.pravesh,
      praveshLocal: v.praveshLocal,
      ascendant: v.chart.ascendant,
      planets: v.chart.planets,
      muntha: v.muntha,
      muddaDasha: v.muddaDasha,
    }
    await expect(JSON.stringify(stable(subset), null, 1)).toMatchFileSnapshot("./__snapshots__/regression/varshaphala-delhi-1947-2025.json")
  })

  it("ashtakoota for a fixed pair", async () => {
    const moon = (c: BirthChart) => c.planets.find((p) => p.id === "Moon")!.longitude
    const m = ashtakoota({ moonLon: moon(charts["ayodhya-2024"]) }, { moonLon: moon(charts["mumbai-1990"]) })
    await expect(JSON.stringify(stable(m), null, 1)).toMatchFileSnapshot("./__snapshots__/regression/match-ayodhya-mumbai.json")
  })
})
