/**
 * Phase 8 tests: the rule catalogue, the condition interpreter on constructed facts, and the
 * timing engine on a real chart (every claim in a window's breakdown is re-checked).
 */
import { describe, expect, it } from "vitest"
import { computeBirthChart } from "../chart"
import { PLANET_IDS, SIGNS, type PlanetId } from "../constants"
import { siderealLongitude } from "../ephemeris"
import { houseFrom } from "../math"
import { RULES, type Condition } from "../prediction/catalogue"
import { computePredictions } from "../prediction/engine"
import { evaluate, significators, transitSigns } from "../prediction/evaluate"
import { yogakarakas, type ChartFacts } from "../prediction/facts"
import type { BirthInput, Dignity } from "../types"

/** Facts from sign placements; dignity, navamsa, combustion and benefics as given (defaults neutral). */
function facts(asc: number, signs: Partial<Record<PlanetId, number>>, extra: Partial<ChartFacts> = {}): ChartFacts {
  const base: Record<PlanetId, number> = { Sun: 0, Moon: 3, Mars: 4, Mercury: 0, Jupiter: 8, Venus: 1, Saturn: 10, Rahu: 2, Ketu: 8, ...signs }
  const pick = <T>(fn: (id: PlanetId) => T) => Object.fromEntries(PLANET_IDS.map((id) => [id, fn(id)])) as Record<PlanetId, T>
  return {
    ascSign: asc,
    moonSign: base.Moon,
    sign: base,
    navamsa: pick((id) => base[id]),
    house: pick((id) => houseFrom(asc, base[id])),
    dignity: pick(() => "neutral" as Dignity),
    combust: pick(() => false),
    benefic: { Sun: false, Moon: true, Mars: false, Mercury: true, Jupiter: true, Venus: true, Saturn: false, Rahu: false, Ketu: false },
    rupas: {},
    ...extra,
  }
}
const rule = (id: string) => RULES.find((r) => r.id === id)!
const natal = (id: string, f: ChartFacts) => evaluate(f, (rule(id) as { when: Condition }).when)

describe("rule catalogue", () => {
  it("ids are unique and every rule states its text, effect, weight and status", () => {
    const ids = RULES.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const r of RULES) {
      expect(r.text.length, r.id).toBeGreaterThan(10)
      expect([1, 2, 3]).toContain(r.weight)
      if (!r.source) expect(r.status, r.id).toBe("requires-validation")
      expect(r.id.startsWith(r.category === "marriage" ? "MAR-" : "CAR-"), r.id).toBe(true)
    }
  })
  it("covers natal, period and transit rules for both categories", () => {
    for (const c of ["marriage", "career"]) for (const k of ["natal", "dasha", "transit"]) expect(RULES.some((r) => r.category === c && r.kind === k), `${c} ${k}`).toBe(true)
  })
})

describe("condition interpreter", () => {
  it("MAR-N-02: 7th lord in own sign, or in the 7th (Phaladeepika 10.6)", () => {
    // Aries Lagna: Venus rules the 7th (Libra).
    expect(natal("MAR-N-02", facts(0, { Venus: 6 })).holds).toBe(true) // in the 7th
    expect(natal("MAR-N-02", facts(0, { Venus: 1 }, { dignity: { ...facts(0, {}).dignity, Venus: "own" } })).holds).toBe(true)
    expect(natal("MAR-N-02", facts(0, { Venus: 2 })).holds).toBe(false)
  })
  it("MAR-N-04: 7th lord debilitated, in an enemy sign or combust", () => {
    const f = facts(0, { Venus: 5 })
    expect(natal("MAR-N-04", f).holds).toBe(false)
    expect(natal("MAR-N-04", { ...f, dignity: { ...f.dignity, Venus: "debilitated" } }).holds).toBe(true)
    expect(natal("MAR-N-04", { ...f, combust: { ...f.combust, Venus: true } }).holds).toBe(true)
  })
  it("MAR-N-05: malefic on the 7th only when no benefic occupies or aspects it", () => {
    // Aries Lagna, Saturn in Libra (7th); Jupiter in Taurus aspects Virgo, Scorpio and Capricorn, not Libra.
    const f = facts(0, { Saturn: 6, Jupiter: 1, Venus: 4, Mercury: 4, Moon: 4 })
    expect(natal("MAR-N-05", f).holds).toBe(true)
    // Jupiter in Aries aspects Libra (7th from it): the obstruction no longer holds.
    expect(natal("MAR-N-05", { ...f, sign: { ...f.sign, Jupiter: 0 }, house: { ...f.house, Jupiter: 1 } }).holds).toBe(false)
  })
  it("MAR-N-06: Venus hemmed between malefics (Phaladeepika 10.1)", () => {
    const f = facts(0, { Venus: 5, Mars: 4, Saturn: 6, Sun: 5, Rahu: 0, Ketu: 6 })
    const r = natal("MAR-N-06", f)
    expect(r.holds).toBe(true)
    expect(r.evidence.join(" ")).toMatch(/2nd from Venus: .*Saturn/)
  })
  it("MAR-N-07: 7th lord in the 5th, or 5th or 8th lord in the 7th", () => {
    expect(natal("MAR-N-07", facts(0, { Venus: 4 })).holds).toBe(true) // Venus (7th lord) in Leo, 5th
    expect(natal("MAR-N-07", facts(0, { Sun: 6 })).holds).toBe(true) // Sun (5th lord) in Libra
    expect(natal("MAR-N-07", facts(0, { Venus: 2, Sun: 0, Mars: 4 })).holds).toBe(false)
  })
  it("CAR-N-02: 10th lord in a dusthana", () => {
    // Aries Lagna: Saturn rules the 10th; in Virgo (6th).
    expect(natal("CAR-N-02", facts(0, { Saturn: 5 })).holds).toBe(true)
    expect(natal("CAR-N-02", facts(0, { Saturn: 9 })).holds).toBe(false)
  })
})

describe("significators and transit signs", () => {
  it("resolves lords, occupants, aspects, dispositors and yogakarakas", () => {
    const f = facts(1, { Saturn: 4, Mars: 7, Venus: 1, Jupiter: 7 }) // Taurus Lagna
    const s = significators(f, [{ lordOf: 7 }, { occupantsOf: 7 }, { aspectersOf: 7 }, { dispositorOf: { lordOf: 7 }, varga: "D1" }])
    expect(s.get("Mars")).toContain("lord of 7")
    expect(s.get("Jupiter")).toContain("in house 7")
    expect(s.get("Venus")).toContain("aspects house 7") // Venus in Taurus aspects Scorpio
    expect(s.get("Mars")).toContain("lord of the sign of Mars (lord of 7)")
    expect(yogakarakas(f)).toEqual(["Saturn"]) // Saturn rules the 9th and 10th from Taurus
  })
  it("trine and Moon-relative transit signs", () => {
    const f = facts(0, { Venus: 2, Moon: 3 })
    expect(transitSigns(f, { trineTo: { lordOf: 7 }, varga: "D1" }).signs).toEqual([2, 6, 10])
    expect(transitSigns(f, { fromMoon: [3, 11] }).signs).toEqual([5, 1])
  })
})

describe("timing engine on a real chart", () => {
  const chart = computeBirthChart({
    name: "Prediction",
    date: "1990-06-15",
    time: "09:50:00",
    place: { name: "Mumbai", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" },
  } as BirthInput)
  const from = new Date("2008-06-15T00:00:00Z")
  const to = new Date("2030-06-15T00:00:00Z")
  const report = computePredictions(chart, { from, to })

  it("is deterministic", () => {
    expect(computePredictions(chart, { from, to })).toEqual(report)
  })

  it("every window: inside the range and its antardasha, score = Σ components, ranked, needs period support", () => {
    const ads = chart.dashas.vimshottari.periods.flatMap((md) => (md.sub ?? []).map((ad) => ({ md: md.lord, ad: ad.lord, start: Date.parse(ad.start), end: Date.parse(ad.end) })))
    for (const c of report.categories) {
      expect(c.windows.length, c.category).toBeGreaterThan(0)
      let last = Infinity
      for (const w of c.windows) {
        const s = Date.parse(w.start)
        const e = Date.parse(w.end)
        expect(s).toBeGreaterThanOrEqual(from.getTime())
        expect(e).toBeLessThanOrEqual(to.getTime())
        expect(ads.some((a) => a.md === w.mahadasha && a.ad === w.antardasha && a.start <= s + 1 && e <= a.end + 1)).toBe(true)
        expect(w.score).toBeCloseTo(w.components.reduce((x, k) => x + k.points, 0), 2)
        expect(w.score).toBeLessThanOrEqual(last)
        last = w.score
        expect(w.components.some((k) => RULES.find((r) => r.id === k.ruleId)!.kind === "dasha" && k.points > 0)).toBe(true)
      }
    }
  })

  it("every transit claim in a window holds at the window's midpoint (independent recomputation)", () => {
    for (const c of report.categories) {
      for (const w of c.windows) {
        const mid = new Date((Date.parse(w.start) + Date.parse(w.end)) / 2)
        for (const k of w.components) {
          const r = RULES.find((x) => x.id === k.ruleId)!
          if (r.kind !== "transit") continue
          const planet = k.detail.split(" ")[0] as PlanetId
          const sign = Math.floor(siderealLongitude(mid, planet, chart.meta.ayanamsa, chart.meta.nodeType) / 30)
          // The rule's target signs, recomputed from the chart:
          const want = r.signs
          const base =
            "fromMoon" in want
              ? want.fromMoon.map((h) => (chart.planets.find((p) => p.id === "Moon")!.sign + h - 1) % 12)
              : (() => {
                  const lord = "planet" in want.trineTo ? want.trineTo.planet : SIGNS[(chart.ascendant.sign + want.trineTo.lordOf - 1) % 12].lord
                  const s0 = want.varga === "D9" ? chart.vargas.D9.planets[lord] : chart.planets.find((p) => p.id === lord)!.sign
                  return [0, 4, 8].map((x) => (s0 + x) % 12)
                })()
          expect(base, `${r.id}: ${planet} in ${SIGNS[sign].name}`).toContain(sign)
        }
      }
    }
  })

  it("period components name the window's own dasha lords", () => {
    for (const c of report.categories)
      for (const w of c.windows)
        for (const k of w.components) {
          if (RULES.find((r) => r.id === k.ruleId)!.kind !== "dasha") continue
          const lord = k.detail.split(" ")[1]
          expect([w.mahadasha, w.antardasha]).toContain(lord)
        }
  })

  it("career: profession from the navamsa lord of the 10th lord (Phaladeepika 5.1)", () => {
    const career = report.categories.find((c) => c.category === "career")!
    const tenthLord = SIGNS[(chart.ascendant.sign + 9) % 12].lord
    expect(career.profession![0]).toMatchObject({ from: "Lagna", tenthLord, navamsaLord: SIGNS[chart.vargas.D9.planets[tenthLord]].lord })
    for (const w of career.changes) expect(w.components.every((k) => k.effect === "change")).toBe(true)
  })

  it("natal promise is the signed sum of the rules that hold", () => {
    for (const c of report.categories) {
      const sum = (e: string) => c.natal.rules.filter((r) => r.holds && r.effect === e).reduce((s, r) => s + r.weight, 0)
      expect(c.natal.net).toBe(sum("supportive") - sum("obstructive"))
      for (const r of c.natal.rules) expect(r.evidence.length).toBeGreaterThan(0)
    }
  })

  it("a transit is counted once even when two rules describe it", () => {
    for (const c of report.categories)
      for (const w of c.windows) {
        const transit = w.components.filter((k) => RULES.find((r) => r.id === k.ruleId)!.kind === "transit").map((k) => k.detail.split(" ")[0] + k.detail.slice(k.detail.indexOf("(") >= 0 ? 0 : 0))
        expect(new Set(transit).size).toBe(transit.length)
      }
  })

  it("rejects an empty range", () => {
    expect(() => computePredictions(chart, { from: to, to: from })).toThrow(RangeError)
  })
})
