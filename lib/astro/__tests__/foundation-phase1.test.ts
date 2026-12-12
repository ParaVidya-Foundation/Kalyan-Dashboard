import { describe, expect, it } from "vitest"
import { birthInstant, computeBirthChart, dignityOf, pointPosition } from "../chart"
import { chartId } from "../chart-id"
import { NATURAL_RELATIONS, PLANET_IDS, SEVEN_PLANETS, type SevenPlanet } from "../constants"
import { vimshottariDasha } from "../dasha"
import { apparentPosition, findLongitudeCrossings, findSunLongitude, makeContext, planetPosition, siderealLongitude, sunEvents } from "../ephemeris"
import { angleDiff, bisectRoot } from "../math"
import { compoundRelation, relationshipTables, temporaryRelation } from "../relationships"
import { birthInputSchema } from "../schema"
import { formatOffsetPrecise, historicalIndiaTimeNote, localMeanTimeOffsetMinutes, parseIsoDate, parseTime } from "../time"
import type { BirthInput } from "../types"

const arcsec = (a: number, b: number) => Math.abs(angleDiff(a, b)) * 3600
const place = (name: string, latitude: number, longitude: number, timezone: string) => ({ name, latitude, longitude, timezone })
const birth = (date: string, time: string, p = place("Mumbai", 19.076, 72.8777, "Asia/Kolkata")): BirthInput => ({ name: "T", gender: "other", date, time, place: p })

describe("dignity (BPHS degree ranges) — K1", () => {
  it("Moon: exalted Taurus 0–3°, moolatrikona 3–30°, debilitated in Scorpio", () => {
    expect(dignityOf("Moon", 30 + 2.999)).toBe("exalted")
    expect(dignityOf("Moon", 30 + 3)).toBe("moolatrikona")
    expect(dignityOf("Moon", 30 + 29.99)).toBe("moolatrikona")
    expect(dignityOf("Moon", 210 + 10)).toBe("debilitated")
    expect(dignityOf("Moon", 90 + 10)).toBe("own")
  })
  it("Mercury: exalted Virgo 0–15°, moolatrikona 15–20°, own 20–30°, debilitated in Pisces", () => {
    expect(dignityOf("Mercury", 150 + 14.999)).toBe("exalted")
    expect(dignityOf("Mercury", 150 + 15)).toBe("moolatrikona")
    expect(dignityOf("Mercury", 150 + 19.999)).toBe("moolatrikona")
    expect(dignityOf("Mercury", 150 + 20)).toBe("own")
    expect(dignityOf("Mercury", 330 + 5)).toBe("debilitated")
  })
  it("other planets keep whole-sign exaltation and their moolatrikona ranges", () => {
    expect(dignityOf("Sun", 29.9)).toBe("exalted")
    expect(dignityOf("Sun", 120 + 19.9)).toBe("moolatrikona")
    expect(dignityOf("Sun", 120 + 20)).toBe("own")
    expect(dignityOf("Saturn", 180 + 29)).toBe("exalted")
    expect(dignityOf("Venus", 180 + 14.9)).toBe("moolatrikona")
    expect(dignityOf("Venus", 180 + 15)).toBe("own")
    expect(dignityOf("Mars", 9 * 30 + 1)).toBe("exalted")
    expect(dignityOf("Jupiter", 2 * 30 + 1)).toBe(NATURAL_RELATIONS.Jupiter.Mercury) // Gemini: lord Mercury
  })
})

describe("node motion — K2", () => {
  it("mean nodes are always retrograde; true nodes follow their actual speed", () => {
    let foundDirect = false
    for (let d = 0; d < 120 && !foundDirect; d++) {
      const date = new Date(Date.UTC(2020, 0, 1) + d * 86400000)
      const ctx = makeContext(date)
      expect(planetPosition(ctx, "Rahu", "mean").speed).toBeLessThan(0)
      const trueSpeed = planetPosition(ctx, "Rahu", "true").speed
      if (trueSpeed > 0) {
        foundDirect = true
        const iso = date.toISOString()
        const chart = computeBirthChart(
          { ...birth(iso.slice(0, 10), iso.slice(11, 16)), utcOffsetMinutes: 0 },
          { nodeType: "true" },
        )
        expect(chart.planets.find((p) => p.id === "Rahu")!.retrograde).toBe(false)
        expect(chart.planets.find((p) => p.id === "Ketu")!.retrograde).toBe(false)
      }
    }
    expect(foundDirect, "expected a day in early 2020 with the true node moving direct").toBe(true)
  })
})

describe("historical time and warnings — K3", () => {
  it("formats offsets with seconds only when present", () => {
    expect(formatOffsetPrecise(330)).toBe("UTC+05:30")
    expect(formatOffsetPrecise(321 + 10 / 60)).toBe("UTC+05:21:10")
    expect(formatOffsetPrecise(-240)).toBe("UTC-04:00")
    expect(formatOffsetPrecise(localMeanTimeOffsetMinutes(72.8777))).toBe("UTC+04:51:31")
  })
  it("warns for Indian births before 1955 and not after, nor with a fixed offset", () => {
    expect(historicalIndiaTimeNote("Asia/Kolkata", 1950, 72.8777, 330)).toContain("UTC+04:51:31")
    expect(historicalIndiaTimeNote("Asia/Kolkata", 1955, 72.8777, 330)).toBeNull()
    expect(historicalIndiaTimeNote("Asia/Dubai", 1950, 55.3, 240)).toBeNull()
    const old = computeBirthChart(birth("1950-03-01", "10:00"))
    expect(old.meta.warnings?.map((w) => w.code)).toEqual(["historical-india-time"])
    expect(old.meta.warnings![0].message).toContain("UTC+05:30")
    expect(computeBirthChart(birth("1990-03-01", "10:00")).meta.warnings).toBeUndefined()
    expect(computeBirthChart({ ...birth("1950-03-01", "10:00"), utcOffsetMinutes: 291.5 }).meta.warnings).toBeUndefined()
  })
  it("pre-1906 Indian times use Madras railway time from the time-zone database", () => {
    const { offsetMinutes } = birthInstant(birth("1900-01-01", "12:00"))
    expect(formatOffsetPrecise(offsetMinutes)).toBe("UTC+05:21:10")
  })
  it("accepts fractional fixed offsets (local mean time)", () => {
    const input = { ...birth("1950-03-01", "10:00"), utcOffsetMinutes: 291.5 }
    expect(birthInputSchema.safeParse(input).success).toBe(true)
    expect(birthInstant(input).utc.toISOString()).toBe("1950-03-01T05:08:30.000Z")
  })
  it("warns inside the polar circles", () => {
    const tromso = computeBirthChart(birth("1985-12-21", "10:00", place("Tromso", 69.6492, 18.9553, "Europe/Oslo")))
    // 21 December at 69.6° N is polar night: no sunrise, so strength is unavailable too (engine 1.3.0).
    expect(tromso.meta.warnings?.map((w) => w.code)).toEqual(["polar-latitude", "strength-unavailable"])
    const oslo = computeBirthChart(birth("1985-12-21", "10:00", place("Oslo", 59.9139, 10.7522, "Europe/Oslo")))
    expect(oslo.meta.warnings).toBeUndefined()
  })
})

describe("apparent positions", () => {
  it("tropical longitude minus the true ayanamsa equals the sidereal longitude", () => {
    const ctx = makeContext(new Date("2024-01-22T07:00:00Z"))
    for (const id of SEVEN_PLANETS) {
      const p = apparentPosition(ctx, id)
      expect(arcsec(p.tropicalLongitude - ctx.trueAyanamsa, planetPosition(ctx, id).lon), id).toBeLessThan(0.001)
    }
  })
})

describe("root solver", () => {
  it("bisectRoot finds a bracketed root and refuses an unbracketed one", () => {
    expect(bisectRoot((x) => x * x - 2, 0, 2, 1e-12)).toBeCloseTo(Math.SQRT2, 11)
    expect(() => bisectRoot((x) => x * x + 1, -1, 1, 1e-6)).toThrow(RangeError)
  })

  it("Moon crossings over 60 days: every hit is on target and none is missed (vs hourly scan)", () => {
    const start = new Date("2024-03-01T00:00:00Z")
    const end = new Date("2024-04-30T00:00:00Z")
    const target = 123.456
    const hits = findLongitudeCrossings("Moon", target, start, end, "lahiri")
    for (const h of hits) expect(arcsec(siderealLongitude(h.at, "Moon"), target)).toBeLessThan(0.1)
    let brute = 0
    let prev = angleDiff(siderealLongitude(start, "Moon"), target)
    for (let t = start.getTime() + 3600000; t <= end.getTime(); t += 3600000) {
      const d = angleDiff(siderealLongitude(new Date(t), "Moon"), target)
      if (Math.sign(d) !== Math.sign(prev) && Math.abs(d) < 90) brute++
      prev = d
    }
    expect(hits).toHaveLength(brute)
    expect(hits.every((h) => h.direct)).toBe(true)
  })

  it("Mercury through a retrograde loop: direct, retrograde, direct", () => {
    const mid = new Date("2024-04-12T00:00:00Z") // Mercury retrograde 2024-04-01 .. 04-25
    const target = siderealLongitude(mid, "Mercury")
    const hits = findLongitudeCrossings("Mercury", target, new Date("2024-03-01T00:00:00Z"), new Date("2024-06-01T00:00:00Z"), "lahiri")
    expect(hits.map((h) => h.direct)).toEqual([true, false, true])
    expect(Math.abs(hits[1].at.getTime() - mid.getTime())).toBeLessThan(1000)
  })

  it("solar return is exact to well under an arcsecond", () => {
    const natalSun = 117.98902
    const at = findSunLongitude(natalSun, new Date("2025-08-15T00:00:00Z"), "lahiri")
    expect(arcsec(siderealLongitude(at, "Sun"), natalSun)).toBeLessThan(0.05)
    expect(() => findSunLongitude(natalSun, new Date("2025-02-15T00:00:00Z"), "lahiri")).toThrow(RangeError)
  })
})

describe("sunrise option", () => {
  it("orders the three definitions as expected (Delhi, solstice)", () => {
    const at = new Date("2024-06-21T07:00:00Z")
    const upper = sunEvents(at, 28.6139, 77.209, "upper-limb-refracted").sunrise!.getTime()
    const centre = sunEvents(at, 28.6139, 77.209, "centre-refracted").sunrise!.getTime()
    const geometric = sunEvents(at, 28.6139, 77.209, "centre-geometric").sunrise!.getTime()
    expect(upper).toBeLessThan(centre)
    expect(centre).toBeLessThan(geometric)
    expect((geometric - upper) / 60000).toBeGreaterThan(3)
  })
  it("is recorded in the chart, changes the panchang sunrise and the chart id", () => {
    const input = birth("1990-06-15", "09:50")
    const a = computeBirthChart(input)
    const b = computeBirthChart(input, { sunrise: "centre-geometric" })
    expect(a.meta.sunrise).toBe("upper-limb-refracted")
    expect(b.meta.sunrise).toBe("centre-geometric")
    expect(b.panchang.sunrise).not.toBe(a.panchang.sunrise)
    expect(chartId(input, { sunrise: "centre-geometric" })).not.toBe(chartId(input))
  })
})

describe("relationships", () => {
  it("temporary friends are in houses 2, 3, 4, 10, 11, 12 from the planet", () => {
    const houses = Array.from({ length: 12 }, (_, i) => temporaryRelation(0, i))
    expect(houses).toEqual(["enemy", "friend", "friend", "friend", "enemy", "enemy", "enemy", "enemy", "enemy", "friend", "friend", "friend"])
  })
  it("compound relationship table", () => {
    expect(compoundRelation("friend", "friend")).toBe("great-friend")
    expect(compoundRelation("friend", "enemy")).toBe("neutral")
    expect(compoundRelation("neutral", "friend")).toBe("friend")
    expect(compoundRelation("neutral", "enemy")).toBe("enemy")
    expect(compoundRelation("enemy", "friend")).toBe("neutral")
    expect(compoundRelation("enemy", "enemy")).toBe("great-enemy")
  })
  it("builds tables for all ordered pairs", () => {
    const signs: Record<SevenPlanet, number> = { Sun: 0, Moon: 1, Mars: 9, Mercury: 11, Jupiter: 3, Venus: 1, Saturn: 6 }
    const t = relationshipTables(signs)
    expect(t.compound.Sun.Moon).toBe("great-friend") // natural friend, 2nd from Sun
    expect(t.compound.Sun.Saturn).toBe("great-enemy") // natural enemy, 7th from Sun
    expect(t.compound.Moon.Venus).toBe("enemy") // natural neutral, same sign (1st)
    expect(t.compound.Sun.Sun).toBeUndefined()
    for (const a of SEVEN_PLANETS) expect(Object.keys(t.compound[a])).toHaveLength(6)
  })
})

describe("boundaries", () => {
  it("sign, nakshatra and pada boundaries", () => {
    expect(pointPosition(30)).toMatchObject({ signName: "Taurus", degree: 0, nakshatra: "Krittika", pada: 2 })
    expect(pointPosition(360 - 1e-9)).toMatchObject({ signName: "Pisces", nakshatra: "Revati", pada: 4 })
    expect(pointPosition(360)).toMatchObject({ signName: "Aries", nakshatra: "Ashwini", pada: 1 })
    expect(pointPosition(-0.5)).toMatchObject({ signName: "Pisces" })
    expect(pointPosition(40 / 3)).toMatchObject({ nakshatra: "Bharani", pada: 1 })
    expect(pointPosition(40 / 3 - 1e-9)).toMatchObject({ nakshatra: "Ashwini", pada: 4 })
  })
  it("leap years and time limits", () => {
    expect(parseIsoDate("2000-02-29")).not.toBeNull()
    expect(parseIsoDate("2024-02-29")).not.toBeNull()
    expect(parseIsoDate("1900-02-29")).toBeNull()
    expect(parseIsoDate("2100-02-29")).toBeNull()
    expect(parseTime("23:59:59")).not.toBeNull()
    expect(parseTime("24:00")).toBeNull()
  })
  it("births near midnight cross the UTC date correctly", () => {
    expect(birthInstant(birth("2000-01-01", "00:00")).utc.toISOString()).toBe("1999-12-31T18:30:00.000Z")
    expect(birthInstant(birth("2000-12-31", "23:59:59")).utc.toISOString()).toBe("2000-12-31T18:29:59.000Z")
  })
  it("Moon at the exact start of a nakshatra gives the full dasha balance", () => {
    const v = vimshottariDasha(40 / 3, new Date("2000-01-01T00:00:00Z")) // start of Bharani: Venus, 20 years
    expect(v.periods[0].lord).toBe("Venus")
    expect(v.balanceYears).toBeCloseTo(20, 9)
  })
  it("every planet id still resolves in a chart", () => {
    const c = computeBirthChart(birth("1990-06-15", "09:50"))
    expect(c.planets.map((p) => p.id)).toEqual([...PLANET_IDS])
  })
})
