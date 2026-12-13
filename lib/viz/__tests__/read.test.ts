import { describe, expect, it } from "vitest"
import { computeBirthChart } from "@/lib/astro/chart"
import { PLANET_IDS } from "@/lib/astro/constants"
import { VARGA_DIVISIONS, vargaSign } from "@/lib/astro/varga"
import { comparePlacements, extremes, houseIn, moonPhase, periodPlanet, placementOf, positionIn, savTone, shadbalaRanking, shadbalaTone, signDignity, spreadAngles } from "../read"

// A made-up birth.
const chart = computeBirthChart({ name: "Test", gender: "female", date: "1991-03-17", time: "06:20", place: { name: "Pune", latitude: 18.52, longitude: 73.86, timezone: "Asia/Kolkata" } })

describe("placements are the engine's own", () => {
  it("reads every division unchanged", () => {
    for (const d of VARGA_DIVISIONS) {
      const p = placementOf(chart, d)!
      expect(p.ascendant).toBe(vargaSign(chart.ascendant.longitude, d))
      for (const x of chart.planets) expect(p.signs[x.id]).toBe(vargaSign(x.longitude, d))
    }
  })

  it("gives the same houses as the birth chart, and null for a division the chart lacks", () => {
    const p = placementOf(chart, 1)!
    for (const x of chart.planets) expect(houseIn(p, x.sign)).toBe(x.house)
    expect(placementOf({ ...chart, vargas: {} }, 9)).toBeNull()
  })

  it("compares a chart with itself as identical", () => {
    const p = placementOf(chart, 1)!
    const rows = comparePlacements(p, p)
    expect(rows).toHaveLength(10)
    expect(rows.every((r) => r.sameSign && r.sameHouse)).toBe(true)
  })

  it("marks only the points whose sign agrees", () => {
    const a = placementOf(chart, 1)!
    const b = placementOf(chart, 9)!
    for (const r of comparePlacements(a, b)) if (r.id !== "Ascendant") expect(r.sameSign).toBe(a.signs[r.id] === b.signs[r.id])
  })
})

describe("bands", () => {
  it("uses the stated Ashtakavarga and Shadbala lines", () => {
    expect([24, 25, 27, 28].map(savTone)).toEqual(["weak", "mid", "mid", "good"])
    expect([0.999, 1].map(shadbalaTone)).toEqual(["weak", "good"])
  })

  it("ranks Shadbala by share of the minimum, and copes with charts saved without it", () => {
    const r = shadbalaRanking(chart)!
    expect(r).toHaveLength(7)
    for (let i = 1; i < r.length; i++) expect(r[i - 1].ratio).toBeGreaterThanOrEqual(r[i].ratio)
    expect(shadbalaRanking({ ...chart, strength: undefined })).toBeNull()
  })

  it("keeps ties", () => {
    expect(extremes([3, 9, 9, 1, 1])).toEqual({ max: 9, maxAt: [1, 2], min: 1, minAt: [3, 4] })
  })
})

describe("signDignity", () => {
  it("knows exaltation, debilitation, own signs and friendship", () => {
    expect(signDignity("Sun", 0)).toBe("exalted")
    expect(signDignity("Sun", 6)).toBe("debilitated")
    expect(signDignity("Sun", 4)).toBe("own")
    expect(signDignity("Sun", 3)).toBe("friend")
    expect(signDignity("Sun", 9)).toBe("enemy")
    expect(signDignity("Mercury", 5)).toBe("own")
    expect(signDignity("Rahu", 0)).toBeNull()
  })
})

describe("moonPhase", () => {
  const at = (sun: number, moon: number) => moonPhase({ planets: [{ id: "Sun", longitude: sun }, { id: "Moon", longitude: moon }] } as never)
  it("is dark at new Moon, full at 180° and half at the quarters", () => {
    expect(at(10, 10).lit).toBeCloseTo(0)
    expect(at(10, 190).lit).toBeCloseTo(1)
    expect(at(350, 80)).toMatchObject({ angle: 90, waxing: true })
    expect(at(10, 280).waxing).toBe(false)
  })
  it("agrees with the tithi", () => {
    expect(Math.floor(moonPhase(chart).angle / 12)).toBe(chart.panchang.tithi.index - 1)
  })
})

describe("dasha timeline helpers", () => {
  const p = chart.dashas.vimshottari.periods
  it("places an instant inside the list only", () => {
    expect(positionIn(p, Date.parse(p[0].start))).toBe(0)
    expect(positionIn(p, Date.parse(p[0].start) - 1)).toBeNull()
    expect(positionIn(p, Date.parse(p[p.length - 1].end))).toBeNull()
    expect(positionIn([], 0)).toBeNull()
  })
  it("finds a planet for every system", () => {
    for (const list of [p, chart.dashas.yogini.periods, chart.dashas.chara.periods]) for (const x of list) expect(PLANET_IDS).toContain(periodPlanet(x))
    expect(periodPlanet({ lord: "Aries" })).toBe("Mars")
  })
})

describe("spreadAngles", () => {
  const gaps = (a: number[]) => {
    const s = [...a].sort((x, y) => x - y)
    return s.map((v, i) => (i ? v - s[i - 1] : v + 360 - s[s.length - 1]))
  }
  it("separates crowded labels, across 0° too, and keeps the order", () => {
    for (const input of [[10, 10.5, 11, 12, 200], [359, 0, 1, 2], [5, 5, 5, 5, 5, 5, 5, 5, 5]]) {
      const out = spreadAngles(input, 11)
      expect(Math.min(...gaps(out))).toBeGreaterThan(10.8)
    }
  })
  it("leaves labels that already have room where they are", () => {
    expect(spreadAngles([10, 60, 300], 11)).toEqual([10, 60, 300])
  })
})
