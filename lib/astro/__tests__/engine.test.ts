import { describe, expect, it } from "vitest"
import { BAV_TABLE, computeAshtakavarga } from "../ashtakavarga"
import { computeBirthChart } from "../chart"
import { NAKSHATRAS, PLANET_IDS, VIMSHOTTARI_YEARS } from "../constants"
import { activePeriods, charaDashaYears, vimshottariDasha, withPratyantardashas } from "../dasha"
import { angles, makeContext, planetPosition } from "../ephemeris"
import { ashtakoota, YONI_SCORE } from "../matching"
import { angleDiff } from "../math"
import { computeVarshaphala } from "../predictive"
import { tzOffsetMinutes, zonedTimeToUtc } from "../time"
import { vargaSign } from "../varga"
import SWISS from "./fixtures/ephemeris-swiss-ephemeris.json"

const arcsec = (a: number, b: number) => Math.abs(angleDiff(a, b)) * 3600

describe(`ephemeris vs Swiss Ephemeris (${SWISS.source.split(" via")[0]})`, () => {
  for (const ref of SWISS.cases) {
    it(`matches at ${ref.input.utc}`, () => {
      const ctx = makeContext(new Date(ref.input.utc))
      expect(arcsec(ctx.trueAyanamsa, ref.expected.ayanamsa), "ayanamsa").toBeLessThan(SWISS.tolerance.ayanamsa_arcsec)
      for (const [id, lon] of Object.entries(ref.expected.planets)) {
        const mine = planetPosition(ctx, id as (typeof PLANET_IDS)[number], "mean").lon
        expect(arcsec(mine, lon), id).toBeLessThan(SWISS.tolerance.longitude_arcsec)
      }
      expect(arcsec(angles(ctx, ref.input.latitude, ref.input.longitude).ascendant, ref.expected.ascendant), "ascendant").toBeLessThan(
        SWISS.tolerance.ascendant_arcsec,
      )
    })
  }
})

describe("time zones", () => {
  it("handles India's +06:30 war time (1943)", () => {
    expect(tzOffsetMinutes("Asia/Kolkata", Date.UTC(1943, 5, 1))).toBe(390)
    expect(tzOffsetMinutes("Asia/Kolkata", Date.UTC(1990, 5, 1))).toBe(330)
  })
  it("converts IST wall time to UTC", () => {
    const { utc } = zonedTimeToUtc({ year: 1947, month: 8, day: 15, hour: 0, minute: 0 }, "Asia/Kolkata")
    expect(utc.toISOString()).toBe("1947-08-14T18:30:00.000Z")
  })
  it("resolves DST gaps forward and overlaps to the earlier instant", () => {
    const gap = zonedTimeToUtc({ year: 2021, month: 3, day: 14, hour: 2, minute: 30 }, "America/New_York")
    expect(gap.utc.toISOString()).toBe("2021-03-14T07:30:00.000Z")
    const overlap = zonedTimeToUtc({ year: 2021, month: 11, day: 7, hour: 1, minute: 30 }, "America/New_York")
    expect(overlap.utc.toISOString()).toBe("2021-11-07T05:30:00.000Z")
  })
})

describe("vargas", () => {
  it("navamsa follows movable/fixed/dual starting signs", () => {
    expect(vargaSign(0.5, 9)).toBe(0) // Aries → Aries
    expect(vargaSign(30.5, 9)).toBe(9) // Taurus → Capricorn
    expect(vargaSign(60.5, 9)).toBe(6) // Gemini → Libra
    expect(vargaSign(45, 9)).toBe(1) // 15° Taurus is vargottama
  })
  it("hora alternates Leo/Cancer", () => {
    expect(vargaSign(10, 2)).toBe(4)
    expect(vargaSign(20, 2)).toBe(3)
    expect(vargaSign(40, 2)).toBe(3)
    expect(vargaSign(50, 2)).toBe(4)
  })
  it("trimshamsa uses unequal parts", () => {
    expect(vargaSign(3, 30)).toBe(0)
    expect(vargaSign(12, 30)).toBe(8)
    expect(vargaSign(30 + 13, 30)).toBe(11)
  })
  it("D60 counts from the sign itself", () => {
    expect(vargaSign(0.6, 60)).toBe(1)
    expect(vargaSign(29.9, 60)).toBe(11)
  })
})

describe("ashtakavarga", () => {
  it("BAV totals follow Parashara (337 SAV)", () => {
    const totals = Object.fromEntries(Object.entries(BAV_TABLE).map(([p, rows]) => [p, Object.values(rows).reduce((s, r) => s + r.length, 0)]))
    expect(totals).toEqual({ Sun: 48, Moon: 49, Mars: 39, Mercury: 54, Jupiter: 56, Venus: 52, Saturn: 39 })
    const av = computeAshtakavarga({ Sun: 0, Moon: 3, Mars: 5, Mercury: 1, Jupiter: 8, Venus: 11, Saturn: 9, Lagna: 4 })
    expect(av.sav.reduce((a, b) => a + b, 0)).toBe(337)
  })
})

describe("dashas", () => {
  it("vimshottari spans 120 years and starts with the nakshatra lord", () => {
    const birth = new Date("2000-01-01T00:00:00Z")
    const moonLon = 13.3333333 * 3 + 6.6666667 // middle of Rohini → Moon dasha, half elapsed
    const v = vimshottariDasha(moonLon, birth)
    expect(v.periods[0].lord).toBe("Moon")
    expect(v.balanceYears).toBeCloseTo(5, 3)
    expect(v.periods.reduce((s, p) => s + p.years, 0)).toBeCloseTo(120, 6)
    expect(v.periods[0].sub!.reduce((s, p) => s + p.years, 0)).toBeCloseTo(VIMSHOTTARI_YEARS.Moon, 6)
    expect(activePeriods(v.periods, birth)[0].lord).toBe("Moon")
    expect(activePeriods(v.periods, birth)).toHaveLength(2)
    const full = withPratyantardashas(v.periods)
    expect(activePeriods(full, birth)).toHaveLength(3)
    const deep = vimshottariDasha(moonLon, birth, 3).periods
    expect(full[2].sub![4].sub![7].start).toBe(deep[2].sub![4].sub![7].start)
    expect(full[2].sub![4].sub![7].end).toBe(deep[2].sub![4].sub![7].end)
  })
  it("chara dasha years count to the sign lord", () => {
    const planetSigns = { Sun: 0, Moon: 1, Mars: 3, Mercury: 2, Jupiter: 8, Venus: 6, Saturn: 10, Rahu: 4, Ketu: 10 }
    const zero = { Sun: 0, Moon: 0, Mars: 0, Mercury: 0, Jupiter: 0, Venus: 0, Saturn: 0, Rahu: 0, Ketu: 0 }
    const no = { Sun: false, Moon: false, Mars: false, Mercury: false, Jupiter: false, Venus: false, Saturn: false, Rahu: false, Ketu: false }
    const input = { ascSign: 0, planetSigns, planetDegrees: zero, exalted: no }
    expect(charaDashaYears(0, input)).toBe(3) // Aries (savya) → Mars in Cancer: 4 signs − 1
    expect(charaDashaYears(3, input)).toBe(2) // Cancer (apasavya) → Moon in Taurus counted backwards: 3 − 1
    expect(charaDashaYears(8, input)).toBe(12) // Jupiter in own sign
  })
})

describe("matching", () => {
  it("yoni table is symmetric", () => {
    for (let i = 0; i < 14; i++) for (let j = 0; j < 14; j++) expect(YONI_SCORE[i][j]).toBe(YONI_SCORE[j][i])
  })
  it("scores identical Moons with Nadi dosha", () => {
    const m = ashtakoota({ moonLon: 100 }, { moonLon: 100 })
    expect(m.doshas.nadi).toBe(true)
    expect(m.total).toBeLessThanOrEqual(36)
    expect(m.kootas).toHaveLength(8)
  })
  it("nakshatra metadata is complete", () => {
    expect(NAKSHATRAS).toHaveLength(27)
  })
})

describe("full chart", () => {
  const chart = computeBirthChart({
    name: "India",
    gender: "other",
    date: "1947-08-15",
    time: "00:00",
    place: { name: "New Delhi", latitude: 28.6139, longitude: 77.209, timezone: "Asia/Kolkata" },
  })

  it("produces the well-known Taurus lagna with Moon in Pushya", () => {
    expect(chart.ascendant.signName).toBe("Taurus")
    const moon = chart.planets.find((p) => p.id === "Moon")!
    expect(moon.signName).toBe("Cancer")
    expect(moon.nakshatra).toBe("Pushya")
    expect(chart.meta.utcOffsetMinutes).toBe(330)
    expect(chart.dashas.vimshottari.periods[0].lord).toBe("Saturn")
    expect(chart.houses[0].signName).toBe("Taurus")
    expect(Object.keys(chart.vargas)).toContain("D60")
  })

  it("computes a solar return close to the birthday", () => {
    const v = computeVarshaphala(chart, 2025)
    const sun = v.chart.planets.find((p) => p.id === "Sun")!
    const natalSun = chart.planets.find((p) => p.id === "Sun")!
    expect(arcsec(sun.longitude, natalSun.longitude)).toBeLessThan(5)
    expect(v.pravesh.slice(0, 7)).toBe("2025-08")
    expect(v.muddaDasha).toHaveLength(9)
  })
})
