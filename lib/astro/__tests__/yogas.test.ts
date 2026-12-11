/**
 * Phase 6 tests: each yoga rule against the condition stated in its source
 * (Phaladeepika, tr. V. Subrahmanya Sastri), one constructed chart per branch.
 */
import { describe, expect, it } from "vitest"
import { computeBirthChart } from "../chart"
import type { PlanetId } from "../constants"
import type { BirthInput, PlanetPosition, Yoga } from "../types"
import { beneficMap, detectYogas, fullAspect, moonWaxing } from "../yogas"

type Placement = Record<Exclude<PlanetId, "Ketu">, [sign: number, degree: number]>

/** Minimal planet positions for the rules (yogas use sign, longitude, dignity and combustion for evidence only). */
function positions(place: Placement): PlanetPosition[] {
  const all = { ...place, Ketu: [(place.Rahu[0] + 6) % 12, place.Rahu[1]] as [number, number] }
  return (Object.keys(all) as PlanetId[]).map(
    (id) =>
      ({
        id,
        sign: all[id][0],
        longitude: all[id][0] * 30 + all[id][1],
        degree: all[id][1],
        dignity: "neutral",
        combust: false,
        retrograde: false,
      }) as unknown as PlanetPosition,
  )
}

const BASE: Placement = { Sun: [3, 10], Moon: [0, 10], Mars: [2, 10], Mercury: [4, 10], Jupiter: [5, 10], Venus: [8, 10], Saturn: [10, 10], Rahu: [1, 10] }
const find = (ys: Yoga[], id: string) => ys.find((y) => y.id === id)!
const run = (asc: number, over: Partial<Placement> = {}) => detectYogas(asc, positions({ ...BASE, ...over }))

describe("benefics, malefics and aspects (Phaladeepika 2.23, 2.27)", () => {
  it("the Moon is a benefic only when waxing (less than 180° ahead of the Sun)", () => {
    expect(moonWaxing(0, 179.9)).toBe(true)
    expect(moonWaxing(0, 180)).toBe(false)
    expect(moonWaxing(350, 10)).toBe(true)
    expect(beneficMap(positions({ ...BASE, Sun: [0, 0], Moon: [6, 10] })).Moon).toBe(false)
  })
  it("Mercury is malefic in the same sign as a malefic, otherwise benefic", () => {
    expect(beneficMap(positions({ ...BASE, Mercury: [10, 1] })).Mercury).toBe(false) // with Saturn
    expect(beneficMap(positions(BASE)).Mercury).toBe(true)
    const b = beneficMap(positions(BASE))
    expect([b.Sun, b.Mars, b.Saturn, b.Rahu, b.Ketu, b.Jupiter, b.Venus]).toEqual([false, false, false, false, false, true, true])
  })
  it("full aspects: 7th for all, Mars 4/8, Jupiter 5/9, Saturn 3/10, none for the nodes", () => {
    expect(fullAspect("Venus", 0, 6)).toBe(true)
    expect(fullAspect("Venus", 0, 3)).toBe(false)
    expect([3, 7].map((s) => fullAspect("Mars", 0, s))).toEqual([true, true])
    expect([4, 8].map((s) => fullAspect("Jupiter", 0, s))).toEqual([true, true])
    expect([2, 9].map((s) => fullAspect("Saturn", 0, s))).toEqual([true, true])
    expect(fullAspect("Rahu", 0, 6)).toBe(false)
  })
})

describe("yoga rules", () => {
  it("Gaja Kesari: Jupiter in a kendra from the Moon", () => {
    expect(find(run(0, { Moon: [0, 5], Jupiter: [3, 5] }), "gaja-kesari").present).toBe(true)
    expect(find(run(0, { Moon: [0, 5], Jupiter: [1, 5] }), "gaja-kesari").present).toBe(false)
  })

  it("Shakata: Moon 6/8/12 from Jupiter, cancelled by the Moon in a kendra from the Lagna", () => {
    const on = find(run(0, { Jupiter: [0, 5], Moon: [5, 5] }), "shakata") // Moon in house 6
    expect([on.present, on.cancellation]).toEqual([true, null])
    const off = find(run(2, { Jupiter: [0, 5], Moon: [5, 5] }), "shakata") // Moon in house 4 from Gemini
    expect(off.present).toBe(false)
    expect(off.cancellation).toMatch(/kendra/)
  })

  it("Mahapurusha counts from the Moon as well as the Lagna (Phaladeepika 6.4)", () => {
    // Sagittarius Lagna: Mars in Capricorn is house 2 from the Lagna but 10 from a Moon in Aries.
    const y = find(run(8, { Mars: [9, 5], Moon: [0, 5] }), "mahapurusha-ruchaka")
    expect(y.present).toBe(true)
    expect(find(run(8, { Mars: [9, 5], Moon: [1, 5] }), "mahapurusha-ruchaka").present).toBe(false)
    // Own sign needed: Mars in a kendra but in Gemini.
    expect(find(run(2, { Mars: [2, 5] }), "mahapurusha-ruchaka").present).toBe(false)
  })

  it("Sunapha, Anapha, Durudhara ignore the Sun and the nodes", () => {
    const ys = run(0, { Moon: [0, 5], Sun: [1, 5], Rahu: [11, 5], Mars: [1, 2] })
    expect([find(ys, "sunapha").present, find(ys, "anapha").present, find(ys, "durudhara").present]).toEqual([true, false, false])
    const both = run(0, { Moon: [0, 5], Mars: [1, 2], Venus: [11, 2] })
    expect(find(both, "durudhara").present).toBe(true)
  })

  it("Kemadruma and its cancellation (a planet with the Moon or in a kendra from the Lagna or Moon)", () => {
    const lone: Placement = { Sun: [3, 5], Moon: [0, 5], Mars: [2, 5], Mercury: [4, 5], Jupiter: [5, 5], Venus: [8, 5], Saturn: [10, 5], Rahu: [2, 20] }
    const k = find(detectYogas(0, positions(lone)), "kemadruma")
    expect([k.present, k.cancellation]).toEqual([true, null])
    const c = find(detectYogas(0, positions({ ...lone, Saturn: [9, 5] })), "kemadruma")
    expect(c.present).toBe(false)
    expect(c.cancellation).toMatch(/Saturn/)
  })

  it("Vesi reports the benefic or malefic variant", () => {
    const shubha = find(run(0, { Sun: [3, 5], Jupiter: [4, 5], Mercury: [6, 5], Mars: [6, 6], Venus: [6, 7] }), "vesi")
    expect(shubha.present).toBe(true)
    expect(shubha.evidence!.at(-1)).toMatch(/Shubha/)
    const papa = find(run(0, { Sun: [3, 5], Saturn: [4, 5], Mercury: [6, 5], Mars: [6, 6], Venus: [6, 7] }), "vesi")
    expect(papa.evidence!.at(-1)).toMatch(/Papa/)
  })

  it("Adhi: two or more benefics in the 6th–8th from the Moon or the Lagna", () => {
    expect(find(run(3, { Moon: [0, 5], Mercury: [5, 5], Jupiter: [6, 5] }), "adhi").present).toBe(true)
    expect(find(run(3, { Moon: [0, 5], Mercury: [5, 5], Jupiter: [2, 5] }), "adhi").present).toBe(false)
    // Mercury and Venus qualify; with Mars beside it Mercury is a malefic and only Venus is left.
    expect(find(run(3, { Moon: [0, 5], Mercury: [5, 5], Jupiter: [2, 5], Venus: [7, 5] }), "adhi").present).toBe(true)
    expect(find(run(3, { Moon: [0, 5], Mercury: [5, 5], Mars: [5, 9], Jupiter: [2, 5], Venus: [7, 5] }), "adhi").present).toBe(false)
  })

  it("Amala: a benefic (waxing Moon included) in the 10th from the Lagna or the Moon", () => {
    // Waxing Moon (90° ahead of the Sun) in the 10th from an Aries Lagna.
    expect(find(run(0, { Sun: [6, 0], Moon: [9, 0], Jupiter: [5, 1], Venus: [8, 1], Mercury: [7, 1] }), "amala").present).toBe(true)
    // Waning Moon there does not count.
    expect(find(run(0, { Sun: [11, 0], Moon: [9, 0], Jupiter: [5, 1], Venus: [8, 1], Mercury: [10, 20] }), "amala").present).toBe(false)
  })

  it("Lakshmi: 9th lord and Venus in own or exaltation signs in kendras or trikonas", () => {
    expect(find(run(0, { Jupiter: [3, 5], Venus: [6, 5] }), "lakshmi").present).toBe(true)
    expect(find(run(0, { Jupiter: [3, 5], Venus: [2, 5] }), "lakshmi").present).toBe(false)
  })

  it("Saraswati: Jupiter, Venus, Mercury in kendra/trikona/2nd with Jupiter well placed", () => {
    expect(find(run(0, { Jupiter: [8, 5], Venus: [4, 5], Mercury: [1, 5] }), "saraswati").present).toBe(true)
    expect(find(run(0, { Jupiter: [2, 5], Venus: [4, 5], Mercury: [1, 5] }), "saraswati").present).toBe(false)
  })

  it("Shubha and Papa Kartari on the Lagna", () => {
    const s = run(0, { Jupiter: [1, 5], Venus: [11, 5], Rahu: [4, 5], Mercury: [4, 1] })
    expect([find(s, "shubha-kartari").present, find(s, "papa-kartari").present]).toEqual([true, false])
    const p = run(0, { Saturn: [1, 5], Mars: [11, 5], Rahu: [4, 5] })
    expect(find(p, "papa-kartari").present).toBe(true)
  })

  it("Dharma-Karmadhipati: 9th and 10th lords together outside the 6th, 8th, 12th", () => {
    expect(find(run(0, { Jupiter: [4, 5], Saturn: [4, 9] }), "dharma-karmadhipati").present).toBe(true)
    expect(find(run(0, { Jupiter: [5, 5], Saturn: [5, 9] }), "dharma-karmadhipati").present).toBe(false)
    // Taurus Lagna: Saturn rules both; in Capricorn (house 9).
    expect(find(run(1, { Saturn: [9, 5] }), "dharma-karmadhipati").present).toBe(true)
  })

  it("Harsha, Sarala, Vimala: lords of the 6th, 8th, 12th in a dusthana", () => {
    const ys = run(0, { Mercury: [7, 5], Mars: [4, 5], Jupiter: [11, 5] })
    expect([find(ys, "viparita-harsha").present, find(ys, "viparita-sarala").present, find(ys, "viparita-vimala").present]).toEqual([true, false, true])
    expect(find(ys, "viparita-raja").present).toBe(true)
  })

  it("Neecha Bhanga: cancelled by the sign lord's aspect alone (Phaladeepika 7.28)", () => {
    // Taurus Lagna, Sun debilitated in Libra; Venus in Aries aspects Libra; Venus and Mars not in kendras.
    const place: Placement = { Sun: [6, 5], Moon: [4, 5], Mars: [2, 5], Mercury: [6, 20], Jupiter: [8, 5], Venus: [0, 5], Saturn: [10, 5], Rahu: [2, 25] }
    const on = find(detectYogas(1, positions(place)), "neecha-bhanga-raja")
    expect(on.present).toBe(true)
    expect(on.evidence!.join(" ")).toMatch(/aspected by its sign lord Venus/)
    const off = find(detectYogas(1, positions({ ...place, Venus: [11, 5] })), "neecha-bhanga-raja")
    expect(off.present).toBe(false)
    expect(off.evidence!.join(" ")).toMatch(/no cancellation/)
  })

  it("Kaal Sarp reports the type by Rahu's house", () => {
    const place: Placement = { Sun: [1, 5], Moon: [2, 5], Mars: [3, 5], Mercury: [1, 20], Jupiter: [4, 5], Venus: [2, 20], Saturn: [5, 5], Rahu: [0, 1] }
    const y = find(detectYogas(0, positions(place)), "kaal-sarp")
    expect(y.present).toBe(true)
    expect(y.description).toMatch(/Anant/)
  })
})

describe("every yoga is documented", () => {
  const chart = computeBirthChart({
    name: "Yoga test",
    date: "1990-06-15",
    time: "09:50:00",
    place: { name: "Mumbai", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" },
  } as BirthInput)
  it("unique ids, a rule and a status; sourced rules are 'checked', unsourced ones 'requires-validation'", () => {
    const ids = chart.yogas.map((y) => y.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const y of chart.yogas) {
      expect(y.rule, y.name).toBeTruthy()
      if (!y.source) expect(y.status, y.name).toBe("requires-validation")
      else expect(["checked", "requires-validation"]).toContain(y.status)
    }
  })
  it("keeps every yoga name from before 1.6.0", () => {
    const before = [
      "Gaja Kesari", "Budha-Aditya", "Chandra-Mangala", "Ruchaka (Mahapurusha)", "Bhadra (Mahapurusha)", "Hamsa (Mahapurusha)",
      "Malavya (Mahapurusha)", "Sasa (Mahapurusha)", "Sunapha", "Anapha", "Durudhara", "Kemadruma", "Vesi", "Vasi", "Ubhayachari",
      "Adhi", "Amala", "Raja Yoga", "Viparita Raja", "Parivartana", "Neecha Bhanga Raja", "Kaal Sarp",
    ]
    const names = chart.yogas.map((y) => y.name)
    for (const n of before) expect(names).toContain(n)
  })
})
