/**
 * Phase 5 tests: station-aware longitude crossings and sign ingresses (K11) against
 * Swiss Ephemeris, Ashtakavarga against P.V.R. Narasimha Rao's worked charts, and the
 * transit additions (bindus, kakshya, vedha, Sade Sati periods).
 */
import { describe, expect, it } from "vitest"
import {
  ashtakavargaSigns,
  BAV_TABLE,
  CONTRIBUTORS,
  computeAshtakavarga,
  computePrastaraka,
  ekadhipatyaShodhana,
  kakshya,
  occupiedSigns,
  reduceAshtakavarga,
  shodhyaPinda,
  trikonaShodhana,
  type BavTable,
  type Contributor,
} from "../ashtakavarga"
import { computeBirthChart } from "../chart"
import { SEVEN_PLANETS, type PlanetId } from "../constants"
import { findLongitudeCrossings, findSignIngresses, makeContext, planetPosition, siderealLongitude, type NodeType } from "../ephemeris"
import { angleDiff } from "../math"
import { computeTransits, gocharaVedha, sadeSatiPeriods, VEDHA } from "../predictive"
import type { BirthInput } from "../types"
import AV from "./fixtures/ashtakavarga-books.json"
import INGRESS from "./fixtures/ingress-swiss-ephemeris.json"

const arcsec = (a: number, b: number) => Math.abs(angleDiff(a, b)) * 3600

describe("sign ingresses vs Swiss Ephemeris (brute-force scan)", () => {
  for (const c of INGRESS.cases) {
    it(`${c.id}: same sequence of signs and directions, times within tolerance`, () => {
      const id = c.input.body as PlanetId
      const nodeType = c.input.nodeType as NodeType
      const got = findSignIngresses(id, new Date(c.input.start), new Date(c.input.end), "lahiri", nodeType)
      expect(got.map((e) => [e.sign, e.direct])).toEqual(c.expected.map((e) => [e.sign, e.direct]))
      const tol =
        id === "Rahu" ? (nodeType === "true" ? INGRESS.tolerance.trueNode_arcsec : INGRESS.tolerance.meanNode_arcsec) : INGRESS.tolerance.planets_arcsec
      got.forEach((e, i) => {
        const ref = new Date(c.expected[i].utc)
        const speed = Math.abs(planetPosition(makeContext(e.at), id, nodeType).speed)
        const sep = (Math.abs(e.at.getTime() - ref.getTime()) / 86400000) * speed * 3600
        expect(sep, `SE | ${c.id} #${i} sign ${e.sign}: expected ${ref.toISOString()}, actual ${e.at.toISOString()}, ${sep.toFixed(2)}″`).toBeLessThanOrEqual(tol)
        // Each event sits on its sign boundary.
        expect(arcsec(siderealLongitude(e.at, id, "lahiri", nodeType), e.direct ? e.sign * 30 : (e.sign + 1) * 30)).toBeLessThan(0.1)
        expect(e.from).toBe(e.direct ? (e.sign + 11) % 12 : (e.sign + 1) % 12)
      })
    })
  }
})

describe("crossings next to a station (K11)", () => {
  // Mercury turned retrograde around 2024-04-01: find the turning longitude by an hourly scan.
  const from = Date.UTC(2024, 2, 25)
  const to = Date.UTC(2024, 3, 8)
  // Longitudes are taken relative to the first sample so the Pisces/Aries wrap does not matter.
  const base = siderealLongitude(new Date(from), "Mercury")
  let rel = -Infinity
  let peakAt = 0
  for (let t = from; t <= to; t += 3600000) {
    const r = angleDiff(siderealLongitude(new Date(t), "Mercury"), base)
    if (r > rel) {
      rel = r
      peakAt = t
    }
  }
  const peak = base + rel

  for (const below of [0.01, 0.001, 0.0002]) {
    it(`target ${below}° short of the station longitude: two crossings, one each side`, () => {
      const target = peak - below
      const hits = findLongitudeCrossings("Mercury", target, new Date(from), new Date(to), "lahiri")
      expect(hits.map((h) => h.direct)).toEqual([true, false])
      for (const h of hits) expect(arcsec(siderealLongitude(h.at, "Mercury"), target)).toBeLessThan(0.1)
      expect(hits[0].at.getTime()).toBeLessThan(peakAt + 3600000)
      expect(hits[1].at.getTime()).toBeGreaterThan(peakAt - 3600000)
    })
  }

  it("target beyond the station longitude: no crossing", () => {
    expect(findLongitudeCrossings("Mercury", peak + 0.01, new Date(from), new Date(to), "lahiri")).toHaveLength(0)
  })

  it("Saturn 2020–2030: each ingress leaves the sign the previous one entered (retrograde re-entries included)", () => {
    const ev = findSignIngresses("Saturn", new Date("2020-01-01T00:00:00Z"), new Date("2030-01-01T00:00:00Z"), "lahiri")
    for (let i = 1; i < ev.length; i++) expect(ev[i].from).toBe(ev[i - 1].sign)
    expect(ev.some((e) => !e.direct)).toBe(true)
  })
})

type Signs = Record<Contributor, number>
const avCase = (id: string) => AV.cases.find((c) => c.id === id)!

/**
 * The book (and PyJHora) use different rows in four places (K18). The engine keeps the BPHS
 * table; this copy, used only here, lets the book exercises check everything else exactly.
 */
const BOOK_ROWS = { Moon: { Moon: [1, 3, 6, 7, 9, 10, 11], Mars: [2, 3, 5, 6, 10, 11], Jupiter: [1, 2, 4, 7, 8, 10, 11] }, Venus: { Mars: [3, 4, 6, 9, 11, 12] } }
const BOOK_TABLE: BavTable = {
  ...BAV_TABLE,
  Moon: { ...BAV_TABLE.Moon, ...BOOK_ROWS.Moon },
  Venus: { ...BAV_TABLE.Venus, ...BOOK_ROWS.Venus },
}
const SAME_IN_BOTH = SEVEN_PLANETS.filter((p) => p !== "Moon" && p !== "Venus")

describe("BAV tables: engine (BPHS/Raman) vs the book variant (K18)", () => {
  it("differ in exactly four rows and keep the same totals (Moon 49, Venus 52)", () => {
    let diff = 0
    for (const p of SEVEN_PLANETS) for (const k of CONTRIBUTORS) if (JSON.stringify(BAV_TABLE[p][k]) !== JSON.stringify(BOOK_TABLE[p][k])) diff++
    expect(diff).toBe(4)
    const total = (t: BavTable, p: "Moon" | "Venus") => CONTRIBUTORS.reduce((s, k) => s + t[p][k].length, 0)
    expect([total(BAV_TABLE, "Moon"), total(BOOK_TABLE, "Moon"), total(BAV_TABLE, "Venus"), total(BOOK_TABLE, "Venus")]).toEqual([49, 49, 52, 52])
  })
})

describe("Ashtakavarga vs P.V.R. Narasimha Rao, chapter 12", () => {
  it("chart 6 (exercises 19–20): BAV, SAV and the full Prastaraka (book rows; the other five planets also with the engine table)", () => {
    const c = avCase("chart6-ex19-20")
    const signs = c.input.signs as Signs
    const engine = computeAshtakavarga(signs)
    for (const p of SAME_IN_BOTH) expect(engine.bav[p], `PVR | chart 6 | engine BAV ${p}`).toEqual((c.expected.bav as Record<string, number[]>)[p])
    const av = computeAshtakavarga(signs, BOOK_TABLE)
    const pr = computePrastaraka(signs, BOOK_TABLE)
    for (const p of SEVEN_PLANETS) {
      expect(av.bav[p], `PVR | chart 6 | BAV ${p} (book rows)`).toEqual((c.expected.bav as Record<string, number[]>)[p])
      for (const k of CONTRIBUTORS)
        expect(pr[p][k], `PVR | chart 6 | Prastaraka ${p} from ${k}`).toEqual((c.expected.prastaraka as Record<string, Record<string, number[]>>)[p][k])
    }
    expect(av.sav).toEqual(c.expected.sav)
  })

  it("chart 12 (exercise 21): SAV (book rows)", () => {
    const c = avCase("chart12-ex21")
    expect(computeAshtakavarga(c.input.signs as Signs, BOOK_TABLE).sav).toEqual(c.expected.sav)
  })

  it("chart 11 (examples 40–42): Trikona Shodhana and the Pindas of the given BAV", () => {
    const c = avCase("chart11-ex40-42")
    const signs = c.input.signs as Signs
    const tri = trikonaShodhana(c.input.bav!)
    expect(tri).toEqual(c.expected.trikona)
    const reduced = ekadhipatyaShodhana(tri, occupiedSigns(signs))
    expect(shodhyaPinda(reduced, signs)).toEqual(c.expected.pinda)
  })

  it("chart 7 (exercise 22): BAV, SAV (book rows) and Rasi, Graha and Shodhya Pinda of every planet", () => {
    const c = avCase("chart7-ex22")
    const signs = c.input.signs as Signs
    const engine = computeAshtakavarga(signs)
    for (const p of SAME_IN_BOTH) expect(engine.bav[p], `PVR | chart 7 | engine BAV ${p}`).toEqual((c.expected.bav as Record<string, number[]>)[p])
    const av = computeAshtakavarga(signs, BOOK_TABLE)
    const red = reduceAshtakavarga(av, signs)
    const exp = c.expected.pinda as Record<"rasi" | "graha" | "shodhya", Record<string, number>>
    for (const p of SEVEN_PLANETS) {
      expect(av.bav[p], `PVR | chart 7 | BAV ${p}`).toEqual((c.expected.bav as Record<string, number[]>)[p])
      const got = red.pinda[p]
      expect([got.rasi, got.graha, got.shodhya], `PVR | chart 7 | Pinda ${p}`).toEqual([exp.rasi[p], exp.graha[p], exp.shodhya[p]])
    }
    expect(av.sav).toEqual(c.expected.sav)
  })
})

describe("Shodhana rules, one case per branch", () => {
  const none = new Array<boolean>(12).fill(false)
  const occ = (...signs: number[]) => none.map((_, i) => signs.includes(i))
  // Pair Aries (0) / Scorpio (7); other signs 0 so their pairs are skipped.
  const bav = (ar: number, sc: number) => {
    const b = new Array<number>(12).fill(0)
    b[0] = ar
    b[7] = sc
    return b
  }
  it("Trikona: subtracts each trine group's minimum", () => {
    expect(trikonaShodhana([5, 3, 2, 4, 6, 1, 7, 2, 4, 3, 2, 5])).toEqual([1, 2, 0, 2, 2, 0, 5, 0, 0, 2, 0, 3])
  })
  it("Ekadhipatya: a 0 in either sign, or both occupied, leaves the pair alone", () => {
    expect(ekadhipatyaShodhana(bav(0, 4), none)).toEqual(bav(0, 4))
    expect(ekadhipatyaShodhana(bav(3, 4), occ(0, 7))).toEqual(bav(3, 4))
  })
  it("Ekadhipatya: both empty → equal counts become 0, unequal both become the smaller", () => {
    expect(ekadhipatyaShodhana(bav(3, 3), none)).toEqual(bav(0, 0))
    expect(ekadhipatyaShodhana(bav(5, 2), none)).toEqual(bav(2, 2))
  })
  it("Ekadhipatya: one occupied → empty becomes 0 if the occupied has more or equal, else the occupied count", () => {
    expect(ekadhipatyaShodhana(bav(5, 2), occ(0))).toEqual(bav(5, 0))
    expect(ekadhipatyaShodhana(bav(3, 3), occ(0))).toEqual(bav(3, 0))
    expect(ekadhipatyaShodhana(bav(2, 5), occ(0))).toEqual(bav(2, 2))
  })
  it("occupancy counts the seven planets and the Lagna", () => {
    const signs = { Sun: 1, Moon: 1, Mars: 2, Mercury: 3, Jupiter: 4, Venus: 5, Saturn: 6, Lagna: 9 } as Signs
    expect(occupiedSigns(signs)).toEqual([false, true, true, true, true, true, true, false, false, true, false, false])
  })
})

describe("kakshya", () => {
  it("eight parts of 3°45′ in the order Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon, Lagna", () => {
    const lords = Array.from({ length: 8 }, (_, i) => kakshya(30 * 5 + i * 3.75 + 1).lord)
    expect(lords).toEqual(["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon", "Lagna"])
    expect(kakshya(33.75).index).toBe(1)
    expect(kakshya(33.7499999).index).toBe(0)
    expect(kakshya(359.9999999).lord).toBe("Lagna")
  })
})

describe("gochara vedha", () => {
  const houses = (h: Partial<Record<PlanetId, number>>) =>
    ({ Sun: 7, Moon: 7, Mars: 7, Mercury: 7, Jupiter: 7, Venus: 7, Saturn: 7, Rahu: 7, Ketu: 7, ...h }) as Record<PlanetId, number>
  // House 7 is favourable only for the Moon and Jupiter, so the defaults stay out of the way.
  it("a planet in the vedha house obstructs a favourable transit", () => {
    const v = gocharaVedha(houses({ Sun: 3, Mars: 9 }))
    expect(v.Sun).toEqual({ favourable: true, vedhaHouse: 9, obstructedBy: ["Mars"] })
  })
  it("Sun and Saturn never obstruct each other; the Moon and Mercury neither; the Sun does not obstruct Venus", () => {
    expect(gocharaVedha(houses({ Sun: 3, Saturn: 9 })).Sun.obstructedBy).toEqual([])
    expect(gocharaVedha(houses({ Saturn: 3, Sun: 12 })).Saturn.obstructedBy).toEqual([])
    expect(gocharaVedha(houses({ Moon: 1, Mercury: 5 })).Moon.obstructedBy).toEqual([])
    expect(gocharaVedha(houses({ Mercury: 8, Moon: 1 })).Mercury.obstructedBy).toEqual([])
    expect(gocharaVedha(houses({ Venus: 1, Sun: 8 })).Venus.obstructedBy).toEqual([])
    // The exception is one way: Venus can still obstruct the Sun.
    expect(gocharaVedha(houses({ Sun: 11, Venus: 5 })).Sun.obstructedBy).toEqual(["Venus"])
  })
  it("an unfavourable house has no vedha", () => {
    expect(gocharaVedha(houses({ Saturn: 1 })).Saturn).toEqual({ favourable: false, vedhaHouse: null, obstructedBy: [] })
  })
  it("the table: favourable houses are distinct per planet and no house obstructs itself", () => {
    for (const id of Object.keys(VEDHA) as PlanetId[]) {
      const fav = VEDHA[id].map(([f]) => f)
      expect(new Set(fav).size).toBe(fav.length)
      for (const [f, v] of VEDHA[id]) expect(f).not.toBe(v)
    }
  })
})

describe("transit report additions", () => {
  const natal = computeBirthChart({
    name: "Transit test",
    date: "1990-06-15",
    time: "09:50:00",
    place: { name: "Mumbai", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" },
  } as BirthInput)
  const at = new Date("2026-12-08T00:00:00Z")
  const t = computeTransits(natal, at)
  const prast = computePrastaraka(ashtakavargaSigns(natal.ascendant.sign, natal.planets))

  it("bindus, SAV and kakshya come from the natal Ashtakavarga", () => {
    for (const p of t.planets) {
      expect(p.sav).toBe(natal.ashtakavarga.sav[p.sign])
      if (p.id === "Rahu" || p.id === "Ketu") {
        expect(p.bav).toBeUndefined()
        continue
      }
      expect(p.bav).toBe(natal.ashtakavarga.bav[p.id][p.sign])
      expect(p.kakshya!.lord).toBe(kakshya(p.longitude).lord)
      expect(p.kakshya!.bindu).toBe(prast[p.id][p.kakshya!.lord][p.sign] === 1)
    }
  })

  it("next ingress: on the boundary, and the sign is unchanged until then (hourly check for the fast bodies)", () => {
    for (const p of t.planets) {
      const n = p.nextIngress!
      expect(n, p.id).not.toBeNull()
      const when = new Date(n.at)
      const lon = siderealLongitude(when, p.id, natal.meta.ayanamsa, natal.meta.nodeType)
      expect(arcsec(lon, n.direct ? n.sign * 30 : (n.sign + 1) * 30)).toBeLessThan(0.1)
      if (["Sun", "Moon", "Mercury", "Venus", "Mars"].includes(p.id))
        for (let ms = at.getTime(); ms < when.getTime() - 60000; ms += 3600000)
          expect(Math.floor(siderealLongitude(new Date(ms), p.id) / 30), `${p.id} at ${new Date(ms).toISOString()}`).toBe(p.sign)
    }
    const rahu = t.planets.find((p) => p.id === "Rahu")!.nextIngress!
    const ketu = t.planets.find((p) => p.id === "Ketu")!.nextIngress!
    expect(ketu.at).toBe(rahu.at)
    expect(ketu.sign).toBe((rahu.sign + 6) % 12)
  })

  it("Sade Sati periods agree with a daily scan of Saturn's house from the natal Moon", () => {
    const moon = natal.planets.find((p) => p.id === "Moon")!.sign
    const periods = t.sadeSatiPeriods!
    expect(periods.length).toBeGreaterThan(0)
    const inside = (ms: number) => periods.some((p) => ms >= Date.parse(p.start) && ms < Date.parse(p.end))
    const start = Date.parse(periods[0].start)
    for (let ms = at.getTime() - 10 * 365.25 * 86400000 + 86400000; ms < at.getTime() + 30 * 365.25 * 86400000 - 86400000; ms += 86400000) {
      const h = (((Math.floor(siderealLongitude(new Date(ms), "Saturn") / 30) - moon) % 12) + 12) % 12 + 1
      // Skip the minute around each boundary, where the daily sample and the exact instant can disagree.
      const nearEdge = periods.some((p) => p.phases.some((ph) => Math.abs(ms - Date.parse(ph.start)) < 60000 || Math.abs(ms - Date.parse(ph.end)) < 60000))
      if (!nearEdge) expect(inside(ms), new Date(ms).toISOString()).toBe(h === 12 || h === 1 || h === 2)
    }
    for (const p of periods) {
      for (const ph of p.phases) {
        const mid = new Date((Date.parse(ph.start) + Date.parse(ph.end)) / 2)
        const h = (((Math.floor(siderealLongitude(mid, "Saturn") / 30) - moon) % 12) + 12) % 12 + 1
        expect({ 12: "rising", 1: "peak", 2: "setting" }[h]).toBe(ph.phase)
      }
    }
    expect(start).toBeGreaterThanOrEqual(at.getTime() - 10 * 365.25 * 86400000)
  })

  it("details: false gives the old report shape", () => {
    const plain = computeTransits(natal, at, { details: false })
    expect(plain.sadeSatiPeriods).toBeUndefined()
    expect(plain.planets[0].vedha).toBeUndefined()
  })
})

describe("Sade Sati periods at the window edges", () => {
  it("flags a stretch cut by the start or end of the window, and only that end", () => {
    const moonSign = 9 // Capricorn: Saturn in Sagittarius, Capricorn, Aquarius
    // Saturn was in Capricorn for most of 2020-2022 (sidereal Lahiri).
    const p = sadeSatiPeriods(moonSign, new Date("2021-01-01T00:00:00Z"), new Date("2021-06-01T00:00:00Z"), "lahiri")
    expect(p).toHaveLength(1)
    expect([p[0].clippedStart, p[0].clippedEnd]).toEqual([true, true])
    const q = sadeSatiPeriods(moonSign, new Date("2016-01-01T00:00:00Z"), new Date("2021-06-01T00:00:00Z"), "lahiri")
    expect([q.at(-1)!.clippedStart, q.at(-1)!.clippedEnd]).toEqual([false, true])
  })
})
