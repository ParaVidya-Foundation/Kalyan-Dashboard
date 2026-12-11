/**
 * Phase 3 tests: Shadbala and Bhava Bala.
 *
 * 1. Mean longitudes (Cheshta Bala input) against the ephemeris.
 * 2. Every Shadbala component against two worked book examples (fixtures/shadbala-books.json),
 *    with the documented exceptions listed in EXCEPTIONS below.
 * 3. Rule-level unit tests for each component and for Bhava Bala.
 */
import * as A from "astronomy-engine"
import { describe, expect, it } from "vitest"
import { computeBirthChart } from "../chart"
import { SEVEN_PLANETS, type SevenPlanet } from "../constants"
import { sphutaDrishti } from "../drishti"
import { meanLongitude, meanSunLongitude, type MeanBody } from "../mean-elements"
import { angleDiff } from "../math"
import {
  abdaMasaLords,
  ayanaBala,
  beneficMap,
  bhavaDigBala,
  bhavaDrishtiBala,
  cheshtaBala,
  digBala,
  drikBala,
  horaLord,
  kranti,
  nathonnathaBala,
  pakshaBala,
  planetaryWars,
  signNature,
  tribhagaLord,
  uchchaBala,
  type PlanetShadbala,
} from "../shadbala"
import BOOKS from "./fixtures/shadbala-books.json"

// ---------------------------------------------------------------------------------------
// 1. Mean longitudes
// ---------------------------------------------------------------------------------------

describe("mean longitudes (Meeus table 31.A) against the ephemeris", () => {
  // The true heliocentric longitude oscillates about the mean one by at most the equation of
  // centre (plus, for Jupiter and Saturn, the great inequality); averaged over a century the
  // difference is near zero. A wrong coefficient would make the average drift.
  const bounds: [MeanBody, A.Body, number, number][] = [
    ["Mercury", A.Body.Mercury, 24.0, 0.05],
    ["Venus", A.Body.Venus, 0.9, 0.05],
    ["Earth", A.Body.Earth, 2.0, 0.05],
    ["Mars", A.Body.Mars, 10.9, 0.1],
    ["Jupiter", A.Body.Jupiter, 6.1, 0.5],
    ["Saturn", A.Body.Saturn, 7.3, 0.8],
  ]
  for (const [start, end] of [[1800, 1900], [1950, 2050], [2100, 2200]]) {
    it(`${start}–${end}: within the equation of centre, centred on the mean`, () => {
      for (const [body, ae, maxDev, maxMean] of bounds) {
        let total = 0
        let n = 0
        for (let ms = Date.UTC(start, 0, 1); ms < Date.UTC(end, 0, 1); ms += 10 * 86400e3) {
          const t = A.MakeTime(new Date(ms))
          const d = angleDiff(A.Ecliptic(A.HelioVector(ae, t)).elon, meanLongitude(body, t.tt / 36525))
          expect(Math.abs(d), `${body} ${new Date(ms).toISOString()}`).toBeLessThan(maxDev)
          total += d
          n++
        }
        expect(Math.abs(total / n), `${body} average`).toBeLessThan(maxMean)
      }
    })
  }
  it("mean Sun is the Earth's mean longitude + 180°", () => {
    expect(meanSunLongitude(0)).toBeCloseTo(280.466457, 6)
  })
})

// ---------------------------------------------------------------------------------------
// 2. Book examples
// ---------------------------------------------------------------------------------------

type Component = keyof (typeof BOOKS.cases)[1]["expected"] | keyof (typeof BOOKS.cases)[0]["expected"]

const read: Record<string, (p: PlanetShadbala) => number> = {
  uchcha: (p) => p.sthana.uchcha,
  saptavargaja: (p) => p.sthana.saptavargaja,
  ojayugma: (p) => p.sthana.ojayugma,
  kendradi: (p) => p.sthana.kendradi,
  drekkana: (p) => p.sthana.drekkana,
  sthana: (p) => p.sthana.total,
  dig: (p) => p.dig,
  nathonnatha: (p) => p.kala.nathonnatha,
  paksha: (p) => p.kala.paksha,
  tribhaga: (p) => p.kala.tribhaga,
  abda: (p) => p.kala.abda,
  masa: (p) => p.kala.masa,
  vara: (p) => p.kala.vara,
  hora: (p) => p.kala.hora,
  ayana: (p) => p.kala.ayana,
  yuddha: (p) => p.kala.yuddha,
  kala: (p) => p.kala.total,
  cheshta: (p) => p.cheshta,
  naisargika: (p) => p.naisargika,
  drik: (p) => p.drik,
  total: (p) => p.total,
}

/** Tolerance per component, virupas. Integer rules must match exactly. */
const TOLERANCE: Record<string, number> = {
  uchcha: 1.0, // book positions differ by up to 3′ (Raman) and the book rounds
  saptavargaja: 0.01,
  ojayugma: 0,
  kendradi: 0,
  drekkana: 0,
  sthana: 1.0,
  dig: 0.5,
  nathonnatha: 0.5, // the book's apparent noon differs by about 3 minutes
  paksha: 0.1,
  tribhaga: 0,
  abda: 0,
  masa: 0,
  vara: 0,
  hora: 0,
  ayana: 0.6,
  yuddha: 0,
  kala: 1.0,
  cheshta: 0.6,
  naisargika: 0.02, // the book rounds 60 × n / 7
  drik: 0.1,
  total: 1.5,
}

/** Documented differences from the books (see the fixture notes and docs/astro-conventions.md). */
const EXCEPTIONS: Record<string, Partial<Record<string, Partial<Record<SevenPlanet, { tolerance: number; reason: string }>>>>> = {
  "raman-standard-1918": {
    dig: { Mars: { tolerance: Infinity, reason: "book value above the 60-virupa maximum (arc not reduced)" } },
    cheshta: {
      Mercury: { tolerance: 4.5, reason: "Surya Siddhanta vs modern mean longitudes" },
      Venus: { tolerance: 1.2, reason: "Surya Siddhanta vs modern mean longitudes" },
    },
    total: {
      Mars: { tolerance: 9, reason: "Dig Bala exception" },
      Mercury: { tolerance: 4.8, reason: "Cheshta Bala exception" },
    },
  },
  "jain-1981": {
    saptavargaja: {
      Sun: { tolerance: 15.01, reason: "book counts the whole moolatrikona sign" },
      Mercury: { tolerance: 15.01, reason: "book counts the whole moolatrikona sign" },
    },
    sthana: { Sun: { tolerance: 15.1, reason: "Saptavargaja exception" }, Mercury: { tolerance: 15.1, reason: "Saptavargaja exception" } },
    yuddha: {
      Mercury: { tolerance: 0.81, reason: "Yuddha Bala not applied" },
      Jupiter: { tolerance: 0.81, reason: "Yuddha Bala not applied" },
    },
    cheshta: {
      Mercury: { tolerance: 4.5, reason: "Surya Siddhanta vs modern mean longitudes" },
      Venus: { tolerance: 1.2, reason: "Surya Siddhanta vs modern mean longitudes" },
    },
    total: {
      Sun: { tolerance: 15.1, reason: "Saptavargaja exception" },
      Mercury: { tolerance: 19, reason: "Saptavargaja, Cheshta and Yuddha exceptions" },
    },
  },
}

describe("Shadbala against worked book examples", () => {
  for (const c of BOOKS.cases) {
    const chart = computeBirthChart(
      {
        name: c.id,
        gender: "other",
        date: c.input.date,
        time: c.input.time,
        utcOffsetMinutes: c.input.utcOffsetMinutes,
        place: { name: c.id, latitude: c.input.latitude, longitude: c.input.longitude, timezone: "Asia/Kolkata" },
      },
      { ayanamsa: c.input.ayanamsa as "raman" | "lahiri" },
    )
    const sb = chart.strength!.shadbala
    for (const [component, values] of Object.entries(c.expected) as [Component, number[]][]) {
      it(`${c.id}: ${component}`, () => {
        SEVEN_PLANETS.forEach((p, i) => {
          const actual = read[component](sb.planets[p])
          const exception = EXCEPTIONS[c.id]?.[component]?.[p]
          const tol = exception?.tolerance ?? TOLERANCE[component]
          const msg = `${BOOKS.books[c.book as "raman" | "jain"]} | ${c.id} | ${component} ${p}: expected ${values[i]}, actual ${actual.toFixed(3)}, tolerance ${tol}${exception ? ` (${exception.reason})` : ""}`
          expect(Math.abs(actual - values[i]), msg).toBeLessThanOrEqual(tol + 1e-9)
        })
      })
    }
    it(`${c.id}: totals are the sum of the six balas`, () => {
      for (const p of SEVEN_PLANETS) {
        const s = sb.planets[p]
        expect(s.total).toBeCloseTo(s.sthana.total + s.dig + s.kala.total + s.cheshta + s.naisargika + s.drik, 9)
        expect(s.rupas).toBeCloseTo(s.total / 60, 12)
      }
    })
  }
  it("jain-1981 reports the Mercury–Jupiter planetary war", () => {
    const c = BOOKS.cases[1]
    const chart = computeBirthChart(
      { name: "j", gender: "other", date: c.input.date, time: c.input.time, utcOffsetMinutes: 330, place: { name: "j", latitude: c.input.latitude, longitude: c.input.longitude, timezone: "Asia/Kolkata" } },
      { ayanamsa: "lahiri" },
    )
    expect(chart.strength!.shadbala.planetaryWars).toEqual([["Mercury", "Jupiter"]])
  })
})

// ---------------------------------------------------------------------------------------
// 3. Rules
// ---------------------------------------------------------------------------------------

describe("Shadbala rules", () => {
  it("Uchcha Bala is 60 at deep exaltation and 0 at deep debilitation", () => {
    const exaltation: Record<SevenPlanet, number> = { Sun: 10, Moon: 33, Mars: 298, Mercury: 165, Jupiter: 95, Venus: 357, Saturn: 200 }
    for (const p of SEVEN_PLANETS) {
      expect(uchchaBala(p, exaltation[p])).toBeCloseTo(60, 12)
      expect(uchchaBala(p, exaltation[p] + 180)).toBeCloseTo(0, 12)
      expect(uchchaBala(p, exaltation[p] + 90)).toBeCloseTo(30, 12)
    }
  })
  it("Dig Bala is 60 at the strong bhava madhya and 0 opposite, never above 60", () => {
    const madhya = Array.from({ length: 12 }, (_, i) => (100 + i * 30) % 360)
    expect(digBala("Sun", madhya[9], madhya)).toBeCloseTo(60, 12)
    expect(digBala("Jupiter", madhya[0], madhya)).toBeCloseTo(60, 12)
    expect(digBala("Moon", madhya[3], madhya)).toBeCloseTo(60, 12)
    expect(digBala("Saturn", madhya[6], madhya)).toBeCloseTo(60, 12)
    expect(digBala("Saturn", madhya[0], madhya)).toBeCloseTo(0, 12)
    for (let lon = 0; lon < 360; lon += 7) for (const p of SEVEN_PLANETS) expect(digBala(p, lon, madhya)).toBeLessThanOrEqual(60)
  })
  it("Nathonnatha Bala follows the Sun's hour angle", () => {
    expect(nathonnathaBala("Sun", 0)).toBeCloseTo(60, 12) // apparent noon
    expect(nathonnathaBala("Moon", 0)).toBeCloseTo(0, 12)
    expect(nathonnathaBala("Saturn", 180)).toBeCloseTo(60, 12) // apparent midnight
    expect(nathonnathaBala("Venus", -90)).toBeCloseTo(30, 12)
    expect(nathonnathaBala("Mercury", 123)).toBe(60)
  })
  it("Paksha Bala: benefics E/3, malefics 60 − E/3, Moon 2E/3", () => {
    expect(pakshaBala("Jupiter", 0, 120, true)).toBeCloseTo(40, 12)
    expect(pakshaBala("Saturn", 0, 120, false)).toBeCloseTo(20, 12)
    expect(pakshaBala("Moon", 0, 240, false)).toBeCloseTo(80, 12) // arc 120 either side
    expect(pakshaBala("Moon", 10, 190, true)).toBeCloseTo(120, 12) // full Moon
  })
  it("benefic classification of the Moon and Mercury", () => {
    const base = { Sun: 0, Moon: 100, Mars: 200, Mercury: 340, Jupiter: 250, Venus: 300, Saturn: 50 } as Record<SevenPlanet, number>
    expect(beneficMap(base).Moon).toBe(true) // waxing
    expect(beneficMap({ ...base, Moon: 200 }).Moon).toBe(false) // waning
    expect(beneficMap(base).Mercury).toBe(true) // alone
    expect(beneficMap({ ...base, Mercury: 5 }).Mercury).toBe(false) // with the Sun only
    expect(beneficMap({ ...base, Mercury: 305 }).Mercury).toBe(true) // with Venus only
    // tie (Saturn and Jupiter): the nearer one decides
    const tie = { ...base, Jupiter: 52, Saturn: 58 } as Record<SevenPlanet, number>
    expect(beneficMap({ ...tie, Mercury: 51 }).Mercury).toBe(true)
    expect(beneficMap({ ...tie, Mercury: 59 }).Mercury).toBe(false)
  })
  it("Tribhaga lords by thirds of day and night", () => {
    const rise = 0
    const set = 12 * 3600e3
    const next = 24 * 3600e3
    expect(tribhagaLord(1, rise, set, next)).toBe("Mercury")
    expect(tribhagaLord(5 * 3600e3, rise, set, next)).toBe("Sun")
    expect(tribhagaLord(11 * 3600e3, rise, set, next)).toBe("Saturn")
    expect(tribhagaLord(13 * 3600e3, rise, set, next)).toBe("Moon")
    expect(tribhagaLord(17 * 3600e3, rise, set, next)).toBe("Venus")
    expect(tribhagaLord(23 * 3600e3, rise, set, next)).toBe("Mars")
  })
  it("hora lords follow the Chaldean order from the day lord", () => {
    const seq = Array.from({ length: 8 }, (_, h) => horaLord(h * 3600e3 + 1, 0, "Sun"))
    expect(seq).toEqual(["Sun", "Venus", "Mercury", "Moon", "Saturn", "Jupiter", "Mars", "Sun"])
    // the 25th hora is the next day's lord (Sun → Moon)
    expect(horaLord(24 * 3600e3 + 1, 0, "Sun")).toBe("Moon")
  })
  it("year and month lords advance by 3 and 2 weekdays", () => {
    const order = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
    const jd = 2433837.5 + 1
    const y0 = abdaMasaLords(jd)
    const y1 = abdaMasaLords(jd + 360)
    const m1 = abdaMasaLords(jd + 30)
    expect(y0.abda).toBe("Mercury") // the day after the epoch is a Wednesday
    expect(order.indexOf(y1.abda)).toBe((order.indexOf(y0.abda) + 3) % 7)
    expect(order.indexOf(m1.masa)).toBe((order.indexOf(y0.masa) + 2) % 7)
    expect(abdaMasaLords(jd + 358).abda).toBe(y0.abda) // ahargana 359: same 360-day year (0–359)
  })
  it("Ayana Bala stays within 0–60 (Sun 0–120) and kranti within ±24°", () => {
    for (let l = 0; l < 360; l += 1) {
      expect(Math.abs(kranti(l))).toBeLessThanOrEqual(24 + 1e-12)
      for (const p of SEVEN_PLANETS) {
        const v = ayanaBala(p, l)
        expect(v).toBeGreaterThanOrEqual(-1e-12)
        expect(v).toBeLessThanOrEqual((p === "Sun" ? 120 : 60) + 1e-12)
      }
    }
    expect(ayanaBala("Jupiter", 90)).toBeCloseTo(60, 12) // summer solstice point, north 24°
    expect(ayanaBala("Saturn", 270)).toBeCloseTo(60, 12) // south 24°
    expect(ayanaBala("Mercury", 270)).toBeCloseTo(60, 12)
  })
  it("Cheshta Bala stays within 0–60 and is 0 for the Sun and Moon", () => {
    for (let t = -2; t <= 2; t += 0.137) {
      for (let l = 0; l < 360; l += 15) {
        for (const p of ["Mars", "Mercury", "Jupiter", "Venus", "Saturn"] as SevenPlanet[]) {
          const v = cheshtaBala(p, l, t)
          expect(v).toBeGreaterThanOrEqual(0)
          expect(v).toBeLessThanOrEqual(60)
        }
      }
    }
    expect(cheshtaBala("Sun", 10, 0)).toBe(0)
    expect(cheshtaBala("Moon", 10, 0)).toBe(0)
  })
  it("special aspects are full at their exact distances", () => {
    expect(sphutaDrishti("Mars", 90)).toBeCloseTo(60, 12)
    expect(sphutaDrishti("Mars", 210)).toBeCloseTo(60, 12)
    expect(sphutaDrishti("Jupiter", 120)).toBeCloseTo(60, 12)
    expect(sphutaDrishti("Jupiter", 240)).toBeCloseTo(60, 12)
    expect(sphutaDrishti("Saturn", 60)).toBeCloseTo(60, 12)
    expect(sphutaDrishti("Saturn", 270)).toBeCloseTo(60, 12)
    expect(sphutaDrishti("Sun", 90)).toBeCloseTo(45, 12)
    expect(sphutaDrishti("Saturn", 300)).toBe(0)
  })
  it("Drik Bala sums benefic minus malefic aspects over four", () => {
    // Only Jupiter (benefic) opposes the Sun; everyone else is within 30° (no aspect).
    const lons = { Sun: 0, Moon: 5, Mars: 10, Mercury: 15, Jupiter: 180, Venus: 20, Saturn: 25 } as Record<SevenPlanet, number>
    const b = beneficMap(lons)
    expect(b.Moon).toBe(true)
    expect(drikBala("Sun", lons, b)).toBeCloseTo(60 / 4, 12)
  })
  it("planetary war needs two of Mars–Saturn within 1°", () => {
    const lons = { Sun: 0, Moon: 0.5, Mars: 100, Mercury: 100.9, Jupiter: 200, Venus: 300, Saturn: 300.99 } as Record<SevenPlanet, number>
    expect(planetaryWars(lons)).toEqual([["Mars", "Mercury"], ["Venus", "Saturn"]])
  })
})

describe("Bhava Bala rules", () => {
  it("sign natures", () => {
    const at = (sign: number, deg: number) => signNature(sign * 30 + deg)
    expect(at(2, 5)).toBe("nara")
    expect(at(8, 14.9)).toBe("nara")
    expect(at(8, 15)).toBe("chatushpada")
    expect(at(9, 14.9)).toBe("chatushpada")
    expect(at(9, 15)).toBe("jalachara")
    expect(at(3, 1)).toBe("jalachara")
    expect(at(7, 1)).toBe("keeta")
    expect(at(0, 1)).toBe("chatushpada")
  })
  it("Bhava Dig Bala is 60 where the nature is strong and 0 opposite", () => {
    expect(bhavaDigBala(1, 2 * 30 + 1)).toBe(60) // Gemini (nara) in the 1st
    expect(bhavaDigBala(7, 2 * 30 + 1)).toBe(0)
    expect(bhavaDigBala(4, 3 * 30 + 1)).toBe(60) // Cancer (jalachara) in the 4th
    expect(bhavaDigBala(12, 3 * 30 + 1)).toBe(20)
    expect(bhavaDigBala(7, 7 * 30 + 1)).toBe(60) // Scorpio (keeta) in the 7th
    expect(bhavaDigBala(10, 0 + 1)).toBe(60) // Aries (chatushpada) in the 10th
    expect(bhavaDigBala(3, 0 + 1)).toBe(10)
  })
  it("Bhava Drishti Bala counts Jupiter and Mercury in full, others at a quarter", () => {
    const lons = { Sun: 0, Moon: 0, Mars: 0, Mercury: 0, Jupiter: 0, Venus: 0, Saturn: 0 } as Record<SevenPlanet, number>
    const b = { Sun: false, Moon: true, Mars: false, Mercury: true, Jupiter: true, Venus: true, Saturn: false } as Record<SevenPlanet, boolean>
    // all at 0°, point at 180°: everyone aspects with 60
    expect(bhavaDrishtiBala(180, lons, b)).toBeCloseTo(60 + 60 + (60 + 60 - 60 - 60 - 60) / 4, 12)
  })
})

describe("strength in the birth chart", () => {
  it("is absent with a warning when the Sun neither rises nor sets", () => {
    const chart = computeBirthChart({ name: "p", gender: "other", date: "1985-12-21", time: "12:00", place: { name: "Longyearbyen", latitude: 78.22, longitude: 15.65, timezone: "Europe/Oslo" } })
    expect(chart.strength).toBeUndefined()
    expect(chart.meta.warnings?.some((w) => w.code === "strength-unavailable")).toBe(true)
  })
  it("gives twelve bhavas whose lord strength is the lord's Shadbala", () => {
    const chart = computeBirthChart({ name: "m", gender: "other", date: "1990-06-15", time: "09:50", place: { name: "Mumbai", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" } })
    const s = chart.strength!
    expect(s.bhavaBala).toHaveLength(12)
    for (const b of s.bhavaBala) {
      expect(b.adhipati).toBe(s.shadbala.planets[b.lord].total)
      expect(b.total).toBeCloseTo(b.adhipati + b.dig + b.drishti, 9)
      expect(b.sign).toBe(Math.floor(chart.bhavaChalit!.madhya[b.bhava - 1] / 30))
    }
  })
})
