/**
 * Phase 7 tests: Panchang limb limits, Arudha padas, Tarabala, Chandrabala and the marriage
 * matching additions, each against an independent reference or the cited text.
 */
import { describe, expect, it } from "vitest"
import { computeBirthChart } from "../chart"
import { NAKSHATRAS, PLANET_IDS, SIGNS, type PlanetId } from "../constants"
import { panchangSpan, panchangValue, type PanchangQuantity } from "../ephemeris"
import { ashtakoota, southIndianKootas, YONI_SCORE } from "../matching"
import { computeTransits } from "../predictive"
import { arudhaPadas, chandrabala, tarabala } from "../traditional"
import type { BirthInput } from "../types"
import arudhaRef from "./fixtures/arudha-pyjhora.json"
import limitsRef from "./fixtures/panchang-limits-swiss-ephemeris.json"
import southRef from "./fixtures/match-south-pyjhora.json"

const SPAN: Record<string, [PanchangQuantity, number]> = {
  tithi: ["elongation", 12],
  nakshatra: ["moon", 360 / 27],
  yoga: ["sunPlusMoon", 360 / 27],
  karana: ["elongation", 6],
}

describe("Panchang limb start and end (against Swiss Ephemeris)", () => {
  for (const c of limitsRef.cases) {
    it(c.utc, () => {
      const at = new Date(c.utc)
      for (const limb of Object.keys(SPAN)) {
        const [q, w] = SPAN[limb]
        const ref = (c as unknown as Record<string, { index: number; start: string; end: string }>)[limb]
        expect(Math.floor(panchangValue(q, at) / w), `${limb} index`).toBe(ref.index)
        const r = panchangSpan(q, w, ref.index, at)
        // astronomy-engine vs Swiss Ephemeris: the Moon differs by a few arcseconds: under 5 s here.
        expect(Math.abs(r.start.getTime() - Date.parse(ref.start)), `${limb} start`).toBeLessThan(10_000)
        expect(Math.abs(r.end.getTime() - Date.parse(ref.end)), `${limb} end`).toBeLessThan(10_000)
      }
    })
  }

  it("the chart's limbs bracket the birth instant and agree with each other", () => {
    const chart = computeBirthChart({
      name: "Panchang",
      date: "1990-06-15",
      time: "09:50:00",
      place: { name: "Mumbai", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" },
    } as BirthInput)
    const utc = Date.parse(chart.meta.utc)
    const p = chart.panchang
    for (const limb of [p.tithi, p.nakshatra, p.yoga, p.karana]) {
      expect(Date.parse(limb.start!)).toBeLessThanOrEqual(utc)
      expect(Date.parse(limb.end!)).toBeGreaterThan(utc)
      expect(Date.parse(limb.end!) - Date.parse(limb.start!)).toBeLessThan(1.4 * 86400000)
    }
    // A tithi is two karanas: the tithi starts with the odd karana and ends with the even one.
    if (p.karana.index % 2 === 1) expect(Math.abs(Date.parse(p.karana.start!) - Date.parse(p.tithi.start!))).toBeLessThan(1000)
    else expect(Math.abs(Date.parse(p.karana.end!) - Date.parse(p.tithi.end!))).toBeLessThan(1000)
  })
})

describe("Arudha padas (BPHS 29–30)", () => {
  const signsOf = (list: number[]) => Object.fromEntries(["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"].map((id, i) => [id, list[i]])) as Record<PlanetId, number>

  it("counts from the house to its lord, then as many again from the lord", () => {
    // Aries Lagna, Mars in Cancer (4th): 4 signs from Mars is Libra, the 7th, so the exception gives the 4th (Cancer).
    const a = arudhaPadas(0, signsOf([0, 0, 3, 0, 0, 0, 0, 0, 6]))[0]
    expect([a.sign, a.exception]).toEqual([3, "seventh-house"])
    // Aries Lagna, Mars in Gemini (3rd): 3 signs from Gemini is Leo.
    expect(arudhaPadas(0, signsOf([0, 0, 2, 0, 0, 0, 0, 0, 6]))[0].sign).toBe(4)
    // Lord in its own house: the pada falls in the house itself, so the 10th from it (Capricorn).
    const s = arudhaPadas(0, signsOf([0, 0, 0, 0, 0, 0, 0, 0, 6]))[0]
    expect([s.sign, s.exception]).toEqual([9, "same-house"])
    // Lord in the 7th: 7 from there is the house itself again, so the 10th.
    expect(arudhaPadas(0, signsOf([0, 0, 6, 0, 0, 0, 0, 0, 6]))[0].sign).toBe(9)
  })

  it("A12 is labelled the Upapada and every pada avoids the 1st and 7th from its house", () => {
    const pads = arudhaPadas(4, signsOf([6, 7, 6, 6, 9, 8, 9, 1, 7]))
    expect(pads[11].name).toMatch(/Upapada/)
    for (const p of pads) expect([1, 7]).not.toContain(((p.sign - ((4 + p.house - 1) % 12) + 12) % 12) + 1)
  })

  it("agrees with PyJHora except where PyJHora picks Ketu or Rahu as the stronger lord of Scorpio or Aquarius", () => {
    let compared = 0
    for (const [name, c] of Object.entries(arudhaRef.cases)) {
      const ours = arudhaPadas(c.asc, signsOf(c.signs))
      ours.forEach((p, i) => {
        const houseSign = (c.asc + i) % 12
        if (p.sign !== c.padas[i]) expect([7, 10], `${name} A${i + 1}`).toContain(houseSign)
        else compared++
      })
    }
    expect(compared).toBeGreaterThanOrEqual(50)
  })
})

describe("Tarabala (Narada Purana 56.21.286) and Chandrabala (56.20.272)", () => {
  it("counts inclusively from the birth nakshatra and repeats every nine", () => {
    expect(tarabala(0, 0)).toMatchObject({ count: 1, tara: 1, name: "Janma", favourable: false })
    expect(tarabala(0, 1)).toMatchObject({ count: 2, name: "Sampat", favourable: true })
    expect([3, 5, 7].map((n) => tarabala(0, n - 1).favourable)).toEqual([false, false, false])
    expect(tarabala(0, 9)).toMatchObject({ count: 10, tara: 1, round: 2, favourable: false })
    expect(tarabala(26, 0)).toMatchObject({ count: 2, name: "Sampat" })
    expect(tarabala(5, 4)).toMatchObject({ count: 27, tara: 9, name: "Atimitra", round: 3, favourable: true })
  })

  it("Chandrabala: houses 1, 3, 6, 7, 10, 11 from the natal Moon, unless obstructed", () => {
    expect([1, 3, 6, 7, 10, 11].every((h) => chandrabala(0, h - 1).favourable)).toBe(true)
    expect([2, 4, 5, 8, 9, 12].some((h) => chandrabala(0, h - 1).favourable)).toBe(false)
    expect(chandrabala(0, 0, ["Saturn"])).toMatchObject({ favourable: false, obstructedBy: ["Saturn"] })
  })

  it("the transit report carries both, consistent with the Moon's gochara row", () => {
    const chart = computeBirthChart({
      name: "Transit",
      date: "1990-06-15",
      time: "09:50:00",
      place: { name: "Mumbai", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" },
    } as BirthInput)
    const r = computeTransits(chart, new Date("2026-12-10T06:00:00Z"))
    const moon = r.planets.find((p) => p.id === "Moon")!
    expect(r.chandrabala!.house).toBe(moon.houseFromMoon)
    expect(r.chandrabala!.favourable).toBe(moon.vedha!.favourable && moon.vedha!.obstructedBy.length === 0)
    const natal = chart.planets.find((p) => p.id === "Moon")!
    expect(r.tarabala).toEqual(tarabala(natal.nakshatraIndex, moon.nakshatraIndex))
  })
})

describe("marriage matching: tables confirmed by Narada Purana 56.34", () => {
  it("yoni: exactly the seven inimical pairs of v. 507 score 0", () => {
    const order = ["Horse", "Elephant", "Sheep", "Serpent", "Dog", "Cat", "Rat", "Cow", "Buffalo", "Tiger", "Deer", "Monkey", "Mongoose", "Lion"]
    const enemies = [["Dog", "Deer"], ["Mongoose", "Serpent"], ["Sheep", "Monkey"], ["Lion", "Elephant"], ["Cow", "Tiger"], ["Rat", "Cat"], ["Buffalo", "Horse"]]
    const zeros = new Set<string>()
    YONI_SCORE.forEach((row, i) => row.forEach((v, j) => v === 0 && zeros.add([order[i], order[j]].sort().join("-"))))
    expect([...zeros].sort()).toEqual(enemies.map((p) => [...p].sort().join("-")).sort())
  })

  it("gana membership (v. 499–501) and nadi columns (fn. 38)", () => {
    const deva = ["Shravana", "Punarvasu", "Hasta", "Swati", "Revati", "Anuradha", "Ashwini", "Pushya", "Mrigashira"]
    const rakshasa = ["Magha", "Chitra", "Vishakha", "Krittika", "Jyeshtha", "Dhanishta", "Shatabhisha", "Mula", "Ashlesha"]
    for (const n of NAKSHATRAS) expect(n.gana, n.name).toBe(deva.includes(n.name) ? "Deva" : rakshasa.includes(n.name) ? "Rakshasa" : "Manushya")
    const vata = ["Ashwini", "Ardra", "Punarvasu", "Uttara Phalguni", "Hasta", "Jyeshtha", "Mula", "Shatabhisha", "Purva Bhadrapada"]
    const kapha = ["Krittika", "Rohini", "Ashlesha", "Magha", "Swati", "Vishakha", "Uttara Ashadha", "Shravana", "Revati"]
    for (const n of NAKSHATRAS) expect(n.nadi, n.name).toBe(vata.includes(n.name) ? 0 : kapha.includes(n.name) ? 2 : 1)
  })

  it("varna by element (fn. 36) and the groom-not-lower rule (fn. 37)", () => {
    const lonOf = (sign: number) => sign * 30 + 5
    // Pisces (Brahmin) groom, Aries (Kshatriya) bride: 1. Aries groom, Pisces bride: 0.
    expect(ashtakoota({ moonLon: lonOf(11) }, { moonLon: lonOf(0) }).kootas[0]).toMatchObject({ boy: "Brahmin", girl: "Kshatriya", score: 1 })
    expect(ashtakoota({ moonLon: lonOf(0) }, { moonLon: lonOf(11) }).kootas[0].score).toBe(0)
    expect(SIGNS.map((_, s) => ashtakoota({ moonLon: lonOf(s) }, { moonLon: lonOf(s) }).kootas[0].boy)).toEqual(
      Array.from({ length: 12 }, (_, s) => ["Kshatriya", "Vaishya", "Shudra", "Brahmin"][s % 4]),
    )
  })

  it("Bhakoot notes: 6/8 never excepted; 2/12 or 5/9 with friendly lords noted, score unchanged", () => {
    // Boy Moon in Aries, girl in Virgo: 6/8 (Mars and Mercury).
    const sixEight = ashtakoota({ moonLon: 5 }, { moonLon: 155 })
    expect(sixEight.notes!.join(" ")).toMatch(/6\/8/)
    // Boy Aries (Mars), girl Leo (Sun): 5/9, Sun and Mars are mutual friends.
    const fiveNine = ashtakoota({ moonLon: 5 }, { moonLon: 125 })
    expect(fiveNine.kootas.find((k) => k.name === "Bhakoot")!.score).toBe(0)
    expect(fiveNine.notes!.join(" ")).toMatch(/5\/9 with mutually friendly sign lords/)
  })
})

describe("South Indian kootas", () => {
  it("Mahendra, Vedha and Rajju agree with PyJHora for all 729 nakshatra pairs", () => {
    for (const [b, g, mahendra, noVedha, rajju] of southRef.pairs as [number, number, boolean, boolean, boolean][]) {
      const k = Object.fromEntries(southIndianKootas(b - 1, g - 1).map((x) => [x.id, x.agrees]))
      expect([k.mahendra, k.vedha, k.rajju], `${NAKSHATRAS[b - 1].name} / ${NAKSHATRAS[g - 1].name}`).toEqual([mahendra, noVedha, rajju])
    }
  })

  it("Stree Deergha grades by nines from the girl's nakshatra (Narada Purana 56.34.498–499)", () => {
    expect(southIndianKootas(8, 0).find((k) => k.id === "stree-deergha")!).toMatchObject({ agrees: false })
    expect(southIndianKootas(9, 0).find((k) => k.id === "stree-deergha")!.detail).toMatch(/second nine/)
    expect(southIndianKootas(18, 0).find((k) => k.id === "stree-deergha")!.detail).toMatch(/third nine/)
  })

  it("only Stree Deergha carries a checked source", () => {
    for (const k of southIndianKootas(3, 17)) expect(k.status).toBe(k.id === "stree-deergha" ? "checked" : "requires-validation")
    expect(PLANET_IDS.length).toBe(9)
  })
})
