/**
 * Phase 4: dashas. Book values (P.V.R. Narasimha Rao for Vimshottari balances, K.N. Rao
 * for Chara dasha) and a numbers-only PyJHora cross-check for full Vimshottari and
 * Yogini antardasha tables. See fixtures/dasha-references.json for sources.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { computeBirthChart } from "../chart"
import { SIGNS, VIMSHOTTARI_ORDER, VIMSHOTTARI_YEARS, type PlanetId } from "../constants"
import {
  activePeriods,
  charaChildren,
  charaDasha,
  charaDashaYears,
  charaSequenceForward,
  DASHA_YEARS,
  expandVimshottari,
  vimshottariChildren,
  vimshottariDasha,
  YOGINIS,
  yoginiChildren,
  yoginiDasha,
  type CharaInput,
  type DashaPeriod,
} from "../dasha"
import type { BirthChart } from "../types"

const REF = JSON.parse(readFileSync(join(__dirname, "fixtures", "dasha-references.json"), "utf8"))
const DAY = 86400000
const jd = (iso: string) => Date.parse(iso) / DAY + 2440587.5
const signIndex = (name: string) => SIGNS.findIndex((s) => s.name === name)

function chartOf(input: { date: string; time: string; latitude: number; longitude: number; timezone?: string; utcOffsetMinutes?: number }, options = {}): BirthChart {
  return computeBirthChart(
    {
      name: "ref",
      gender: "other",
      date: input.date,
      time: input.time,
      place: { name: "ref", latitude: input.latitude, longitude: input.longitude, timezone: input.timezone ?? "UTC" },
      ...(input.utcOffsetMinutes !== undefined ? { utcOffsetMinutes: input.utcOffsetMinutes } : {}),
    },
    options,
  )
}

function charaInputOf(c: BirthChart, ascSign = c.ascendant.sign): CharaInput {
  return {
    ascSign,
    planetSigns: Object.fromEntries(c.planets.map((p) => [p.id, p.sign])) as Record<PlanetId, number>,
    planetDegrees: Object.fromEntries(c.planets.map((p) => [p.id, p.degree])) as Record<PlanetId, number>,
  }
}

/** Every level tiles its parent exactly: first child starts at the parent's start, children are contiguous, last ends at its end. */
function expectTiles(parent: DashaPeriod, children: DashaPeriod[]) {
  expect(children[0].start).toBe(parent.start)
  expect(children[children.length - 1].end).toBe(parent.end)
  for (let i = 1; i < children.length; i++) expect(children[i].start).toBe(children[i - 1].end)
  expect(children.reduce((s, c) => s + c.years, 0)).toBeCloseTo(parent.years, 9)
}

// ---------------------------------------------------------------- Vimshottari

describe("Vimshottari: book balances (P.V.R. Narasimha Rao, ch. 16.4)", () => {
  for (const c of REF.vimshottariBalances.cases) {
    it(`${c.id}: ${c.lord} dasha at birth${c.balance ? `, balance ${c.balance.join("y ")}d` : ""}`, () => {
      const v = chartOf(c.input).dashas.vimshottari
      const atBirth = v.periods[0]
      expect(atBirth.lord).toBe(c.lord)
      if (c.balance) {
        const [y, m, d] = c.balance
        const bookYears = y + m / 12 + d / 360
        // The book rounds to whole days; allow 1.5 days (Moon position differences included).
        expect(Math.abs(v.balanceYears - bookYears) * 360).toBeLessThan(1.5)
      }
    })
  }
})

describe("Vimshottari and Yogini: PyJHora cross-check (sidereal year)", () => {
  // Differences come from the Moon's longitude (about 1″ between the two ephemerides moves
  // a boundary by up to about an hour); allow 3 hours on boundaries up to 120 years out.
  const TOL_DAYS = 3 / 24
  for (const c of REF.pyjhoraCrossCheck.cases) {
    it(`${c.id}: every antardasha lord and start`, () => {
      const chart = chartOf(c.input, { dashaYear: "sidereal" })
      for (const sys of ["vimshottari", "yogini"] as const) {
        const ours: [string, string, number][] = chart.dashas[sys].periods.flatMap((md) => md.sub!.map((ad) => [md.lord, ad.lord, jd(ad.start)] as [string, string, number]))
        const ref: [string, string, number][] = c[sys]
        // Align on the first reference row (the two may start their lists at different periods).
        const k = ours.findIndex((o) => o[0] === ref[0][0] && o[1] === ref[0][1] && Math.abs(o[2] - ref[0][2]) < 1)
        expect(k, `${sys}: first reference row found`).toBeGreaterThanOrEqual(0)
        const n = Math.min(ref.length, ours.length - k)
        expect(n).toBeGreaterThanOrEqual(Math.min(ref.length, 81))
        for (let i = 0; i < n; i++) {
          expect([ours[k + i][0], ours[k + i][1]]).toEqual([ref[i][0], ref[i][1]])
          expect(Math.abs(ours[k + i][2] - ref[i][2])).toBeLessThan(TOL_DAYS)
        }
      }
    })
  }
})

describe("Vimshottari rules", () => {
  const birth = new Date("2000-01-01T00:00:00Z")
  const moonLon = 13.3333333 * 3 + 6.6666667 // middle of Rohini → Moon dasha, half elapsed

  it("each mahadasha has its Vimshottari length and the cycle is 120 years", () => {
    const v = vimshottariDasha(moonLon, birth)
    expect(v.periods.map((p) => p.lord)).toEqual(["Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury", "Ketu", "Venus", "Sun"])
    for (const p of v.periods) {
      expect(p.years).toBeCloseTo(VIMSHOTTARI_YEARS[p.lord as PlanetId], 9)
      expect((Date.parse(p.end) - Date.parse(p.start)) / DAY / 365.25).toBeCloseTo(p.years, 6)
    }
    expect(v.balanceYears).toBeCloseTo(5, 6)
  })

  it("levels 1–5 tile their parents, start with the parent's lord and follow the Vimshottari order", () => {
    const deep = expandVimshottari(vimshottariDasha(moonLon, birth).periods, 5)
    let checked = 0
    const walk = (p: DashaPeriod, level: number) => {
      if (level === 5) return expect(p.sub).toBeUndefined()
      expect(p.sub).toHaveLength(9)
      expectTiles(p, p.sub!)
      const i0 = VIMSHOTTARI_ORDER.indexOf(p.lord as PlanetId)
      expect(p.sub!.map((s) => s.lord)).toEqual(VIMSHOTTARI_ORDER.map((_, i) => VIMSHOTTARI_ORDER[(i0 + i) % 9]))
      checked++
      // Walk one branch per level fully plus the first child, to keep the test fast.
      walk(p.sub![0], level + 1)
      if (level < 3) walk(p.sub![8], level + 1)
    }
    for (const md of deep) walk(md, 1)
    expect(checked).toBeGreaterThan(9 * 4)
  })

  it("a prana (level 5) lasts about Sun–Sun–Sun–Sun–Sun = 6⁵/120⁴ years", () => {
    const sun = vimshottariDasha(13.3333333 * 2 + 1, birth).periods[0] // Krittika → Sun
    let p = sun
    for (let l = 2; l <= 5; l++) p = vimshottariChildren(p)[0]
    expect(p.lord).toBe("Sun")
    expect(p.years).toBeCloseTo(6 ** 5 / 120 ** 4, 12)
  })

  it("the dasha year option scales every boundary; the balance in years does not change", () => {
    const base = vimshottariDasha(moonLon, birth, 2, DASHA_YEARS.julian.days)
    for (const id of ["sidereal", "tropical", "savana"] as const) {
      const v = vimshottariDasha(moonLon, birth, 2, DASHA_YEARS[id].days)
      expect(v.balanceYears).toBe(base.balanceYears)
      // Birth falls at the same fraction of the first mahadasha.
      const f = (x: DashaPeriod) => (birth.getTime() - Date.parse(x.start)) / (Date.parse(x.end) - Date.parse(x.start))
      expect(f(v.periods[0])).toBeCloseTo(f(base.periods[0]), 9)
      const days = (Date.parse(v.periods[8].end) - Date.parse(v.periods[0].start)) / DAY
      expect(days).toBeCloseTo(120 * DASHA_YEARS[id].days, 3)
    }
  })

  it("charts default to the Julian year and record the dasha year", () => {
    const input = { date: "1990-06-15", time: "09:50", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" }
    const a = chartOf(input)
    const b = chartOf(input, { dashaYear: "savana" })
    expect(a.meta.dashaYear).toBe("julian")
    expect(b.meta.dashaYear).toBe("savana")
    const span = (c: BirthChart) => (Date.parse(c.dashas.chara.periods[0].end) - Date.parse(c.dashas.chara.periods[0].start)) / DAY / c.dashas.chara.periods[0].years
    expect(span(a)).toBeCloseTo(365.25, 3)
    expect(span(b)).toBeCloseTo(360, 3)
    expect(b.dashas.yogini.balanceYears).toBe(a.dashas.yogini.balanceYears)
  })

  it("activePeriods walks into derived deeper levels", () => {
    const deep = expandVimshottari(vimshottariDasha(moonLon, birth).periods, 5)
    const chain = activePeriods(deep, new Date("2031-03-05T00:00:00Z"))
    expect(chain).toHaveLength(5)
    for (const p of chain) expect(p.start <= "2031-03-05T00:00:00.000Z" && "2031-03-05T00:00:00.000Z" < p.end).toBe(true)
  })
})

// ---------------------------------------------------------------- Yogini

describe("Yogini rules", () => {
  it("starting yogini is (nakshatra number + 3) mod 8, remainder 1 = Mangala", () => {
    const birth = new Date("2000-01-01T00:00:00Z")
    for (let n = 1; n <= 27; n++) {
      const lon = (n - 1) * (360 / 27) + 0.01
      const r = (n + 3) % 8
      const expected = YOGINIS[(r === 0 ? 8 : r) - 1].name
      expect(yoginiDasha(lon, birth).periods[0].lord, `nakshatra ${n}`).toBe(expected)
    }
  })

  it("covers 120 years from birth; antardashas start with the mahadasha yogini and tile it", () => {
    const birth = new Date("2000-01-01T00:00:00Z")
    const y = yoginiDasha(100, birth)
    expect(Date.parse(y.periods[y.periods.length - 1].end)).toBeGreaterThanOrEqual(birth.getTime() + 120 * 365.25 * DAY - 1)
    for (const md of y.periods) {
      expect(md.sub![0].lord).toBe(md.lord)
      expectTiles(md, md.sub!)
      expect(yoginiChildren(md)).toEqual(md.sub)
    }
  })
})

// ---------------------------------------------------------------- Chara (K.N. Rao)

describe("Chara dasha: K.N. Rao's examples", () => {
  for (const c of REF.charaKNRao.cases) {
    it(`${c.id}: years per sign as printed`, () => {
      const chart = chartOf(c.input)
      const input = charaInputOf(chart)
      for (const [sign, years] of c.years as [string, number][]) expect(charaDashaYears(signIndex(sign), input), sign).toBe(years)
      if (chart.ascendant.signName === c.lagna) {
        // Lagna agrees: the dasha sequence itself must match too.
        expect(chart.dashas.chara.periods.slice(0, c.years.length).map((p) => [p.lord, p.years])).toEqual(c.years)
      }
    })
  }

  it("lagnas agree with the book except Elizabeth II (documented)", () => {
    for (const c of REF.charaKNRao.cases) {
      const lagna = chartOf(c.input).ascendant.signName
      if (c.id === "elizabeth-ii") expect(lagna).toBe("Sagittarius")
      else expect(lagna, c.id).toBe(c.lagna)
    }
  })

  it("Elizabeth II with Rao's Capricorn lagna: first cycle from birth, second cycle repeats the years (Capricorn 1994–96)", () => {
    const c = REF.charaKNRao.cases.find((x: { id: string }) => x.id === "elizabeth-ii")
    const chart = chartOf(c.input)
    const d = charaDasha(charaInputOf(chart, signIndex("Capricorn")), new Date(chart.meta.utc))
    expect(d.direction).toBe("reverse")
    expect(d.periods.slice(0, 12).map((p) => [p.lord, p.years])).toEqual(c.years)
    const second = d.periods[12]
    expect(second.lord).toBe("Capricorn")
    expect(second.years).toBe(2)
    expect(new Date(second.start).getUTCFullYear()).toBe(c.secondCycle.startYear)
    expect(new Date(second.end).getUTCFullYear()).toBe(c.secondCycle.endYear)
  })

  it("1967 chart: Sagittarius mahadasha (from May 1986) begins with the Scorpio antardasha", () => {
    const c = REF.charaKNRao.cases.find((x: { id: string }) => x.id === "chart1-1967")
    const chart = chartOf(c.input)
    const sg = chart.dashas.chara.periods.find((p) => p.lord === c.firstAntardasha.mahadasha)!
    expect(sg.start.slice(0, 7)).toBe("1986-05")
    expect(sg.sub![0].lord).toBe(c.firstAntardasha.sign)
    expect(chart.dashas.chara.direction).toBe("forward")
  })

  it("Exercise One: Scorpio antardashas run in reverse and end with Scorpio", () => {
    const md = { lord: "Scorpio", start: "1962-01-01T00:00:00.000Z", end: "1972-01-01T00:00:00.000Z", years: 10 }
    expect(charaChildren(md).map((p) => p.lord)).toEqual(REF.charaKNRao.exerciseOne.antardashas)
  })
})

describe("Chara dasha rules", () => {
  const allIn = (sign: number): Record<PlanetId, number> =>
    ({ Sun: sign, Moon: sign, Mars: sign, Mercury: sign, Jupiter: sign, Venus: sign, Saturn: sign, Rahu: sign, Ketu: sign })
  const degrees = (): Record<PlanetId, number> => ({ Sun: 10, Moon: 10, Mars: 10, Mercury: 10, Jupiter: 10, Venus: 10, Saturn: 10, Rahu: 10, Ketu: 10 })

  it("sequence direction: direct for Aries, Leo, Virgo, Libra, Aquarius, Pisces", () => {
    expect(SIGNS.map((_, i) => charaSequenceForward(i))).toEqual([true, false, false, false, true, true, true, false, false, false, true, true])
  })

  it("no year is added for an exalted lord or taken off for a debilitated one; years stay within 1–12", () => {
    // Jupiter debilitated in Capricorn: Sagittarius counts Sg→Cp = 2, minus 1 = 1 (not 0).
    const signs = { ...allIn(5), Jupiter: 9 }
    expect(charaDashaYears(8, { ascSign: 0, planetSigns: signs, planetDegrees: degrees() })).toBe(1)
    // Sun exalted in Aries: Leo counts in reverse Le→Ar = 5, minus 1 = 4 (not 5).
    expect(charaDashaYears(4, { ascSign: 0, planetSigns: { ...allIn(5), Sun: 0 }, planetDegrees: degrees() })).toBe(4)
    for (let s = 0; s < 12; s++)
      for (let l = 0; l < 12; l++) {
        const signsAll = Object.fromEntries(Object.keys(allIn(0)).map((p) => [p, l])) as Record<PlanetId, number>
        const y = charaDashaYears(s, { ascSign: 0, planetSigns: signsAll, planetDegrees: degrees() })
        expect(y).toBeGreaterThanOrEqual(1)
        expect(y).toBeLessThanOrEqual(12)
      }
  })

  it("Scorpio: one lord inside → count to the other; both inside → 12", () => {
    const base = allIn(0)
    expect(charaDashaYears(7, { ascSign: 0, planetSigns: { ...base, Mars: 7, Ketu: 9 }, planetDegrees: degrees() })).toBe(2) // Sc→Cp forward = 3 − 1
    expect(charaDashaYears(7, { ascSign: 0, planetSigns: { ...base, Ketu: 7, Mars: 9 }, planetDegrees: degrees() })).toBe(2)
    expect(charaDashaYears(7, { ascSign: 0, planetSigns: { ...base, Ketu: 7, Mars: 7 }, planetDegrees: degrees() })).toBe(12)
  })

  it("Scorpio, both lords outside: a lord with company beats one alone; otherwise the higher degree", () => {
    // Mars alone in Capricorn (9), Ketu with the others in Aries (0).
    const signs = { ...allIn(0), Mars: 9, Ketu: 0 }
    expect(charaDashaYears(7, { ascSign: 0, planetSigns: signs, planetDegrees: degrees() })).toBe(5) // to Ketu in Aries: Sc→Ar forward = 6 − 1
    // Both alone: Mars in Capricorn (20°), Ketu in Cancer (5°), the rest in Taurus.
    const alone = { ...allIn(1), Mars: 9, Ketu: 3 }
    expect(charaDashaYears(7, { ascSign: 0, planetSigns: alone, planetDegrees: { ...degrees(), Mars: 20, Ketu: 5 } })).toBe(2) // Mars
    expect(charaDashaYears(7, { ascSign: 0, planetSigns: alone, planetDegrees: { ...degrees(), Mars: 5, Ketu: 20 } })).toBe(8) // Ketu: Sc→Cn = 9 − 1
  })

  it("antardashas: twelve equal parts in the sign's own direction, ending with the sign", () => {
    for (let s = 0; s < 12; s++) {
      const md = { lord: SIGNS[s].name, start: "2000-01-01T00:00:00.000Z", end: "2012-01-01T00:00:00.000Z", years: 12 }
      const sub = charaChildren(md)
      expect(sub).toHaveLength(12)
      expectTiles(md, sub)
      expect(sub[11].lord).toBe(SIGNS[s].name)
      const step = charaSequenceForward(s) ? 1 : 11
      expect(sub[0].lord).toBe(SIGNS[(s + step) % 12].name)
      for (const p of sub) expect(p.years).toBeCloseTo(1, 12)
    }
  })

  it("later cycles repeat the first cycle's years and the dasha covers 120 years from birth", () => {
    const chart = chartOf({ date: "1990-06-15", time: "09:50", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" })
    const p = chart.dashas.chara.periods
    expect(p[0].start).toBe(chart.meta.utc)
    for (let i = 12; i < p.length; i++) {
      expect(p[i].lord).toBe(p[i - 12].lord)
      expect(p[i].years).toBe(p[i - 12].years)
    }
    expect(Date.parse(p[p.length - 1].end)).toBeGreaterThanOrEqual(Date.parse(chart.meta.utc) + 120 * 365.25 * DAY - 1)
  })
})
