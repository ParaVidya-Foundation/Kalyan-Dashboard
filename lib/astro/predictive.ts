/**
 * Time-based techniques: transits (gochara) and Tajika annual charts (varshaphala).
 */
import type { AyanamsaId } from "./ayanamsa"
import { computeBirthChart, pointPosition } from "./chart"
import { PLANET_IDS, SIGNS, VIMSHOTTARI_ORDER, VIMSHOTTARI_YEARS, type PlanetId } from "./constants"
import { DASHA_YEAR_DAYS, type DashaPeriod } from "./dasha"
import { findSunLongitude, makeContext, planetPosition, type NodeType } from "./ephemeris"
import { houseFrom } from "./math"
import { utcToZoned } from "./time"
import type { BirthChart, PointPosition } from "./types"

export interface TransitPlanet extends PointPosition {
  id: PlanetId
  retrograde: boolean
  houseFromLagna: number
  houseFromMoon: number
}

export interface TransitReport {
  at: string
  planets: TransitPlanet[]
  sadeSati: { active: boolean; phase: "rising" | "peak" | "setting" | null }
  kantakaShani: boolean
  ashtamaShani: boolean
}

export function computeTransits(natal: Pick<BirthChart, "ascendant" | "planets" | "meta">, at: Date = new Date()): TransitReport {
  const ctx = makeContext(at, natal.meta.ayanamsa)
  const natalMoonSign = natal.planets.find((p) => p.id === "Moon")!.sign
  const planets = PLANET_IDS.map((id) => {
    const r = planetPosition(ctx, id, natal.meta.nodeType)
    const pos = pointPosition(r.lon)
    return {
      ...pos,
      id,
      retrograde: id === "Rahu" || id === "Ketu" ? true : r.speed < 0,
      houseFromLagna: houseFrom(natal.ascendant.sign, pos.sign),
      houseFromMoon: houseFrom(natalMoonSign, pos.sign),
    }
  })
  const saturnFromMoon = planets.find((p) => p.id === "Saturn")!.houseFromMoon
  const phase = saturnFromMoon === 12 ? "rising" : saturnFromMoon === 1 ? "peak" : saturnFromMoon === 2 ? "setting" : null
  return {
    at: at.toISOString(),
    planets,
    sadeSati: { active: phase !== null, phase },
    kantakaShani: saturnFromMoon === 4,
    ashtamaShani: saturnFromMoon === 8,
  }
}

export interface Varshaphala {
  year: number
  age: number
  /** Varsha pravesh: the solar return instant (UTC ISO). */
  pravesh: string
  /** Local wall-clock time of the solar return at the chart location. */
  praveshLocal: string
  chart: BirthChart
  muntha: { sign: number; signName: string; lord: string; house: number }
  muddaDasha: DashaPeriod[]
}

/**
 * Tajika annual chart for the given Gregorian year: the moment the sidereal Sun
 * returns to its natal longitude, cast for the birth place (or `place` if given).
 */
export function computeVarshaphala(
  natal: BirthChart,
  year: number,
  options: { ayanamsa?: AyanamsaId; nodeType?: NodeType; place?: BirthChart["input"]["place"] } = {},
): Varshaphala {
  const birthUtc = new Date(natal.meta.utc)
  const birthYear = Number(natal.input.date.slice(0, 4))
  const age = year - birthYear
  if (age < 0 || age > 150) throw new RangeError("Year must be within the native's lifetime.")
  const natalSun = natal.planets.find((p) => p.id === "Sun")!.longitude
  const approx = new Date(birthUtc)
  approx.setUTCFullYear(year)
  const pravesh = findSunLongitude(natalSun, approx, natal.meta.ayanamsa)
  const place = options.place ?? natal.input.place
  const local = utcToZoned(pravesh, place.timezone)
  const pad = (n: number) => String(n).padStart(2, "0")
  const chart = computeBirthChart(
    {
      ...natal.input,
      name: `${natal.input.name} — Varsha ${year}`,
      place,
      date: `${local.year}-${pad(local.month)}-${pad(local.day)}`,
      time: `${pad(local.hour)}:${pad(local.minute)}:${pad(local.second ?? 0)}`,
      utcOffsetMinutes: local.offsetMinutes,
    },
    { ayanamsa: options.ayanamsa ?? natal.meta.ayanamsa, nodeType: options.nodeType ?? natal.meta.nodeType },
  )
  const munthaSign = (natal.ascendant.sign + age) % 12

  // Mudda dasha: Vimshottari compressed into one year. First lord: (janma nakshatra no. + age − 2) mod 9 counted from Ketu.
  const nakNo = natal.panchang.nakshatra.index
  const first = (((nakNo + age - 2) % 9) + 9) % 9
  const yearMs = DASHA_YEAR_DAYS * 86400000
  let cursor = pravesh.getTime()
  const muddaDasha: DashaPeriod[] = []
  for (let i = 0; i < 9; i++) {
    const lord = VIMSHOTTARI_ORDER[(first + 8 + i) % 9] // remainder 1 → Ketu
    const len = (VIMSHOTTARI_YEARS[lord] / 120) * yearMs
    muddaDasha.push({
      lord,
      planet: lord,
      start: new Date(cursor).toISOString(),
      end: new Date(cursor + len).toISOString(),
      years: VIMSHOTTARI_YEARS[lord] / 120,
    })
    cursor += len
  }

  return {
    year,
    age,
    pravesh: pravesh.toISOString(),
    praveshLocal: `${local.year}-${pad(local.month)}-${pad(local.day)} ${pad(local.hour)}:${pad(local.minute)}:${pad(local.second ?? 0)}`,
    chart,
    muntha: {
      sign: munthaSign,
      signName: SIGNS[munthaSign].name,
      lord: SIGNS[munthaSign].lord,
      house: houseFrom(chart.ascendant.sign, munthaSign),
    },
    muddaDasha,
  }
}
