/**
 * Phase 2 tests: Sripati bhavas (against Swiss Ephemeris), Bhava Chalit in the chart,
 * base drishti, and every divisional chart D2–D60 against independently stated rules.
 */
import { describe, expect, it } from "vitest"
import { computeBirthChart } from "../chart"
import { SEVEN_PLANETS, type SevenPlanet } from "../constants"
import { drishtiBase, drishtiOn, drishtiOnPoint, drishtiTable } from "../drishti"
import { angles, makeContext } from "../ephemeris"
import { bhavaChalit, bhavaOf, sripatiBhavas } from "../houses"
import { angleDiff } from "../math"
import { VARGA_DIVISIONS, vargaSign, type VargaDivision } from "../varga"
import HOUSES from "./fixtures/houses-swiss-ephemeris.json"

const arcsec = (a: number, b: number) => Math.abs(angleDiff(a, b)) * 3600

describe("Sripati bhavas vs Swiss Ephemeris", () => {
  const tolDeg = HOUSES.tolerance.fromReferenceAngles_deg
  for (const c of HOUSES.cases) {
    it(`${c.id}: madhyas and sandhis from the reference ascendant and MC`, () => {
      const b = sripatiBhavas(c.expected.ascendant, c.expected.mc)
      for (let i = 0; i < 12; i++) {
        const m = `SE | case ${c.id} | bhava ${i + 1}`
        expect(Math.abs(angleDiff(b.madhya[i], c.expected.madhya[i])), `${m} madhya: expected ${c.expected.madhya[i]}, actual ${b.madhya[i]}`).toBeLessThanOrEqual(tolDeg)
        expect(Math.abs(angleDiff(b.sandhi[i], c.expected.sandhi[i])), `${m} sandhi: expected ${c.expected.sandhi[i]}, actual ${b.sandhi[i]}`).toBeLessThanOrEqual(tolDeg)
      }
    })

    it(`${c.id}: end to end from the engine's own angles`, () => {
      const ang = angles(makeContext(new Date(c.input.utc)), c.input.latitude, c.input.longitude)
      const tol = HOUSES.tolerance.endToEnd_arcsec
      expect(arcsec(ang.ascendant, c.expected.ascendant), `ascendant ${ang.ascendant} vs ${c.expected.ascendant}`).toBeLessThanOrEqual(tol)
      expect(arcsec(ang.midheaven, c.expected.mc), `MC ${ang.midheaven} vs ${c.expected.mc}`).toBeLessThanOrEqual(tol)
      const b = sripatiBhavas(ang.ascendant, ang.midheaven)
      for (let i = 0; i < 12; i++) {
        expect(arcsec(b.madhya[i], c.expected.madhya[i]), `madhya ${i + 1}`).toBeLessThanOrEqual(tol)
        expect(arcsec(b.sandhi[i], c.expected.sandhi[i]), `sandhi ${i + 1}`).toBeLessThanOrEqual(tol)
      }
    })
  }
})

describe("ascendant is the rising ecliptic point at every latitude", () => {
  // Altitude of a tropical ecliptic point (latitude 0) for an observer, from first principles.
  function altitude(lamTrop: number, ramcDeg: number, eps: number, lat: number) {
    const D = Math.PI / 180
    const l = lamTrop * D
    const ra = Math.atan2(Math.sin(l) * Math.cos(eps * D), Math.cos(l))
    const dec = Math.asin(Math.sin(l) * Math.sin(eps * D))
    const H = ramcDeg * D - ra
    return Math.asin(Math.sin(lat * D) * Math.sin(dec) + Math.cos(lat * D) * Math.cos(dec) * Math.cos(H)) / D
  }
  const start = Date.UTC(1985, 11, 21)
  for (const lat of [-75, -66, -30, 0, 28.6, 60, 66.6, 69.65, 78]) {
    it(`latitude ${lat}: on the horizon and rising, through a whole day`, () => {
      for (let h = 0; h < 24; h += 0.5) {
        const ctx = makeContext(new Date(start + h * 3600e3))
        const a = angles(ctx, lat, 18.9553)
        const trop = a.ascendant + ctx.trueAyanamsa
        expect(Math.abs(altitude(trop, a.ramc, ctx.trueObliquity, lat)), `lat ${lat} h ${h}`).toBeLessThan(1e-7)
        // One sidereal minute later the same ecliptic point must be higher.
        expect(altitude(trop, a.ramc + 0.25, ctx.trueObliquity, lat), `lat ${lat} h ${h}`).toBeGreaterThan(0)
      }
    })
  }
})

describe("bhavaOf", () => {
  const b = sripatiBhavas(37.73227, 291.45326)
  it("places each sandhi in the bhava it opens, and just before it in the previous one", () => {
    for (let i = 0; i < 12; i++) {
      expect(bhavaOf(b.sandhi[i], b)).toBe(i + 1)
      expect(bhavaOf(b.sandhi[i] + 1e-7, b)).toBe(i + 1)
      expect(bhavaOf(b.sandhi[i] - 1e-7, b)).toBe(((i + 11) % 12) + 1)
    }
  })
  it("places each madhya in its own bhava", () => {
    for (let i = 0; i < 12; i++) expect(bhavaOf(b.madhya[i], b)).toBe(i + 1)
  })
  it("handles the 360° wrap and unnormalised input", () => {
    // sandhi 12 is 344.59°, sandhi 1 is 20.02°: 0° and 359.9° lie in bhava 12.
    expect(bhavaOf(0, b)).toBe(12)
    expect(bhavaOf(359.9, b)).toBe(12)
    expect(bhavaOf(-0.1, b)).toBe(12)
    expect(bhavaOf(720 + 37.7, b)).toBe(1)
  })
  it("gives equal 30° bhavas when the MC is exactly 90° behind the ascendant", () => {
    const eq = sripatiBhavas(100, 10)
    eq.madhya.forEach((m, i) => expect(m).toBeCloseTo((100 + 30 * i) % 360, 9))
    eq.sandhi.forEach((s, i) => expect(s).toBeCloseTo((85 + 30 * i) % 360, 9))
  })
  it("bhavaChalit assigns every supplied planet", () => {
    const ch = bhavaChalit(37.73227, 291.45326, [
      { id: "Sun", longitude: 30 },
      { id: "Moon", longitude: 100 },
    ])
    expect(ch.planets).toEqual({ Sun: 1, Moon: 4 })
  })
})

describe("Bhava Chalit in the birth chart", () => {
  const chart = computeBirthChart({ name: "T", gender: "other", date: "1990-06-15", time: "09:50", place: { name: "Mumbai", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" } })
  it("is present, consistent with the chart's angles and covers all nine grahas", () => {
    const bc = chart.bhavaChalit!
    expect(bc.system).toBe("sripati")
    expect(bc.madhya[0]).toBeCloseTo(chart.ascendant.longitude, 9)
    expect(Object.keys(bc.planets)).toHaveLength(9)
    for (const p of chart.planets) expect(bc.planets[p.id]).toBe(bhavaOf(p.longitude, bc))
  })
})

describe("drishti (base BPHS aspect values)", () => {
  it("gives the classical house values", () => {
    const cases: [number, number][] = [
      [0, 0], [30, 0], [60, 15], [90, 45], [120, 30], [150, 0], [180, 60], [210, 45], [240, 30], [270, 15], [300, 0], [330, 0],
    ]
    for (const [d, v] of cases) expect(drishtiBase(d), `d = ${d}`).toBeCloseTo(v, 12)
  })
  it("is continuous at every segment boundary", () => {
    for (const b of [30, 60, 90, 120, 150, 180, 300]) {
      expect(Math.abs(drishtiBase(b - 1e-9) - drishtiBase(b)), `at ${b}`).toBeLessThan(1e-7)
    }
  })
  it("stays within 0–60 virupas", () => {
    for (let d = -360; d <= 720; d += 0.25) {
      const v = drishtiBase(d)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(60)
    }
  })
  it("measures zodiacally from the aspecting planet to the aspected point", () => {
    expect(drishtiOn(10, 190)).toBeCloseTo(60, 12) // opposition
    expect(drishtiOn(350, 80)).toBeCloseTo(45, 12) // d = 90 across 0°
    expect(drishtiOn(80, 350)).toBeCloseTo(15, 12) // d = 270
  })
  it("tables exclude self-aspect and match drishtiOn", () => {
    const lons = { Sun: 10, Moon: 100, Mars: 190, Mercury: 25, Jupiter: 250, Venus: 40, Saturn: 300 } as Record<SevenPlanet, number>
    const t = drishtiTable(lons)
    for (const a of SEVEN_PLANETS) {
      expect(t[a][a]).toBeUndefined()
      for (const b of SEVEN_PLANETS) if (a !== b) expect(t[a][b]).toBe(drishtiOn(lons[a], lons[b]))
    }
    const onPoint = drishtiOnPoint(lons, 190)
    expect(onPoint.Sun).toBeCloseTo(60, 12)
    expect(onPoint.Mars).toBe(0)
  })
})

// ---------------------------------------------------------------------------------------
// Divisional charts. The reference below restates each rule as classical texts phrase it
// (counting from named signs), independently of the engine's arithmetic.
// ---------------------------------------------------------------------------------------
const [ARI, TAU, GEM, CAN, LEO, VIR, LIB, SCO, SAG, CAP, AQU, PIS] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const MOVABLE = [ARI, CAN, LIB, CAP]
const FIXED = [TAU, LEO, SCO, AQU]
const FIRE = [ARI, LEO, SAG]
const EARTH = [TAU, VIR, CAP]
const AIR = [GEM, LIB, AQU]
const nth = (from: number, n: number) => (from + n - 1) % 12 // n-th sign counted from `from` (1 = itself)

function referenceVarga(sign: number, k: number, deg: number, n: VargaDivision): number {
  const odd = sign % 2 === 0 // Aries, Gemini, … are odd signs
  const byModality = (m: number, f: number, d: number) => (MOVABLE.includes(sign) ? m : FIXED.includes(sign) ? f : d)
  switch (n) {
    case 1: return sign
    case 2: return odd ? (k === 0 ? LEO : CAN) : (k === 0 ? CAN : LEO)
    case 3: return nth(sign, [1, 5, 9][k])
    case 4: return nth(sign, [1, 4, 7, 10][k])
    case 7: return nth(odd ? sign : nth(sign, 7), k + 1)
    case 9: return nth(byModality(sign, nth(sign, 9), nth(sign, 5)), k + 1)
    case 10: return nth(odd ? sign : nth(sign, 9), k + 1)
    case 12: return nth(sign, k + 1)
    case 16: return nth(byModality(ARI, LEO, SAG), k + 1)
    case 20: return nth(byModality(ARI, SAG, LEO), k + 1)
    case 24: return nth(odd ? LEO : CAN, k + 1)
    case 27: return nth(FIRE.includes(sign) ? ARI : EARTH.includes(sign) ? CAN : AIR.includes(sign) ? LIB : CAP, k + 1)
    case 30: {
      // Odd: Mars 5°, Saturn 5°, Jupiter 8°, Mercury 7°, Venus 5°; even signs reverse the order.
      const spans = odd ? [[5, ARI], [10, AQU], [18, SAG], [25, GEM], [30, LIB]] : [[5, TAU], [12, VIR], [20, PIS], [25, CAP], [30, SCO]]
      return spans.find(([end]) => deg < end)![1]
    }
    case 40: return nth(odd ? ARI : LIB, k + 1)
    case 45: return nth(byModality(ARI, LEO, SAG), k + 1)
    case 60: return nth(sign, k + 1)
  }
}

/** Part boundaries within a sign, in degrees: equal parts except D30's unequal spans. */
function boundaries(n: VargaDivision, odd: boolean): number[] {
  if (n === 30) return odd ? [5, 10, 18, 25] : [5, 12, 20, 25]
  if (n === 2) return [15]
  return Array.from({ length: n - 1 }, (_, i) => ((i + 1) * 30) / n)
}

describe("divisional charts D1–D60 vs independently stated rules", () => {
  const EPS = 1e-7
  for (const n of VARGA_DIVISIONS) {
    it(`D${n}: every part of every sign, at its middle and both edges`, () => {
      for (let sign = 0; sign < 12; sign++) {
        const odd = sign % 2 === 0
        const edges = [0, ...boundaries(n, odd), 30]
        for (let k = 0; k < edges.length - 1; k++) {
          for (const deg of [edges[k], edges[k] + EPS, (edges[k] + edges[k + 1]) / 2, edges[k + 1] - EPS]) {
            if (deg >= 30) continue
            const lon = sign * 30 + deg
            const expected = referenceVarga(sign, k, deg, n)
            expect(vargaSign(lon, n), `D${n} sign ${sign} deg ${deg}`).toBe(expected)
          }
        }
      }
    })
  }
  it("wraps longitudes outside 0–360", () => {
    for (const n of VARGA_DIVISIONS) {
      expect(vargaSign(-0.5, n)).toBe(vargaSign(359.5, n))
      expect(vargaSign(400, n)).toBe(vargaSign(40, n))
    }
  })
})
