/**
 * The marriage reading and the 24 checks. Expected values are worked out by hand from the cited
 * rules on simplified charts, or taken from a published VedAstro report, never from this code.
 */
import { describe, expect, it } from "vitest"
import { computeBirthChart } from "../chart"
import { compatibility, signDignity } from "../compatibility"
import { NAKSHATRAS, PLANET_IDS, SIGNS, type PlanetId } from "../constants"
import { dignityOf, pointPosition } from "../chart"
import { kujaUnits, matchChecks } from "../match-checks"
import { ashtakoota } from "../matching"
import { houseFrom } from "../math"
import { arudhaPadas } from "../traditional"
import type { BirthChart, BirthInput } from "../types"
import { manglik } from "../yogas"

const ASPECTS: Partial<Record<PlanetId, number[]>> = { Mars: [4, 7, 8], Jupiter: [5, 7, 9], Saturn: [3, 7, 10], Rahu: [5, 7, 9], Ketu: [5, 7, 9] }
const DEFAULT: Record<PlanetId, number> = { Sun: 65, Moon: 100, Mars: 70, Mercury: 72, Jupiter: 75, Venus: 78, Saturn: 80, Rahu: 82, Ketu: 262 }

/** A chart holding only what the rules read: a Lagna longitude and nine longitudes. */
function sky(ascendant: number, at: Partial<Record<PlanetId, number>>, name = "A"): BirthChart {
  const asc = pointPosition(ascendant)
  const planets = PLANET_IDS.map((id) => {
    const p = pointPosition(at[id] ?? DEFAULT[id])
    return { id, abbr: id, latitude: 0, speed: 1, retrograde: false, combust: false, house: houseFrom(asc.sign, p.sign), signLord: SIGNS[p.sign].lord, dignity: dignityOf(id, p.longitude), ...p }
  })
  const aspects = planets.flatMap((p) => (ASPECTS[p.id] ?? [7]).map((distance) => ({ from: p.id, distance, toSign: (p.sign + distance - 1) % 12, toHouse: houseFrom(asc.sign, (p.sign + distance - 1) % 12), planets: [] })))
  const signs = Object.fromEntries(planets.map((p) => [p.id, p.sign])) as Record<PlanetId, number>
  return { input: { name }, meta: {}, ascendant: asc, planets, aspects, manglik: manglik(asc.sign, planets), arudhas: arudhaPadas(asc.sign, signs) } as unknown as BirthChart
}
const moon = (c: BirthChart) => c.planets.find((p) => p.id === "Moon")!.longitude
const read = (b: BirthChart, g: BirthChart) => compatibility(b, g, ashtakoota({ moonLon: moon(b) }, { moonLon: moon(g) }))
const ids = (f: { id: string }[]) => f.map((x) => x.id)
/** Longitude of a nakshatra (0–26) and pada (1–4). */
const star = (n: number, pada = 1) => ((n * 4 + pada - 1) * 10) / 3 + 0.5
const pair = (b: number, g: number, bp = 1, gp = 1) => Object.fromEntries(matchChecks(sky(0, { Moon: star(b, bp) }), sky(0, { Moon: star(g, gp) }, "B")).map((c) => [c.id, c]))

describe("Mangal dosha (BPHS 80.47–49)", () => {
  const plain = { Moon: 130, Venus: 160, Jupiter: 160, Mercury: 160, Sun: 160 }
  it("is the classical form in the 4th, 7th, 8th and 12th from the Lagna, without a benefic", () => {
    for (let h = 1; h <= 12; h++) {
      const c = sky(5, { ...plain, Mars: (h - 1) * 30 + 5 })
      const mars = c.planets.find((p) => p.id === "Mars")!
      const helped = ["Jupiter", "Venus"].some((b) => c.aspects.some((a) => a.from === b && a.toSign === mars.sign) || c.planets.find((p) => p.id === b)!.sign === mars.sign)
      expect(read(c, c).boy.manglik.bphs, `house ${h}`).toBe([4, 7, 8, 12].includes(h) && !helped)
    }
  })
  it("a benefic with Mars or aspecting it lifts the classical form", () => {
    const bare = sky(5, { ...plain, Mars: 185 })
    const joined = sky(5, { ...plain, Mars: 185, Jupiter: 190 })
    const aspected = sky(5, { ...plain, Mars: 185, Jupiter: 65 }) // Gemini aspects Libra by its 5th
    expect(read(bare, bare).boy.manglik.bphs).toBe(true)
    expect(ids(read(joined, bare).boy.manglik.findings)).toContain("mars-eased")
    expect(read(joined, bare).boy.manglik.bphs).toBe(false)
    expect(read(aspected, bare).boy.manglik.bphs).toBe(false)
  })
  it("says it lapses only when both have the classical form", () => {
    const bare = sky(5, { ...plain, Mars: 185 })
    const first = sky(5, { ...plain, Mars: 5 })
    const free = sky(5, { ...plain, Mars: 65, Moon: 10 })
    expect(ids(read(bare, bare).manglik)).toEqual(["both-bphs"])
    expect(ids(read(bare, first).manglik)).toEqual(["both"])
    expect(ids(read(bare, free).manglik)).toEqual(["one-bphs"])
    expect(ids(read(free, bare).manglik)).toEqual(["one-bphs"])
    expect(ids(read(free, free).manglik)).toEqual(["neither"])
  })
})

describe("seventh house, Navamsha and exceptions", () => {
  it("Aries Lagna: Venus rules the 7th; strong in Libra, weak in Virgo, hard in the 12th unless exalted", () => {
    const at = (Venus: number) => ids(read(sky(5, { Venus }), sky(5, {})).boy.seventh.findings)
    expect(at(185)).toContain("lord-strong") // Libra, own
    expect(at(155)).toEqual(expect.arrayContaining(["lord-hard-house", "lord-weak"])) // Virgo: 6th, debilitated
    expect(at(340)).toContain("lord-strong") // Pisces: 12th but exalted
    expect(at(340)).not.toContain("lord-hard-house")
    expect(at(215)).toContain("lord-hard-house") // Scorpio: 8th
  })
  it("a malefic that owns the 7th is good there; another malefic is not", () => {
    const own = read(sky(125, { Saturn: 305 }), sky(5, {})).boy.seventh // Leo Lagna, Saturn in Aquarius
    expect(ids(own.findings)).toContain("seventh-benefic")
    expect(ids(own.findings)).not.toContain("seventh-malefic")
    expect(ids(read(sky(5, { Saturn: 185 }), sky(5, {})).boy.seventh.findings)).toContain("seventh-malefic")
  })
  it("judges divisional dignity by sign", () => {
    expect(signDignity("Venus", 11)).toBe("exalted")
    expect(signDignity("Venus", 5)).toBe("debilitated")
    expect(signDignity("Saturn", 9)).toBe("own")
  })
  it("reports Nadi and Bhakoot exceptions without touching the score", () => {
    const sameStar = read(sky(0, { Moon: star(2, 1) }), sky(0, { Moon: star(2, 2) })) // Krittika 1 (Aries) and 2 (Taurus)
    expect(sameStar.nadi.exceptions.map((e) => e.applies)).toEqual([false, true, true])
    const r = read(sky(0, { Moon: 5 }), sky(0, { Moon: 215 })) // Aries and Scorpio: 6/8
    expect(r.bhakoot).toMatchObject({ present: true, pair: "6/8" })
    expect(r.bhakoot.exceptions.every((e) => !e.applies)).toBe(true)
    const friends = read(sky(0, { Moon: 5 }), sky(0, { Moon: 125 })) // Aries and Leo: 5/9, Mars and Sun friends
    expect(friends.bhakoot).toMatchObject({ pair: "5/9", exceptions: [{ applies: true }] })
  })
  it("keeps each person's planets on the right side", () => {
    const b = sky(5, { Jupiter: 100, Moon: 5 }, "Rohan")
    const g = sky(5, { Jupiter: 5, Moon: 105 }, "Asha")
    const texts = read(b, g).mutual.map((m) => m.text)
    expect(texts.some((t) => t.startsWith("Rohan's Jupiter falls on Asha's Moon"))).toBe(true)
    expect(texts.some((t) => t.startsWith("Asha's Jupiter falls on Rohan's Moon"))).toBe(true)
  })
})

describe("the 24 checks", () => {
  it("agrees with a published VedAstro report: both Moons in Dhanishta 3, Aquarius", () => {
    const c = pair(22, 22, 3, 3)
    const results = Object.fromEntries(Object.entries(c).map(([id, x]) => [id, x.result]))
    expect(results).toMatchObject({ rajju: "Bad", nadi: "Neutral", vasya: "Bad", dina: "Bad", guna: "Good", mahendra: "Bad", "stree-deergha": "Bad", rasi: "Neutral", vedha: "Good", varna: "Good", yoni: "Good", "bad-constellation": "Good" })
    expect(c.yoni.boy).toBe("Lion (female)")
    // The one difference: the rule says the same lord is full agreement; VedAstro's code reports Bad.
    expect(c["graha-maitram"].result).toBe("Good")
  })
  it("has 24 rows, each with a result and both people's facts, for every pair of stars", () => {
    const seen = new Set<string>()
    for (let b = 0; b < 27; b++)
      for (let g = 0; g < 27; g++) {
        const rows = Object.values(pair(b, g))
        expect(rows).toHaveLength(24)
        for (const r of rows) {
          expect(["Good", "Neutral", "Bad"]).toContain(r.result)
          expect(`${r.info}${r.boy}${r.girl}`).not.toMatch(/undefined|NaN/)
          expect(r.info && r.boy && r.girl).toBeTruthy()
          seen.add(`${r.id} ${r.result}`)
        }
      }
    for (const id of ["graha-maitram", "rajju", "nadi", "vasya", "dina", "guna", "mahendra", "stree-deergha", "rasi", "vedha", "varna", "yoni"]) expect(seen.has(`${id} Good`) && seen.has(`${id} Bad`), id).toBe(true)
  })
  it("has one male and one female star for every animal but the mongoose", () => {
    const sexes: Record<string, string[]> = {}
    NAKSHATRAS.forEach((n, i) => (sexes[n.yoni] ??= []).push(pair(i, i).yoni.boy.match(/\((.+)\)/)![1]))
    for (const [animal, s] of Object.entries(sexes)) expect(s.sort(), animal).toEqual(animal === "Mongoose" ? ["male"] : ["female", "male"])
  })
  it("Rasi Kuta counts from his sign to hers (Raman): 2–7 good, 8–12 bad unless the lords are friends", () => {
    expect(pair(0, 3).rasi.result).toBe("Good") // Aries to Taurus, 2nd
    expect(pair(3, 0).rasi).toMatchObject({ result: "Bad" }) // Taurus to Aries, 12th; Venus is neutral to Mars
    expect(pair(9, 7).rasi.result).toBe("Neutral") // Leo to Cancer, 12th; the Sun is the Moon's friend
  })
  it("Kuja Dosa units: house, dignity and exemptions", () => {
    const none = { Saturn: 65, Rahu: 65, Ketu: 245, Sun: 65, Venus: 65, Jupiter: 65, Moon: 65 } // Aries Lagna: 3rd and 9th
    expect(kujaUnits(sky(5, { ...none, Mars: 65 }))).toBe(0)
    expect(kujaUnits(sky(5, { ...none, Mars: 215 }))).toBe(60) // 8th, own sign
    expect(kujaUnits(sky(5, { ...none, Mars: 95 }))).toBe(50) // 4th, debilitated: half of 100
    expect(kujaUnits(sky(95, { ...none, Saturn: 155, Rahu: 155, Ketu: 335, Sun: 155, Mars: 275 }))).toBe(0) // 7th in Capricorn: exempt
    expect(kujaUnits(sky(5, { ...none, Mars: 215, Jupiter: 5 }))).toBe(0) // Jupiter in the Lagna
  })
  it("chart checks", () => {
    const quiet = { Sun: 65, Moon: 70, Mars: 66, Mercury: 67, Jupiter: 68, Venus: 69, Saturn: 71, Rahu: 72, Ketu: 252 }
    const run = (b: Partial<Record<PlanetId, number>>, g: Partial<Record<PlanetId, number>>) => Object.fromEntries(matchChecks(sky(5, { ...quiet, ...b }), sky(5, { ...quiet, ...g }, "B")).map((c) => [c.id, c.result]))
    expect(run({}, {})).toMatchObject({ "partners-longevity": "Neutral", "trine-harmony": "Good", "sun-moon": "Good", "mars-venus-twelfth": "Neutral", "saturn-seventh": "Neutral" })
    expect(run({ Mars: 35, Saturn: 185 }, {})["partners-longevity"]).toBe("Bad")
    expect(run({ Mars: 35, Saturn: 185 }, { Mars: 35, Saturn: 185 })["partners-longevity"]).toBe("Good")
    expect(run({ Sun: 35 }, {})["sun-moon"]).toBe("Bad")
    expect(run({ Mars: 35, Sun: 35 }, {})["mars-venus-twelfth"]).toBe("Bad")
    expect(run({ Mars: 35 }, {})["mars-venus-twelfth"]).toBe("Neutral")
    expect(run({ Saturn: 65 }, { Venus: 70 })["venus-saturn"]).toBe("Good")
    expect(run({ Saturn: 215, Mars: 125 }, {})["saturn-eighth"]).toBe("Bad") // Leo aspects Scorpio by its 4th
    expect(run({ Saturn: 215, Mars: 35 }, {})["saturn-eighth"]).toBe("Neutral") // 7th aspect only
    expect(run({ Mars: 185, Jupiter: 35, Venus: 35, Mercury: 35, Moon: 35 }, {})["mars-seventh"]).toBe("Bad")
    expect(run({ Mars: 185 }, {})["mars-seventh"]).toBe("Neutral") // Jupiter in Gemini aspects Libra
  })
  it("works on real charts and is symmetric where it should be", () => {
    const at = (name: string, gender: "male" | "female", date: string, time: string): BirthInput => ({ name, gender, date, time, place: { name: "Delhi", latitude: 28.65, longitude: 77.23, timezone: "Asia/Kolkata" } })
    const b = computeBirthChart(at("Rohan", "male", "1988-02-02", "12:00"), {})
    const g = computeBirthChart(at("Asha", "female", "1990-06-15", "05:45"), {})
    const [x, y] = [read(b, g), read(g, b)]
    expect(x.boy).toEqual(y.girl)
    expect(x.girl).toEqual(y.boy)
    expect(JSON.stringify([x, matchChecks(b, g)])).not.toMatch(/undefined|NaN/)
  })
})
